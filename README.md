# kraiyons.dev

Krai Alapide's personal website. Next.js (pages router), TypeScript and CSS Modules. All copy lives in `lib/content.ts`.

Needs Node 22.18 or newer (tests run TypeScript directly).

```bash
yarn          # install
yarn dev      # local server on http://localhost:3000
yarn build    # production build
yarn lint     # ESLint
yarn test     # node:test, files matching lib/**/*.test.ts
```

Set `NEXT_PUBLIC_GA_ID` to enable Google Analytics. Without it no analytics scripts are loaded.
