// Calls the three handlers directly against the real Dodo account in DODO_ENV.
// Needs DODO_ENV, DODO_API_KEY, DODO_PRODUCT_ID and URL. Read-only except for
// creating one checkout session. Prints no customer details.

import checkout from "../netlify/functions/checkout.mts";
import download from "../netlify/functions/download.mts";
import unlock from "../netlify/functions/unlock.mts";
import { readConfig } from "../netlify/lib/config.ts";

async function main(): Promise<void> {
  const cfg = readConfig(["DODO_ENV", "DODO_API_KEY", "DODO_PRODUCT_ID", "URL"]);
  const site = cfg.siteUrl;

  const co = await checkout(new Request(`${site}/api/checkout`));
  console.log(`checkout -> ${co.status} ${co.headers.get("location") ?? ""}`);

  // Find a payment for some other product with a read-only list call.
  const list = await fetch(`${cfg.baseUrl}/payments?page_size=20`, {
    headers: { Authorization: `Bearer ${cfg.apiKey}` },
  });
  const items = ((await list.json()) as { items?: { payment_id: string }[] }).items ?? [];
  let other: string | null = null;
  for (const item of items) {
    const res = await fetch(`${cfg.baseUrl}/payments/${item.payment_id}`, {
      headers: { Authorization: `Bearer ${cfg.apiKey}` },
    });
    const detail = (await res.json()) as { product_cart?: { product_id: string }[] | null };
    const ids = (detail.product_cart ?? []).map((l) => l.product_id);
    if (ids.length > 0 && !ids.includes(cfg.productId)) {
      other = item.payment_id;
      break;
    }
  }
  if (other) {
    const un = await unlock(new Request(`${site}/api/unlock?payment_id=${other}`));
    console.log(`unlock (other product, ${other}) -> ${un.status} ${await un.text()}`);
  } else {
    console.log("unlock: no payment for another product found to try.");
  }

  const unknown = await unlock(new Request(`${site}/api/unlock?payment_id=pay_doesNotExist123`));
  console.log(`unlock (unknown id) -> ${unknown.status} ${await unknown.text()}`);

  const dl = await download(
    new Request(`${site}/api/download`, {
      method: "POST",
      body: JSON.stringify({ key: "made-up-key-0000" }),
    }),
  );
  console.log(`download (made-up key) -> ${dl.status} ${await dl.text()}`);
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : "Failed.");
  process.exit(1);
});
