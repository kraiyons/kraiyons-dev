# kraiyons.dev

Krai's personal website. Next.js (pages router), TypeScript and CSS Modules. All copy lives in `lib/content.ts`.

Needs Node 22.18 or newer (tests run TypeScript directly).

```bash
yarn          # install
yarn dev      # local server on http://localhost:3000
yarn build    # production build, as static files in out/
yarn start    # serve out/ the way Cloudflare Workers does
yarn lint     # ESLint
yarn test     # node:test, files matching lib/**/*.test.ts
```

Set `NEXT_PUBLIC_GA_ID` to enable Google Analytics. Without it no analytics scripts are loaded.

## Hosting

The site is plain static files. On Cloudflare Workers use build command `yarn build` and deploy command `npx wrangler deploy`, with build variables `NODE_VERSION=22.18.0` and `YARN_VERSION=1.22.22`. `wrangler.jsonc` points at `out/`, and its `name` must match the Worker's name. Redirects and cache headers for Cloudflare are in `public/_redirects` and `public/_headers`. `vercel.json` keeps the same redirect working on Vercel.

## The board

The page runs on a coach's board that plays one possession as you scroll. `lib/board/play.ts` holds the whole play: positions, routes and camera angles for each section, in a wide and a narrow version. It feeds two drawings of the same thing:

- `lib/board/still.ts` makes SVG while the page is built. It shows first, and stays when there is no WebGL, with reduced motion and with Save-Data.
- `components/Board/world.ts` draws it with three.js once the page is idle, and only renders when something moves.

Mark text that the drawing should keep clear of with `data-calm`.

## The game

`components/Court/engine.ts` runs the shooting game in side view, in metres, on the physics and the agent in `lib/game/`. It hands each picture to one of two drawings:

- `components/Court/draw.ts` paints it flat on a canvas. It shows first, and stays in the same cases as the still board.
- `components/Court/court3d.ts` draws it as a small stage set with three.js. The guard is in `figurine.ts`, the court and the estate in `set.ts`. The ball flies in the plane of the card's window (`lib/game/view.ts`), so it is at the same pixel in both, wherever the eye is.

Under the card, `Loop.tsx` shows the agent's own numbers as it plans, shoots, measures and adjusts (`lib/game/loop.ts`), and `Score.tsx` the visitor's baskets in a row (`lib/game/streak.ts`). The best streak stays in the browser's local storage. `/?streak=5` on the address is a dare to beat 5; the number is whatever the link says and is not checked.
