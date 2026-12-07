# Kumari Fish Market: storefront and admin designs

Design B (shop first) with A (brand first), chosen by the owner. Mobile English, mobile Tamil and desktop, for the home page and the product page.

## Folders
- screens/ : storefront screenshots. Fonts are approximate in these pictures.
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

## Prototype status

| Flow | Sources | Review status |
| --- | --- | --- |
| Home and product | English mobile, Tamil mobile, desktop | Approved design direction. Older screenshots may predate sticky cart changes. |
| Cart, checkout and order status | English mobile, Tamil mobile, desktop | Owner approved the mobile English flow. Full interaction checks and Tamil wording review are pending. Desktop Tamil layouts are pending. |
| Admin | Desktop and mobile | Drafts pending owner sign-off. |

Confirm whether “Cleaned” is a product label or variant. The blog and video section is later work.

## Interaction checks before sign-off

- Re-export English mobile screenshots 07–09 from the design canvas. The current exports are 21–22 px wide.
- Add an item on mobile Home and verify that the sticky cart bar appears. Walk through Cart → Checkout on mobile and verify the sticky summary on desktop.
- Show free-delivery progress from the discounted item total once the delivery zone is known. When the subtotal uses fixed combo prices, show combo savings as informational.
- Verify delivery eligibility with a served locality and PIN pair and an unsupported pair. Checkout must block unsupported addresses.

- Switch between English and Tamil from checkout without leaving the step or losing the cart, delivery selection or entered fields.
- Show feedback when the chosen slot fills or the total changes before submission. Require review of any changed total before starting payment.
- Walk through pending payment, failed attempt and retry, hold expiry, late-payment review, cancellation and refund. Show confirmation only after verified capture or COD confirmation as applicable.
- Show the copyable private status link after order creation and verify return access and the expired-link experience. Agree the link lifetime, expiry recovery and post-delivery reporting window together.
- Verify that the admin can confirm new-customer COD orders, resolve late payments and record stock disposition after failed delivery.
