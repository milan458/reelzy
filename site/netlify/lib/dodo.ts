// Small fetch-based client for the Dodo Payments calls the site needs.
// The API key is only ever placed in the Authorization header.

import type { Config } from "./config.ts";

export class DodoError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "DodoError";
    this.status = status;
  }
}

async function call(cfg: Config, path: string, init: { method?: string; body?: unknown } = {}): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(cfg.baseUrl + path, {
      method: init.method ?? "GET",
      headers: {
        Authorization: `Bearer ${cfg.apiKey}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
  } catch {
    throw new DodoError(0, "Could not reach Dodo Payments.");
  }
  if (!res.ok) throw new DodoError(res.status, `Dodo Payments answered ${res.status}.`);
  try {
    return await res.json();
  } catch {
    throw new DodoError(res.status, "Dodo Payments sent an unreadable answer.");
  }
}

function obj(v: unknown): Record<string, unknown> {
  return typeof v === "object" && v !== null ? (v as Record<string, unknown>) : {};
}

export async function createCheckoutSession(cfg: Config, returnUrl: string): Promise<string> {
  const data = obj(
    await call(cfg, "/checkouts", {
      method: "POST",
      body: { product_cart: [{ product_id: cfg.productId, quantity: 1 }], return_url: returnUrl },
    }),
  );
  if (typeof data.checkout_url !== "string" || data.checkout_url === "") {
    throw new DodoError(502, "Dodo Payments gave no checkout address.");
  }
  return data.checkout_url;
}

export interface Payment {
  status: string | null;
  productIds: string[];
  customerId: string | null;
}

/** Returns null when Dodo does not know the payment. */
export async function getPayment(cfg: Config, paymentId: string): Promise<Payment | null> {
  let data: Record<string, unknown>;
  try {
    data = obj(await call(cfg, `/payments/${encodeURIComponent(paymentId)}`));
  } catch (err) {
    if (err instanceof DodoError && (err.status === 404 || err.status === 422)) return null;
    throw err;
  }
  const cart = Array.isArray(data.product_cart) ? data.product_cart : [];
  const productIds = cart
    .map((line) => obj(line).product_id)
    .filter((id): id is string => typeof id === "string");
  const customerId = obj(data.customer).customer_id;
  return {
    status: typeof data.status === "string" ? data.status : null,
    productIds,
    customerId: typeof customerId === "string" ? customerId : null,
  };
}

export interface KeyGrant {
  status: string;
  key: string | null;
  keyStatus: string | null;
  paymentId: string | null;
}

const PAGE_SIZE = 100;
const MAX_PAGES = 20;

function toGrant(raw: unknown): KeyGrant {
  const g = obj(raw);
  const lk = obj(g.license_key);
  return {
    status: typeof g.status === "string" ? g.status : "",
    key: typeof lk.key === "string" ? lk.key : null,
    keyStatus: typeof lk.status === "string" ? lk.status : null,
    paymentId: typeof g.payment_id === "string" ? g.payment_id : null,
  };
}

/** The licence-key grants of one customer. */
export async function listCustomerKeyGrants(cfg: Config, customerId: string): Promise<KeyGrant[]> {
  const out: KeyGrant[] = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const data = obj(
      await call(
        cfg,
        `/customers/${encodeURIComponent(customerId)}/entitlement-grants?integration_type=license_key&page_size=${PAGE_SIZE}&page_number=${page}`,
      ),
    );
    const items = Array.isArray(data.items) ? data.items : [];
    out.push(...items.map(toGrant));
    if (items.length < PAGE_SIZE) break;
  }
  return out;
}

export async function validateLicence(cfg: Config, key: string): Promise<boolean> {
  const data = obj(await call(cfg, "/licenses/validate", { method: "POST", body: { license_key: key } }));
  return data.valid === true;
}

/** The ids of the licence-key entitlements attached to the founder pack product. */
export async function productKeyEntitlements(cfg: Config): Promise<string[]> {
  const data = obj(await call(cfg, `/products/${encodeURIComponent(cfg.productId)}`));
  const list = Array.isArray(data.entitlements) ? data.entitlements : [];
  return list
    .map(obj)
    .filter((e) => e.integration_type === "license_key" && typeof e.id === "string")
    .map((e) => e.id as string);
}

/** True when `key` was issued (and is active) under one of the entitlements. */
export async function keyIssuedUnder(cfg: Config, entitlementIds: string[], key: string): Promise<boolean> {
  for (const id of entitlementIds) {
    for (let page = 0; page < MAX_PAGES; page++) {
      const data = obj(
        await call(
          cfg,
          `/entitlements/${encodeURIComponent(id)}/grants?status=Delivered&page_size=${PAGE_SIZE}&page_number=${page}`,
        ),
      );
      const items = Array.isArray(data.items) ? data.items : [];
      for (const raw of items) {
        const grant = toGrant(raw);
        if (grant.key === key && grant.keyStatus === "active") return true;
      }
      if (items.length < PAGE_SIZE) break;
    }
  }
  return false;
}
