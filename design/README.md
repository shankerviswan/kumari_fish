# Kumari Fish Market: storefront and admin designs

Design B (shop first) with A (brand first), chosen by the owner. Mobile English, mobile Tamil and desktop, for the home page and the product page.

## Folders
- screens/ : full-size screenshots of every screen (01 to 06 Home and Product, 07 to 15 Cart, Checkout and Order status in English, Tamil and desktop, 16 to 17 Admin drafts). Re-exported 7 Dec 2026 at the real screen width. The sticky cart bar sits at the bottom of each page. Fonts are close to the real ones.
- source/ : the prototype source files (.dc.html). They open only in the Claude design canvas, not in a normal browser.

## Design tokens
- Header and footer: #0F3A47
- Page background: #F8F3EB
- Cards: #FFFDF9
- Primary button: #A64B22 (hover #8A3D1B), white text
- Body text: #1F2A30
- Secondary text: #5A6A72
- Borders: #E6DFD4
- WhatsApp button: #25D366 with #0F3A47 text
- Fonts: Inter, and Noto Sans Tamil for Tamil
- Radius: buttons 12, cards 16, inputs 10
- Button height 48. Tap targets at least 44. Spacing steps 8, 16, 24, 32, 48.

## What each screen has
Home: header with language switch and cart, delivery strip with PIN check, short hero, category shortcuts, product cards (size chips, quantity control), combos (sold-out aware, savings line), how we pack, delivery charges, footer, bottom cart bar.
Product: photo gallery, English and Tamil name, labels, size and price, stock and cut-off line, PIN check, quantity and add to cart, WhatsApp, details sections (ingredients, salt level, shelf life and storage, how to prepare, packing and licence), optional cooking video slot, combo suggestion.

## Must be configurable in the real build (nothing hardcoded)
Delivery localities, PIN codes, charges, free-delivery amount, cut-off time and days; product names (English and Tamil), sizes, prices, stock and labels; combo contents and price (savings calculated, not typed); FSSAI number, address, phone, order hours, packing steps; every text in both languages.

## Placeholders to replace
[time], [day], ₹XX, ₹XXX, [level], [Locality 1], [Locality 2], [Business address], [phone number], [days and times], FSSAI Lic. No., packing steps, product descriptions, ingredients, shelf life, storage and cooking text, and all photos and videos.

## Demo behaviour only (not final rules)
PIN 123456 on the home page gives a locality choice. On the product page any 6-digit PIN says "we deliver". Free delivery at three cart items is a demo; the real rule uses the order amount. Each screen keeps its own cart.

## Launch design scope

The owner admin handles website orders. Use the WhatsApp contact button for questions and order help. Keep order placement in website checkout.

Review and ship English only. Hide the public language chooser and keep Tamil out of launch navigation and public routes. Preserve existing Tamil design references and shared translation infrastructure for later.

## Prototype status

| Flow | Sources | Review status |
| --- | --- | --- |
| Home and product | English mobile, Tamil mobile, desktop | Approved design direction. Older screenshots may predate sticky cart changes. |
| Cart, checkout and order status | English mobile, Tamil mobile, desktop | Owner approved the mobile English flow. Full interaction checks and Tamil wording review are pending. Desktop Tamil layouts are pending. |
| Admin | Desktop and mobile | Drafts pending owner sign-off. |

Confirm whether “Cleaned” is a product label or variant. The blog and video section is later work.

## Interaction checks before sign-off

- (Done 7 Dec 2026) Screenshots re-exported at full size.
- Add an item on mobile Home and verify that the sticky cart bar appears. Walk through Cart → Checkout on mobile and verify the sticky summary on desktop.
- Show free-delivery progress from the discounted item total once the delivery zone is known. When the subtotal uses fixed combo prices, show combo savings as informational.
- Verify delivery eligibility with a served locality and PIN pair and an unsupported pair. Checkout must block unsupported addresses.

- Walk through checkout and order status in English on mobile and desktop.
- Show feedback when the chosen slot fills or the total changes before submission. Require review of any changed total before starting payment.
- Walk through pending payment, failed attempt and retry, hold expiry, late-payment review, cancellation and refund. Show confirmation only after verified capture. Omit COD from the launch design.
- Show the copyable private status link after order creation and verify return access and the expired-link experience. Agree the link lifetime, expiry recovery and post-delivery reporting window together.
- Verify that the admin can find paid orders in To pack, handle payment review, and record stock disposition after failed delivery.

## Notes for the storefront build (design versus real rules)

- The prototype language dropdown is a reference for post-launch localization. Omit it from the English-only launch.
- Product page: the optional usual price (crossed out, "Save ₹XX") and the line "Usual price shows only when the owner sets one..." are design notes. Do not build the usual price until its rules are agreed, and never show that note to customers.
- Product page: the cooking video slot and "Goes well with" suggestion are optional. The blog and videos are later work.
- PIN checks in the prototype are demos. The real check uses a locality and PIN pair from the delivery zone data and refuses unknown pairs.
- Free-delivery progress in the prototype counts items (3 items). The real rule uses the order amount after discount, from owner settings.
- Checkout and cart show "Pay online" selected first. While online payment is off, the real build shows only Cash on delivery.
- Prices, totals and stock shown anywhere come from the server. The prototype carts are local demos.
- "Cleaned" is still undecided: label or size option.
- Tamil wording is a draft and needs a Tamil speaker's review.
- Page footers show a large empty block in tall screenshots only because the screenshot frame is taller than the page.
