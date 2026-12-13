import type { Config as NetlifyConfig } from "@netlify/functions";
import { readConfig } from "../lib/config.ts";
import { createCheckoutSession, DodoError } from "../lib/dodo.ts";
import { configProblem, plain } from "../lib/http.ts";

export default async (req: Request): Promise<Response> => {
  if (req.method !== "GET" && req.method !== "POST") return plain("Use GET or POST.", 405);
  let cfg;
  try {
    cfg = readConfig(["DODO_ENV", "DODO_API_KEY", "DODO_PRODUCT_ID", "URL"]);
  } catch (err) {
    const res = configProblem(err);
    if (res) return res;
    throw err;
  }
  try {
    const checkoutUrl = await createCheckoutSession(cfg, `${cfg.siteUrl}/unlock.html`);
    return new Response(null, {
      status: 303,
      headers: { location: checkoutUrl, "cache-control": "no-store" },
    });
  } catch (err) {
    if (err instanceof DodoError) {
      return plain("The checkout could not be started. Please try again in a minute.", 502);
    }
    throw err;
  }
};

export const config: NetlifyConfig = { path: "/api/checkout" };
