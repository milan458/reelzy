// Creates the reelzy brand and founder pack product in the DODO_ENV account.
// It only creates what is missing. It never changes or deletes anything.

import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { baseUrlFor, ConfigError, readDodoEnv } from "../netlify/lib/config.ts";

const BRAND_NAME = "reelzy";
const BRAND_URL = "https://reelzy.netlify.app";
const PRODUCT_NAME = "reelzy founder pack";
const ENTITLEMENT_NAME = "reelzy founder pack licence key";
const DESCRIPTION =
  "The reelzy skill pack: launch teaser, feature walkthrough and App Store preview formats, plus every 1.x update. Pay once.";
const ACTIVATION_MESSAGE = "Run /reelzy-unlock in Claude Code and paste this key.";

type Obj = Record<string, unknown>;

async function main(): Promise<void> {
  const env = readDodoEnv();
  const apiKey = (process.env.DODO_API_KEY ?? "").trim();
  if (apiKey === "") throw new ConfigError("Missing setting DODO_API_KEY.");
  const base = baseUrlFor(env);

  async function api(path: string, body?: unknown): Promise<Obj> {
    const res = await fetch(base + path, {
      method: body === undefined ? "GET" : "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`Dodo Payments answered ${res.status} for ${body === undefined ? "GET" : "POST"} ${path.split("?")[0]}.`);
    return (await res.json()) as Obj;
  }

  async function listAll(path: string): Promise<Obj[]> {
    const out: Obj[] = [];
    for (let page = 0; page < 50; page++) {
      const sep = path.includes("?") ? "&" : "?";
      const data = await api(`${path}${sep}page_size=100&page_number=${page}`);
      const items = Array.isArray(data.items) ? (data.items as Obj[]) : [];
      out.push(...items);
      if (items.length < 100) break;
    }
    return out;
  }

  // Brand
  const brands = await listAll("/brands");
  let brand = brands.find((b) => b.name === BRAND_NAME && !b.archived_at);
  const brandExisted = brand !== undefined;
  if (!brand) brand = await api("/brands", { name: BRAND_NAME, url: BRAND_URL });
  const brandId = String(brand.brand_id);

  // Product (and the licence key entitlement it needs, only when the product is new)
  const products = await listAll("/products");
  let product = products.find((p) => p.name === PRODUCT_NAME);
  const productExisted = product !== undefined;
  if (!product) {
    const entitlements = await listAll("/entitlements");
    let entitlement = entitlements.find((e) => e.name === ENTITLEMENT_NAME);
    if (!entitlement) {
      entitlement = await api("/entitlements", {
        name: ENTITLEMENT_NAME,
        integration_type: "license_key",
        integration_config: {
          activations_limit: 3,
          activation_message: ACTIVATION_MESSAGE,
          fulfillment_mode: "auto",
        },
      });
    }
    product = await api("/products", {
      name: PRODUCT_NAME,
      description: DESCRIPTION,
      brand_id: brandId,
      tax_category: "digital_products",
      price: {
        type: "one_time_price",
        currency: "USD",
        price: 4900,
        discount: 0,
        tax_inclusive: false,
        purchasing_power_parity: false,
      },
      entitlements: [{ entitlement_id: String(entitlement.id) }],
    });
  }
  const productId = String(product.product_id);

  const file = join(dirname(fileURLToPath(import.meta.url)), "..", `dodo.${env}.json`);
  writeFileSync(file, JSON.stringify({ brandId, productId }, null, 2) + "\n");

  if (brandExisted && productExisted) {
    console.log(`Both exist in ${env} mode; nothing was created.`);
  } else {
    console.log(`Created in ${env} mode:${brandExisted ? "" : " brand"}${productExisted ? "" : " product"}.`);
  }
  console.log(`brandId:   ${brandId}`);
  console.log(`productId: ${productId}`);
  console.log(`Wrote ${file}`);
  console.log(`Set DODO_PRODUCT_ID=${productId} in the Netlify settings.`);
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : "Setup failed.");
  process.exit(1);
});
