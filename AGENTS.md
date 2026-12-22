# Kumari Fish Market

Guidance for later storefront work. Keep changes small and easy to follow.

## Screen work

- Change one screen at a time. Home, Product, cart, and checkout Harbour Morning restyles are done. Next is order status.
- Home phone: `design/design-reference/variant_a_harbour_morning/code.html`
- Home desktop: `design/design-reference/harbour_morning_home_desktop/code.html`
- Product phone: `design/design-reference/harbour_morning_product_detail/code.html`
- Product desktop: `design/design-reference/harbour_morning_product_detail_desktop/code.html`
- Cart phone: `design/design-reference/harbour_morning_cart/code.html`
- Cart desktop: `design/design-reference/harbour_morning_cart_desktop/code.html`
- Checkout phone: `design/design-reference/harbour_morning_checkout/code.html`
- Checkout desktop: `design/design-reference/harbour_morning_checkout_desktop/code.html`
- Order status phone: `design/design-reference/harbour_morning_order_confirmation_status/code.html`
- Order status desktop: `design/design-reference/harbour_morning_order_confirmation_status_desktop/code.html`
- Copy the layout. Do not copy the prototype HTML, the Tailwind CDN, inline scripts, or remote Stitch photos.
- Use the existing catalogue images. If a photo is missing, use the matching file in `web/public/catalogue`.

## What must stay the same

- Catalogue, pricing, inventory, delivery, payment, and order behaviour stay unchanged while a screen is restyled.
- Shop name, address, phone, hours, FSSAI, delivery charge, and the free-delivery amount come from settings or zone data.
- Launch pages stay in English. Do not add the language switch back.
- For direct local delivery, confirm delivery only after the customer chooses a served locality for the PIN.
- Do not change the database for a visual pass.
- Delivery supports two modes: All-India courier by default (any valid 6-digit Indian PIN, prepaid online only, flat charge with free-above threshold from settings) and optional direct local delivery for configured Kanyakumari zone PINs (slot required, online or COD).
- Checkout and the server remain the authority for payable totals. Any prices kept on cart lines are for display and free-delivery progress only.

## Code style

- Keep names tied to what the piece shows, such as `ProductCard`, `CategoryChips`, and `DeliveryStrip`.
- Prefer the catalogue fields already returned by the server. Do not add a second data shape for the same product.
- Comment a rule that the code does not make obvious. Do not comment every line.
- Replace unused screen markup once the new screen works. Do not leave the old markup commented out.
- If an older layout must stay for now, say so in `design/harbour-morning-notes.md`.

## Check

Compare the screen with the export at about 390px and 1280px, then stop for review.
