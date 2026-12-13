import { describe, expect, it } from "vitest";
import { ConfigError, readConfig } from "../netlify/lib/config.ts";

const full = {
  DODO_ENV: "test",
  DODO_API_KEY: "k",
  DODO_PRODUCT_ID: "pdt_1",
  URL: "https://site.example/",
};

describe("readConfig", () => {
  it("reads every setting and picks the base URL", () => {
    const cfg = readConfig(["DODO_ENV", "DODO_API_KEY", "DODO_PRODUCT_ID", "URL"], { ...full, PACK_AVAILABLE: "true" });
    expect(cfg.baseUrl).toBe("https://test.dodopayments.com");
    expect(cfg.siteUrl).toBe("https://site.example");
    expect(cfg.packAvailable).toBe(true);
    expect(readConfig(["DODO_ENV"], { DODO_ENV: "live" }).baseUrl).toBe("https://live.dodopayments.com");
  });

  it("holds the pack unless PACK_AVAILABLE is exactly true", () => {
    expect(readConfig(["DODO_ENV"], { DODO_ENV: "test", PACK_AVAILABLE: "yes" }).packAvailable).toBe(false);
    expect(readConfig(["DODO_ENV"], { DODO_ENV: "test" }).packAvailable).toBe(false);
  });

  for (const name of ["DODO_ENV", "DODO_API_KEY", "DODO_PRODUCT_ID", "URL"] as const) {
    it(`names ${name} in one line when it is missing`, () => {
      const env: Record<string, string> = { ...full };
      delete env[name];
      let error: unknown;
      try {
        readConfig(["DODO_ENV", "DODO_API_KEY", "DODO_PRODUCT_ID", "URL"], env);
      } catch (e) {
        error = e;
      }
      expect(error).toBeInstanceOf(ConfigError);
      const message = (error as Error).message;
      expect(message).toContain(name);
      expect(message).not.toContain("\n");
    });
  }

  it("rejects an unknown DODO_ENV", () => {
    expect(() => readConfig(["DODO_ENV"], { DODO_ENV: "staging" })).toThrow(/DODO_ENV/);
  });
});
