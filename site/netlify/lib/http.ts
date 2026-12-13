import { ConfigError } from "./config.ts";

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

export function plain(message: string, status: number): Response {
  return new Response(message + "\n", {
    status,
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
  });
}

/** Turn a configuration problem into a one-line 500. Anything else is not handled here. */
export function configProblem(err: unknown): Response | null {
  if (err instanceof ConfigError) return plain(err.message, 500);
  return null;
}
