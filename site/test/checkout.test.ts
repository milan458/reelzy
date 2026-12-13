import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import checkout from "../netlify/functions/checkout.mts";
import { mockFetch, PRODUCT, setEnv } from "./helpers.ts";

beforeEach(() => setEnv());
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("checkout", () => {
  it("creates a session for one founder pack and answers 303 to Dodo's URL", async () => {
    const calls = mockFetch([[/\/checkouts$/, { body: { session_id: "cks_1", checkout_url: "https://test.checkout.dodopayments.com/session/cks_1" } }]]);
    const res = await checkout(new Request("https://reelzy.example/api/checkout"));
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("https://test.checkout.dodopayments.com/session/cks_1");
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe("https://test.dodopayments.com/checkouts");
    expect(calls[0]?.method).toBe("POST");
    expect(calls[0]?.headers.Authorization).toBe("Bearer dummy-key");
    expect(calls[0]?.body).toEqual({
      product_cart: [{ product_id: PRODUCT, quantity: 1 }],
      return_url: "https://reelzy.example/unlock.html",
    });
  });

  it("also accepts POST", async () => {
    mockFetch([[/\/checkouts$/, { body: { session_id: "c", checkout_url: "https://x.example/c" } }]]);
    const res = await checkout(new Request("https://reelzy.example/api/checkout", { method: "POST" }));
    expect(res.status).toBe(303);
  });

  it("answers 502 with one plain line when Dodo fails", async () => {
    mockFetch([[/\/checkouts$/, { status: 500 }]]);
    const res = await checkout(new Request("https://reelzy.example/api/checkout"));
    expect(res.status).toBe(502);
    const text = (await res.text()).trim();
    expect(text).not.toContain("\n");
    expect(text).not.toContain("dummy-key");
  });

  it("answers 500 naming the setting when one is missing", async () => {
    vi.stubEnv("DODO_PRODUCT_ID", "");
    const res = await checkout(new Request("https://reelzy.example/api/checkout"));
    expect(res.status).toBe(500);
    expect((await res.text()).trim()).toBe("Missing setting DODO_PRODUCT_ID.");
  });
});
