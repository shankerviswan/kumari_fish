# Kumari Fish Market

Online store for Karuvadu (dried fish) and Fish Oorugai (fish pickle). Home delivery in selected Kanyakumari areas first; courier delivery later.

## Status
Storefront prototypes cover home, product, cart, checkout and order status. The owner reviewed the storefront screens, and mobile English checkout is approved. English interaction checks and admin sign-off are pending. The disposable technical PoC has been run: 12 checks passed, and the Razorpay check is blocked until test keys are set. Results are in [poc/RESULTS.md](poc/RESULTS.md). Production development is underway. Public checkout stays disabled until a Razorpay Test Mode checkout and capture webhook pass.

## Planned stack (Release 1)
Next.js, Payload CMS, PostgreSQL, Razorpay (Shopify as fallback). English-only launch. Tamil is deferred until after launch. Prepaid Razorpay guest checkout at launch. COD and automated notifications are deferred.

## Folders
- `design/` : storefront and admin prototypes, screenshots, design prompt and design tokens.
- `docs/` : project plan (Version 2 baseline), Release 1 spec, state transitions, architecture. See [the PoC plan](docs/POC_PLAN.md) for the technical pass criteria.
- `poc/` : disposable PostgreSQL proof and its check results. This is not the production app.
- `web/` : production app. Milestone 1 is the schema and tests. See [web/LOCAL.md](web/LOCAL.md).
- `handover/` : notes for whoever builds it.

## Principles
Everything business-related (delivery areas, charges, cut-off, prices, stock, combos, texts) is set in the admin, not hardcoded. The server decides prices and stock; money is stored in paise.
