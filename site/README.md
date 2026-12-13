# reelzy site

Static pages in `public/` plus three Netlify Functions (`netlify/functions/`).
Payments and licence keys run through Dodo Payments. No framework, no build
step for pages, no runtime dependencies.

## Settings (Netlify environment variables)

| Name | Meaning |
| --- | --- |
| `DODO_ENV` | `test` or `live`. |
| `DODO_API_KEY` | Secret API key for that mode. Never commit it. |
| `DODO_PRODUCT_ID` | Id of the founder pack product (printed by setup-dodo). |
| `PACK_AVAILABLE` | `true` releases downloads. Anything else holds them. |
| `URL` | Set by Netlify. Used for the checkout return address. |

A missing setting makes a function answer 500 with one line naming it.

## Set up Dodo (test mode)

    cd site && npm ci
    DODO_ENV=test DODO_API_KEY=<test key> npm run setup-dodo

It creates the brand `reelzy` and product `reelzy founder pack` if they do not
exist, never changes existing objects, and writes `dodo.test.json`. Put the
printed `productId` into `DODO_PRODUCT_ID`. A second run creates nothing.

## Switch from test to live

1. Run `DODO_ENV=live DODO_API_KEY=<live key> npm run setup-dodo`.
2. In Netlify set `DODO_ENV=live`, `DODO_API_KEY=<live key>` and
   `DODO_PRODUCT_ID=<productId from dodo.live.json>`.
3. Redeploy, then buy once with a real card and refund it.

## Release downloads

Replace `private/reelzy-pack.zip` with the real pack, set `PACK_AVAILABLE=true`
in Netlify and redeploy. (`npm run make-placeholder` rewrites the placeholder.)
The zip is bundled with the download function and is never in `public/`.

## Checks

    npm run typecheck && npm test
    npm run try-handlers   # real calls in DODO_ENV; needs the settings above

On a machine behind an HTTP proxy, run Node 22 commands with
`NODE_USE_ENV_PROXY=1`.
