# Harbour Morning notes

Home and Product follow the Harbour Morning exports in `design/design-reference`. Catalogue, prices, stock, combos, the cart, and the PIN-then-locality check still come from the app.

## Status

- **Home (v1 + real photos):** Harbour Morning `v1/` pass is in place: consolidated sticky header with top-right Basket pill (icon, count badge, live rupee subtotal) and inline sand PIN row, phone-only (`md:hidden`) bottom floating cart bar, and 14 real JPEG photos in `web/public/catalogue/` (hero shop photo, 3 process step photos, product & combo photos). Plan: `docs/superpowers/plans/2026-12-18-stitch-v1-home-and-photos.md`.
- **Category & Product List:** Harbour Morning `v1/` page at `/[locale]/products` with desktop sticky left filter sidebar (search, categories with counts, budget filters, reset), mobile stacked filter toolbar, sort select, and 2–4 column product grid reusing `listCatalogue()` and `useCart()`. Plan: `docs/superpowers/plans/2026-12-18-stitch-v1-category-product-list.md`.
- **Product:** Harbour Morning hero, purchase column, and “Also in the shop” are in place. Related strip stays a phone scroller until `lg`, then 2–3 columns; related cards show size + price. Plan: `docs/superpowers/plans/2026-12-16-harbour-morning-product.md`.
- **Cart:** Accepted. Harbour Morning page at `/[locale]/cart`. Plan: `docs/superpowers/plans/2026-12-17-harbour-morning-cart.md`.
- **Checkout:** Accepted. Harbour Morning layout at `/[locale]/checkout`. Plan: `docs/superpowers/plans/2026-12-17-harbour-morning-checkout.md`. Offers Razorpay online payment alongside COD when Razorpay env keys are set; falls back to COD-only otherwise. The server still prices the order.
- **Order status:** Accepted. Harbour Morning layout at `/[locale]/orders/[token]`. Plan: `docs/superpowers/plans/2026-12-17-harbour-morning-order-status.md`.
- **Policies & Support:** Harbour Morning `v1/` page at `/[locale]/policies` with desktop sticky quick-jump sidebar, mobile anchor pills, and sections for Delivery Policy, Freshness & Refunds, FAQ accordion, Contact & Shop Location, Privacy Policy, and Terms of Service backed by `loadStore()` and DB zone/locality data. All 6 `StoreShell` footer links now route to `/[locale]/policies#<section>`.
- **Staff Ops Dashboard (`/ops`):** Custom Harbour Morning staff console backed by Payload `Users` session auth (`owner` / `staff`) with `/ops/login`, `/ops` Overview (clickable KPIs, recent orders, low-stock alerts), `/ops/orders` (Active Queue vs Completed & Cancelled, inline cancel stock disposition, refund/review resolution, order-link re-issue, and manual expired-hold release), `/ops/products` (inline price/stock via `apply_inventory`, add/edit product, media upload via `/api/media`, combos), and `/ops/settings` (Delivery Slots, Zones & PINs, Shop Details). Cron endpoint `POST /api/cron/release-holds` (protected by `CRON_SECRET`) releases expired online holds. COD holds do not expire.

## Delivery scope (do not confuse with UI)

**All-India courier** is the default for any valid PIN: prepaid only, flat charge, free above the amount in settings. **Local direct delivery** is an optional choice for configured Kanyakumari PINs, with a slot and online or COD payment.

## Hardcoded until settings or ui_strings hold them

- Header tagline: Kanyakumari Shop & Online · Est. 1998
- Hero badge: Kanyakumari Shop & Online
- Hero title: Sun-Dried Karuvadu & Small-Batch Fish Oorugai
- Hero action: Shop All Items
- Search placeholder: Search nethili, vanjaram, oorugai...
- Chip labels: All, Karuvadu, Fish Oorugai, Combos
- Budget tiles: Under ₹250, Under ₹500, Under ₹750
- Empty filter message: No dry fish or oorugai matched that search or budget.
- Sold-out stamp and “Back soon” chip on fully unavailable products
- Product sold-out action: Notify me on WhatsApp
- Also in the shop section title
- Sample area names, used only when no delivery localities are stored: Nagercoil, Marthandam, Thuckalay, Colachel, Suchindram

Shared screen text has English defaults in `web/src/server/storeText.ts`. A `ui_strings` row for the same key overrides the default. Claims the client still has to confirm are in `design/client-questions.md`.

Shop name, address, phone, hours, and FSSAI come from settings. The courier charge and free-delivery amount come from settings, and the local free-delivery amount comes from the zone. Product, combo, hero, and process photos use the 14 local JPEG files in `web/public/catalogue/`. Product cards show the other-locale name from `product_translations` when it differs.

## Left as they are

