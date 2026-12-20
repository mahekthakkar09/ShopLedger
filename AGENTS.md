# Repository Guidelines

## Project Structure & Module Organization

`server.js` creates the Express app and mounts API routes. Keep HTTP handlers in `routes/`, reusable business logic in `lib/`, and browser assets in `public/` (`index.html`, `js/app.js`, `css/style.css`). `config.js` holds shop, tax, inventory, and coupon settings. `data/db.json` is the app’s file-backed data store; treat edits to its records as data migrations and preserve its existing shape. Printable invoices are rendered by `lib/invoice.js`.

## Build, Test, and Development Commands

- `npm start` runs `node server.js` and serves the app on the configured port (default `3000`).
- There is no build script. The current `npm test` script is a placeholder that exits with an error; do not treat it as a passing test suite.

Install dependencies from the checked-in manifest only when authorized. Do not edit database data as part of routine startup or validation.

## Coding Style & Naming Conventions

Follow the existing CommonJS style: `require`/`module.exports`, `var`, semicolons, and two-space indentation. Use lower-case filenames such as `routes/orders.js`; name exported functions for their behavior (`computeTotals`, `chargeOrderToKhata`). Keep route parsing in routers and calculations or persistence in `lib/` modules. No formatter or linter is configured.

## Testing Guidelines

No test framework, test files, or coverage target is currently configured. For changes to pricing, GST, coupons, stock, khata, or invoice calculations, add focused tests before relying on manual checks. Keep tests aligned with the existing module boundaries and document a real test command when a framework is added.

## Commit & Pull Request Guidelines

This checkout has no Git metadata, so local commit conventions cannot be verified. Use short imperative commit subjects. Pull requests should describe behavior changes, list validation performed and gaps, link related issues, and include screenshots for UI changes.

## Security & Configuration

Do not commit real credentials or customer data. Move hardcoded secrets and environment-specific values out of source before production use; escape or safely render data inserted into HTML.
