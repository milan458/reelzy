import type { Config as NetlifyConfig } from "@netlify/functions";
import { readConfig } from "../lib/config.ts";
import { DodoError, getPayment, listCustomerKeyGrants } from "../lib/dodo.ts";
import { configProblem, json } from "../lib/http.ts";

const PAYMENT_ID = /^[A-Za-z0-9_-]{1,100}$/;

function problem(message: string, status: number): Response {
  return json({ status: "error", message }, status);
}

export default async (req: Request): Promise<Response> => {
  if (req.method !== "GET") return problem("Use GET.", 405);
  let cfg;
  try {
    cfg = readConfig(["DODO_ENV", "DODO_API_KEY", "DODO_PRODUCT_ID"]);
  } catch (err) {
    const res = configProblem(err);
    if (res) return res;
    throw err;
  }

  const paymentId = new URL(req.url).searchParams.get("payment_id") ?? "";
  if (!PAYMENT_ID.test(paymentId)) return problem("That payment link is not valid.", 400);

  try {
    const payment = await getPayment(cfg, paymentId);
    if (!payment) return problem("We could not find that payment.", 404);

    const forThisPack = payment.productIds.includes(cfg.productId);
    if (payment.productIds.length > 0 && !forThisPack) {
      return problem("That payment is not for the reelzy founder pack.", 404);
    }
    if (payment.status === "failed" || payment.status === "cancelled") {
      return problem("That payment did not go through.", 400);
    }
    if (payment.status !== "succeeded" || !forThisPack || !payment.customerId) {
      return json({ status: "pending" });
    }

    const grants = await listCustomerKeyGrants(cfg, payment.customerId);
    const grant = grants.find((g) => g.paymentId === paymentId);
    if (!grant) return json({ status: "pending" });
    if (grant.status === "Revoked" || grant.status === "Failed") {
      return problem("This key is no longer active. Email us and we will sort it out.", 400);
    }
    if (grant.status !== "Delivered" || !grant.key) return json({ status: "pending" });
    return json({ status: "ok", key: grant.key, packAvailable: cfg.packAvailable });
  } catch (err) {
    if (err instanceof DodoError) {
      return problem("We could not check your payment just now. Please try again.", 502);
    }
    throw err;
  }
};

export const config: NetlifyConfig = { path: "/api/unlock" };
