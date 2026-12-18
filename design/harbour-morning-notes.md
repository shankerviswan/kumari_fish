# Harbour Morning notes

Home and Product follow the Harbour Morning exports in `design/design-reference`. Catalogue, prices, stock, combos, the cart, and the PIN-then-locality check still come from the app.

## Status

- **Home:** Harbour Morning restyle is in place.
- **Product:** Harbour Morning hero, purchase column, and “Also in the shop” are in place. Related strip stays a phone scroller until `lg`, then 2–3 columns; related cards show size + price. Plan: `docs/superpowers/plans/2026-12-16-harbour-morning-product.md`.
- **Cart:** Accepted. Harbour Morning page at `/[locale]/cart`. Plan: `docs/superpowers/plans/2026-12-17-harbour-morning-cart.md`.
- **Checkout:** Accepted. Harbour Morning layout at `/[locale]/checkout`. Plan: `docs/superpowers/plans/2026-12-17-harbour-morning-checkout.md`. Payment UI is cash on delivery only. The server still prices the order.
- **Order status:** Accepted. Harbour Morning layout at `/[locale]/orders/[token]`. Plan: `docs/superpowers/plans/2026-12-17-harbour-morning-order-status.md`.

## Delivery scope (do not confuse with UI)

Release 1 is **own delivery in owner-managed localities + PIN → zone**. Messaging stays “selected Kanyakumari areas”. Outside the list is correctly “we don’t deliver here yet.”

India-wide / Tamil Nadu-wide shipping is **not** a bigger PIN table. It needs a later **courier** mode (partner, rates, packaging, SLA copy, checkout without local slots). Until then, optional interim is WhatsApp quote for outside zones — without claiming India-wide checkout.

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
- Sample reviews, marked “Sample reviews” on the page
- Sample area names, used only when no delivery localities are stored: Nagercoil, Marthandam, Thuckalay, Colachel, Suchindram

Shop name, address, phone, hours, and FSSAI come from settings. The free-delivery amount comes from the zone. Product photos are the existing catalogue SVGs. Product cards show the other-locale name from `product_translations` when it differs.

## Left as they are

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
- The packing note stays in `sessionStorage` (`kumari-packing-note`). Checkout does not accept a note, so it is still not sent with the order.
- Checkout payment is a single selected cash-on-delivery tile. UPI, card, and netbanking are not offered, and the request still does not send a payment channel (the server keeps `channel: "cod"`).
- Checkout has no shop-pickup choice. The order is delivery to a served locality and PIN, plus a slot.
- Checkout has no street-address field. The current order API does not store one.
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
- The shell cart bar is hidden when the cart is empty, and also on `/cart`, `/checkout`, and `/orders`. Checkout uses its own Place order bar on the phone; the desktop aside has the Place order button. The header cart control still opens `/cart`.
- Order status has no street address, PIN, or locality. Those are not stored on `orders`. The delivering-to tile shows the customer name and phone. The slot name comes from `slots`. Line size comes from the variant when the line has one. Checkout already appends that size to the English and Tamil snapshot names, so the meta line does not repeat it.
- Order status does not show a tracking link, a rating, or report-a-problem. Cancelled and failed delivery use a banner instead of the four-step happy path.
- Order status uses the shared shell header and footer. The prototype sticky header is not copied. The items total is labelled “Order total” because cash on delivery is not paid yet.
- An empty basket shows a browse link back to the shop. The free-delivery banner still shows the amount left.

## Open follow-ups

Launch blockers (need backend and DB work, not a visual pass):

- **Delivery address on orders.** Store `delivery_pin`, `delivery_locality`, `street_address`, and optional `landmark` on `orders` (one migration). Collect street address and landmark on checkout. Save them in the order creation transaction. Show them on the order status page and the admin dispatch list. Without these, the owner cannot deliver.
- **Prepaid checkout.** Release 1 expects Razorpay prepaid with webhook capture. Checkout is still COD-only. Public ordering stays off until a Test Mode capture passes.

Order status:

- **Timeline comment.** The code comment in `order-status-view.tsx` says step 1 is done for any live order. The `PendingPayment` case shows “Waiting for payment” as current. Fix the comment, not the behaviour.
- **Live variant size fallback.** `order_lines` has no size column. The status query reads the current `variants.size_label`. If a size label is renamed later, older orders can show the new label. Fix by storing `size_label` on `order_lines` (needs a column).
- **Post-dispatch WhatsApp line.** The hero always says packing and dispatch updates will be sent on WhatsApp. For `OutForDelivery`, `Delivered`, and `FailedDelivery`, use shorter copy such as “Need help? Message us on WhatsApp.”

Cart and checkout:

- **Stale cart price.** A line keeps the `pricePaise` it was added with until it is removed and added again. Checkout still prices from the server, so totals stay correct, but the display can lag a catalogue price change.
- **Cart empty flash.** The cart can show “empty” for one frame before saved lines load from localStorage.
- **Missing zone fallback.** With no zone row, `freeAbovePaise` is 0, so the banner says “Free delivery unlocked!” while delivery says “Calculated at checkout”.
- **Packing note.** The note lives in `sessionStorage` only. Checkout does not send it. Decide whether to add a note field to orders.

Testing and data:

- **Sold-out path.** The sample catalogue has no fully sold-out product. Set stock to zero on one product to check the stamp, dashed card, and notify link.
- **Dev data.** Smoke orders and a temporary “Morning run” slot were added to the local database. Clean them up or reset before a demo.
- **Related strip.** At `md` to `lg` widths, check the related cards again with more than one sellable sibling in the catalogue.
- **Hydration overlay.** The dev overlay appears after Add on Home. Confirm it is the browser tool, not a markup mismatch.