- Home trust, after the delivery section, uses only saved shop settings: the shop name as its title, plus the non-blank address, phone, order hours, and FSSAI. The block is omitted when all four facts are blank. Unconfirmed process claims stay until the client answers `design/client-questions.md`.
- Product keeps a single image (no gallery).
- Product has no prep or cleaning chips.
- Product has no curated “Pairs Well With”. “Also in the shop” lists up to four other catalogue products that have a sellable variant.
- Product has no usual price and no cooking video.
- The inline PIN check still requires a served locality after Check.
- Product uses the shared shell header, not the prototype’s contextual header.
- Product adds one pack with Add to cart, then uses the same cart stepper as Home. The button does not show a pre-add line total.
- Fully sold-out stamp and WhatsApp notify are implemented; the sample catalogue has no fully sold-out product, so that path needs stock set to zero to see live.
- The custom combo builder screen is not built. The Home banner CTA opens WhatsApp with a custom-combo message instead.
- Pairing lines are omitted because the catalogue has no pairing text.
- Cart line prices are display-only `pricePaise`. Checkout still recalculates the payable total from cart keys.
- Cart delivery uses the first zone’s `charge_paise` and `free_above_paise`. The bill shows Free once the item subtotal meets that threshold. If the zone row is missing, delivery reads “Calculated at checkout”.
- “Add before checkout” offers up to two sellable catalogue products whose first in-stock size is not already in the cart. There is no curated upsell list.
- The packing note is kept in `sessionStorage` (`kumari-packing-note`), carried into checkout (editable, capped at 300 chars), saved on the order, and cleared after checkout.
- Checkout payment offers UPI / Cards / Netbanking (Razorpay) alongside Cash on Delivery when `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` are configured; otherwise it shows the single selected cash-on-delivery tile.
- Checkout has no shop-pickup choice. The order is delivery to a served locality and PIN, plus a slot.
- Checkout collects a required street address and an optional landmark alongside PIN and locality, and saves all four on the order.
- Checkout does not show an in-page thank-you. A successful order still redirects to `/[locale]/orders/[token]`.
- The checkout bill is a display estimate from cart `pricePaise` and the first zone’s charge and free-delivery threshold, using the same rules as the cart. The server remains the authority for the payable total.
- Checkout omits the prototype sticky brand header, GST line, and FSSAI line. Shop details stay in the shared shell footer.
- The cart dialog is gone. The header cart control and the shell bar open `/cart`. On `/cart` the shell bar is hidden and the page sticky bar links to checkout. That phone bar is hidden from `lg` up; the desktop aside has the checkout link.
- The prototype address, FSSAI number, and GST line are not copied.

## Behaviour that differs from the export

A PIN alone does not confirm delivery. The strip lists localities and confirms only the chosen locality and PIN pair. After that confirmation, the strip shows the chosen PIN and a Change control. The edit row keeps label, short PIN field, and Check on one line; the locality picker still appears underneath when needed.

Phone Home product cards sit in a horizontal snap strip (~260px wide). From `md` up they use the grid.

## Missing states

- A search or budget with no match shows the empty message and Reset.
- Sold-out sizes stay disabled. Fully sold-out products use the dashed card, stamp, and muted treatment.
- An unknown PIN and a locality outside the zone keep their existing messages.
- The product page now has a phone sticky Add to cart bar, hidden from `lg` up. It shows the selected size price and the same Add to cart, quantity stepper, or WhatsApp notify action as the in-page purchase box, which stays on both phone and desktop. The shell cart bar is hidden on the product page.
- The shell cart bar is hidden when the cart is empty, and also on `/cart`, `/checkout`, `/orders`, and product pages (`/products/[slug]`). Checkout uses its own Place order bar on the phone; the desktop aside has the Place order button. The header cart control still opens `/cart`.
- The delivering-to tile on order status shows the customer name, phone, street address, optional landmark, locality, and PIN when stored on the order. The slot name comes from `slots`. Line size comes from the variant when the line has one. Checkout already appends that size to the English and Tamil snapshot names, so the meta line does not repeat it.
- Order status does not show a tracking link, a rating, or report-a-problem. Cancelled and failed delivery use a banner instead of the four-step happy path.
- Order status uses the shared shell header and footer. The prototype sticky header is not copied. The items total is labelled “Order total” because cash on delivery is not paid yet.
- An empty basket shows a browse link back to the shop. The free-delivery banner still shows the amount left.

## Open follow-ups

Launch blockers (need backend and DB work, not a visual pass):

- **Prepaid checkout.** Razorpay prepaid checkout and signed webhook capture are wired (enabled when `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` are set and online payments are enabled in `/ops/settings`). A Test Mode payment was confirmed by the webhook on the Railway site on 2026-12-29. Repeat the check after moving to the client's Razorpay account.
- **Deployment & launch ops.** Settings live on the Railway service: root directory `web`, Railpack, pre-deploy `npm run migrate:release`, start `npm start`. Set `DATABASE_URL`, `PAYLOAD_SECRET`, and `CRON_SECRET`, attach a volume at `/app/media`, and schedule `POST /api/cron/release-holds` every 5–10 minutes. On Railway this is the `release-holds` function, every 10 minutes. The catalogue starts empty; add products in `/ops/products`.

Products:

- **Archive a product in `/ops/products`.** Archive hides a product from the shop, product page, cart suggestions, and low-stock alerts. Checkout refuses that product, and a combo that uses it is unavailable. Past orders stay readable. Restore puts it back on sale. Stock is left as it is. Permanent delete is still not offered, because orders, stock history and combos refer to the pack sizes.

Cart and checkout:

- **Stale cart price.** A line keeps the `pricePaise` it was added with until it is removed and added again. Checkout still prices from the server, so totals stay correct, but the display can lag a catalogue price change.

Testing and data:

- **Sold-out path.** The sample catalogue has no fully sold-out product. Set stock to zero on one product to check the stamp, dashed card, and notify link.
- **Dev data.** Smoke orders and a temporary “Morning run” slot were added to the local database. Clean them up or reset before a demo.
- **Related strip.** At `md` to `lg` widths, check the related cards again with more than one sellable sibling in the catalogue.
- **Hydration overlay.** The dev overlay appears after Add on Home. Confirm it is the browser tool, not a markup mismatch.
