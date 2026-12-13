import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import download from "../netlify/functions/download.mts";
import { mockFetch, PRODUCT, setEnv } from "./helpers.ts";

beforeEach(() => setEnv());
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const ask = (key: unknown) =>
  download(new Request("https://reelzy.example/api/download", { method: "POST", body: JSON.stringify({ key }) }));

function dodo(opts: { valid: boolean; entitlementId?: string; keysUnderEntitlement?: string[] }) {
  return mockFetch([
    [/\/licenses\/validate$/, { body: { valid: opts.valid } }],
    [
      new RegExp(`/products/${PRODUCT}$`),
      { body: { entitlements: [{ id: opts.entitlementId ?? "ent_pack", integration_type: "license_key" }] } },
    ],
    [
      /\/entitlements\/ent_pack\/grants/,
      { body: { items: (opts.keysUnderEntitlement ?? []).map((key) => ({ status: "Delivered", license_key: { key, status: "active" } })) } },
    ],
  ]);
}

const NOT_A_KEY = "That key is not a reelzy key. Check it against your receipt email.";

describe("download", () => {
  it("returns the zip as an attachment for a valid key when the pack is available", async () => {
    vi.stubEnv("PACK_AVAILABLE", "true");
    dodo({ valid: true, keysUnderEntitlement: ["KEY-1"] });
    const res = await ask("KEY-1");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-disposition")).toBe('attachment; filename="reelzy-pack.zip"');
    expect(res.headers.get("content-type")).toBe("application/zip");
    const bytes = new Uint8Array(await res.arrayBuffer());
    expect(String.fromCharCode(...bytes.slice(0, 2))).toBe("PK");
  });

  it("answers 409 with the release message while the pack is held", async () => {
    dodo({ valid: true, keysUnderEntitlement: ["KEY-1"] });
    const res = await ask("KEY-1");
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ message: "The pack is released on 27 Dec 2026. Your key will work then." });
  });

  it("answers 403 for an invalid key", async () => {
    vi.stubEnv("PACK_AVAILABLE", "true");
    dodo({ valid: false });
    const res = await ask("made-up");
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ message: NOT_A_KEY });
  });

  it("answers 403 for a valid key that belongs to another product", async () => {
    vi.stubEnv("PACK_AVAILABLE", "true");
    dodo({ valid: true, keysUnderEntitlement: ["SOMEONE-ELSES"] });
    const res = await ask("FILECADDY-KEY");
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ message: NOT_A_KEY });
  });

  it("answers 400 when no key is sent and 405 for GET", async () => {
    mockFetch([]);
    expect((await ask("")).status).toBe(400);
    expect((await ask(42)).status).toBe(400);
    expect((await download(new Request("https://reelzy.example/api/download"))).status).toBe(405);
  });

  it("answers 502 when Dodo is down", async () => {
    mockFetch([[/./, { status: 500 }]]);
    expect((await ask("KEY-1")).status).toBe(502);
  });
});
