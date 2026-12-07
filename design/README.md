# Kumari Fish Market: home page and product page design (final)

Design B (shop first) with A (brand first), chosen by the owner. Mobile English, mobile Tamil and desktop, for the home page and the product page.

## Folders
- screens/ : pictures of the six final screens. Fonts are approximate in these pictures.
- source/ : the six design files (.dc.html). They open only in the Claude design canvas, not in a normal browser.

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

## Still to confirm
- Tamil wording (draft, owner to verify), especially the short buttons.
- Whether "Cleaned" is a label or a size variant.
- Not designed yet: cart, checkout, order status, blog and video pages.

## Added: Cart, Checkout, Order status (mobile English)

Sources in `source/` (CartMobile, CheckoutMobile, OrderStatusMobile). Screenshots 07 to 09 in `screens/`. Home and Product mobile now link to the cart. Tamil and desktop versions are still to do. Buttons were not click-tested in the preview, so test them in the prototype.

Update 7 Dec 2026: language dropdown (mobile screens), optional usual price on the product page, rating and Report a problem on Order status (Delivered state). Owner reviewed and approved the mobile English flow.

Added AdminDesktop.dc.html (first draft of the owner admin: orders, products and stock, delivery zones and slots, combos and coupon, ratings, settings).
