# kraiyons.dev

Krai's personal website. Next.js (pages router), TypeScript and CSS Modules. All copy lives in `lib/content.ts`.

Needs Node 22.18 or newer (tests run TypeScript directly).

```bash
yarn          # install
yarn dev      # local server on http://localhost:3000
yarn build    # production build
yarn lint     # ESLint
yarn test     # node:test, files matching lib/**/*.test.ts
```

Set `NEXT_PUBLIC_GA_ID` to enable Google Analytics. Without it no analytics scripts are loaded.

## The board

The page runs on a coach's board that plays one possession as you scroll. `lib/board/play.ts` holds the whole play: positions, routes and camera angles for each section, in a wide and a narrow version. It feeds two drawings of the same thing:

- `lib/board/still.ts` makes SVG while the page is built. It shows first, and stays when there is no WebGL, with reduced motion and with Save-Data.
- `components/Board/world.ts` draws it with three.js once the page is idle, and only renders when something moves.

Mark text that the drawing should keep clear of with `data-calm`.
