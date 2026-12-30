# FitCal

Mobile-first nutrition and activity tracking in Hebrew and English.

Local dashboard, daily goals, manual nutrition by weight, activity totals and JSON backup. Local data stays in this browser. Optional Supabase journal via Settings or `?cloud` uses Google OAuth in testing mode with one approved owner. Open http://localhost:5173/FitCal_app/?cloud and refresh to load changes from another device. No automatic import, AI or billing.

## Run locally

Use Node.js 24. Run `npm ci` then `npm run dev`. Open the printed URL under `/FitCal_app/`. Append `?demo` for an isolated preview.

## Verify

Run `npm test`, `npm run build` and `node tests/mobile.mjs` (requires Edge). Run node tests/cloud.mjs for a read-only live check of anonymous access denial and Google provider availability.

[Product requirements and designs](prd/README.md) · [Operations](prd/operations.md)

