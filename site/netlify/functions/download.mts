import type { Config as NetlifyConfig } from "@netlify/functions";
import { readConfig } from "../lib/config.ts";
import { DodoError, keyIssuedUnder, productKeyEntitlements, validateLicence } from "../lib/dodo.ts";
import { configProblem, json } from "../lib/http.ts";
import { readPack } from "../lib/pack.ts";

const NOT_A_KEY = "That key is not a reelzy key. Check it against your receipt email.";
const HELD = "The pack is released on 27 Dec 2026. Your key will work then.";

export default async (req: Request): Promise<Response> => {
  if (req.method !== "POST") return json({ message: "Use POST." }, 405);
  let cfg;
  try {
    cfg = readConfig(["DODO_ENV", "DODO_API_KEY", "DODO_PRODUCT_ID"]);
  } catch (err) {
    const res = configProblem(err);
    if (res) return res;
    throw err;
  }

  let key = "";
  try {
    const body: unknown = await req.json();
    const raw = typeof body === "object" && body !== null ? (body as { key?: unknown }).key : undefined;
    if (typeof raw === "string") key = raw.trim();
  } catch {
    key = "";
  }
  if (key === "" || key.length > 200) return json({ message: "Paste your key first." }, 400);

  try {
    if (!(await validateLicence(cfg, key))) return json({ message: NOT_A_KEY }, 403);
    const entitlements = await productKeyEntitlements(cfg);
    if (!(await keyIssuedUnder(cfg, entitlements, key))) return json({ message: NOT_A_KEY }, 403);
  } catch (err) {
    if (err instanceof DodoError) {
      return json({ message: "We could not check your key just now. Please try again." }, 502);
    }
    throw err;
  }

  if (!cfg.packAvailable) return json({ message: HELD }, 409);

  const pack = readPack();
  if (!pack) return json({ message: "The pack file is missing on the server. Email us." }, 500);
  return new Response(new Uint8Array(pack), {
    status: 200,
    headers: {
      "content-type": "application/zip",
      "content-disposition": 'attachment; filename="reelzy-pack.zip"',
      "content-length": String(pack.length),
      "cache-control": "no-store",
    },
  });
};

export const config: NetlifyConfig = { path: "/api/download" };
