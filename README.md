# Angular starter

Install dependencies with `npm ci`, then run `npm start` for local development.
Run `npm test -- --watch=false` for tests and `npm run build` for a production
build. The browser build is written to `dist/app/browser`.

PrimeNG uses the `PRIMENG_LICENSE` environment variable during production
builds. Set it locally when needed and provide it as an Actions secret for
deployments. The development server runs without a license by default.
