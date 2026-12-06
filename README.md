# Kumari Fish Market

Online store for Karuvadu (dried fish) and Fish Oorugai (fish pickle). Home delivery in selected Kanyakumari areas first; courier delivery later.

## Status
Design approved for the home page and product page. No application code yet; code starts after the cart and checkout design is approved.

## Planned stack (Release 1)
Next.js, Payload CMS, PostgreSQL, Razorpay (Shopify as fallback). English and Tamil from the start. Guest checkout, no login.

## Folders
- `design/` : final home and product page screens, source files, design prompt and design tokens.
- `docs/` : project plan (Version 2 baseline), Release 1 spec, state transitions, architecture. `PENDING_DOC_UPDATES.md` lists fixes still to be applied to these files.
- `handover/` : notes for whoever builds it.

## Principles
Everything business-related (delivery areas, charges, cut-off, prices, stock, combos, texts) is set in the admin, not hardcoded. The server decides prices and stock; money is stored in paise.
