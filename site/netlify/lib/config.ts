// All settings are read here and nowhere else.

export type DodoEnv = "test" | "live";

export interface Config {
  dodoEnv: DodoEnv;
  baseUrl: string;
  apiKey: string;
  productId: string;
  packAvailable: boolean;
  siteUrl: string;
}

/** Thrown when a required setting is missing or wrong. The message is one plain line. */
export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfigError";
  }
}

export type Setting = "DODO_ENV" | "DODO_API_KEY" | "DODO_PRODUCT_ID" | "URL";

const BASE_URLS: Record<DodoEnv, string> = {
  test: "https://test.dodopayments.com",
  live: "https://live.dodopayments.com",
};

export function baseUrlFor(env: DodoEnv): string {
  return BASE_URLS[env];
}

/** Read DODO_ENV on its own (the setup script needs it before any other setting). */
export function readDodoEnv(env: NodeJS.ProcessEnv = process.env): DodoEnv {
  const raw = (env.DODO_ENV ?? "").trim();
  if (raw === "") throw new ConfigError("Missing setting DODO_ENV (use test or live).");
  if (raw !== "test" && raw !== "live") {
    throw new ConfigError("Setting DODO_ENV must be test or live.");
  }
  return raw;
}

function required(env: NodeJS.ProcessEnv, name: Setting): string {
  const value = (env[name] ?? "").trim();
  if (value === "") throw new ConfigError(`Missing setting ${name}.`);
  return value;
}

/**
 * Read every setting a function needs. `need` lists the settings that must be
 * present; DODO_ENV is always checked because the base URL depends on it.
 */
export function readConfig(
  need: Setting[] = ["DODO_ENV", "DODO_API_KEY", "DODO_PRODUCT_ID"],
  env: NodeJS.ProcessEnv = process.env,
): Config {
  const dodoEnv = readDodoEnv(env);
  const wanted = new Set<Setting>(need);
  const apiKey = wanted.has("DODO_API_KEY") ? required(env, "DODO_API_KEY") : "";
  const productId = wanted.has("DODO_PRODUCT_ID") ? required(env, "DODO_PRODUCT_ID") : "";
  const siteUrl = wanted.has("URL") ? required(env, "URL").replace(/\/+$/, "") : "";
  return {
    dodoEnv,
    baseUrl: BASE_URLS[dodoEnv],
    apiKey,
    productId,
    packAvailable: (env.PACK_AVAILABLE ?? "").trim() === "true",
    siteUrl,
  };
}
