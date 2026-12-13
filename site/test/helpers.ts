import { vi } from "vitest";

export const PRODUCT = "pdt_reelzy";

export function setEnv(extra: Record<string, string> = {}): void {
  vi.stubEnv("DODO_ENV", "test");
  vi.stubEnv("DODO_API_KEY", "dummy-key");
  vi.stubEnv("DODO_PRODUCT_ID", PRODUCT);
  vi.stubEnv("URL", "https://reelzy.example");
  vi.stubEnv("PACK_AVAILABLE", "");
  for (const [k, v] of Object.entries(extra)) vi.stubEnv(k, v);
}

export interface Call {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: unknown;
}

type Reply = { status?: number; body?: unknown };

/** Replace fetch with a router: the first matching [pattern, reply] answers. */
export function mockFetch(routes: [RegExp, Reply | ((c: Call) => Reply)][]): Call[] {
  const calls: Call[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit = {}) => {
      const call: Call = {
        url,
        method: init.method ?? "GET",
        headers: (init.headers ?? {}) as Record<string, string>,
        body: typeof init.body === "string" ? JSON.parse(init.body) : undefined,
      };
      calls.push(call);
      for (const [pattern, reply] of routes) {
        if (pattern.test(url)) {
          const r = typeof reply === "function" ? reply(call) : reply;
          return new Response(JSON.stringify(r.body ?? {}), { status: r.status ?? 200 });
        }
      }
      return new Response("{}", { status: 404 });
    }),
  );
  return calls;
}
