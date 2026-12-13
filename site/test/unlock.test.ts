import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import unlock from "../netlify/functions/unlock.mts";
import { mockFetch, PRODUCT, setEnv } from "./helpers.ts";

beforeEach(() => setEnv());
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const payment = (status: string, product = PRODUCT) => ({
  body: {
    payment_id: "pay_1",
    status,
    product_cart: [{ product_id: product, quantity: 1 }],
    customer: { customer_id: "cus_1", name: "Ada Lovelace", email: "ada@example.com" },
  },
});
const grants = (items: unknown[]) => [/entitlement-grants/, { body: { items } }] as [RegExp, { body: unknown }];
const grant = { status: "Delivered", payment_id: "pay_1", license_key: { key: "KEY-123", status: "active" } };
const ask = (id = "pay_1") => unlock(new Request(`https://reelzy.example/api/unlock?payment_id=${id}`));

describe("unlock", () => {
  it("returns the key for a succeeded payment of the pack", async () => {
    mockFetch([[/\/payments\/pay_1$/, payment("succeeded")], grants([{ ...grant, payment_id: "pay_other", license_key: { key: "NOPE", status: "active" } }, grant])]);
    const res = await ask();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ok", key: "KEY-123", packAvailable: false });
  });

  it("reports packAvailable when the setting is true", async () => {
    vi.stubEnv("PACK_AVAILABLE", "true");
    mockFetch([[/\/payments\/pay_1$/, payment("succeeded")], grants([grant])]);
    expect(await (await ask()).json()).toMatchObject({ packAvailable: true });
  });

  it("never contains the customer's email or name", async () => {
    mockFetch([[/\/payments\/pay_1$/, payment("succeeded")], grants([grant])]);
    const text = await (await ask()).text();
    expect(text).not.toMatch(/@/);
    expect(text).not.toContain("Ada");
  });

  it("gives an error for a payment of another product", async () => {
    mockFetch([[/\/payments\/pay_1$/, payment("succeeded", "pdt_other")]]);
    const res = await ask();
    expect(res.status).toBe(404);
    const body = (await res.json()) as { status: string; message: string };
    expect(body.status).toBe("error");
    expect(JSON.stringify(body)).not.toMatch(/@/);
  });

  it("is pending while the payment is still processing", async () => {
    mockFetch([[/\/payments\/pay_1$/, payment("processing")]]);
    const res = await ask();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "pending" });
  });

  it("is pending while the key is not issued yet", async () => {
    mockFetch([[/\/payments\/pay_1$/, payment("succeeded")], grants([])]);
    expect(await (await ask()).json()).toEqual({ status: "pending" });
    mockFetch([[/\/payments\/pay_1$/, payment("succeeded")], grants([{ ...grant, status: "Pending", license_key: null }])]);
    expect(await (await ask()).json()).toEqual({ status: "pending" });
  });

  it("answers 400 for a failed payment", async () => {
    mockFetch([[/\/payments\/pay_1$/, payment("failed")]]);
    expect((await ask()).status).toBe(400);
  });

  it("answers 404 for an unknown payment id", async () => {
    mockFetch([[/\/payments\//, { status: 404 }]]);
    const res = await ask("pay_nope");
    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ status: "error" });
  });

  it("answers 400 when payment_id is missing or malformed", async () => {
    const calls = mockFetch([]);
    expect((await unlock(new Request("https://reelzy.example/api/unlock"))).status).toBe(400);
    expect((await ask("../secret")).status).toBe(400);
    expect(calls).toHaveLength(0);
  });

  it("answers 502 when Dodo is down", async () => {
    mockFetch([[/\/payments\//, { status: 500 }]]);
    expect((await ask()).status).toBe(502);
  });
});
