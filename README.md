# FitCal

Mobile-first nutrition and activity tracking in Hebrew and English.

The deployed journal uses Google sign-in with verified Gmail accounts and Supabase row-level security. Meals and food preferences sync per account. Enable VITE_GEMINI_ENABLED=true at build time for the chat and photo interface. The Israeli catalog resolves weighed products before any model call. See [release checks](prd/release-checks.md).

## Run locally

Use Node.js 24. Run `npm ci` then `npm run dev`. Open the printed URL under `/FitCal_app/`. Append `?demo` for an isolated preview.

## Verify

Run `npm test`, `npm run build` and `node tests/mobile.mjs` (requires Edge). Run node tests/cloud.mjs for a read-only live check of anonymous access denial and Google provider availability.

[Product requirements and designs](prd/README.md) · [Operations](prd/operations.md)


## Israeli nutrition search

The search index uses the [Israeli Ministry of Health national nutrition database](https://data.gov.il/datasets/ministry-health/nutrition-database), resource c3cb0630-0650-46c1-a068-82d575c094b2. Run node scripts/foods.mjs to refresh. Only rows with complete calorie, protein, carbohydrate and fat data per 100 g are shown. Gemini estimates are separate from verified catalog lookup.
