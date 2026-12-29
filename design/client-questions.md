# Questions for the client

These claims are in the storefront now, so customers can read them. Nobody has confirmed them yet. If the client says no to any of them, remove or correct the text.

File paths start from `web/src/` unless they say otherwise. "Policies page" is `app/(frontend)/[locale]/policies/page.tsx`.

## The shop

- [ ] **"Est. 1998"**
  - Where: header tagline, `components/store/store-shell.tsx`
  - Ask: Did the shop start in 1998? If not, which year, or should we leave the year out?
- [ ] **Delivery area names: Nagercoil, Marthandam, Thuckalay, Colachel, Suchindram**
  - Where: moving strip under the header, `components/store/store-shell.tsx`. These sample names show only while no local delivery areas are saved.
  - Ask: Which places do you deliver to yourselves? Saving the real areas replaces this list.
- [ ] **Photos of the shop, the catch, drying racks and vacuum sealing**
  - Where: Home, `components/store/home-view.tsx`. Files are `hero-shop.jpg` and the three `process-*.jpg` in `web/public/catalogue/`.
  - Ask: Do these photos show your own shop and your own process? If not, can you send real ones?

## How the products are made

- [ ] **"sun-dried on elevated raised mesh racks rather than beach sand"**
  - Where: "How is your karuvadu dried?", Policies page
  - Ask: Is all your karuvadu dried on raised mesh racks, and never on sand?
- [ ] **"clean, hygienic, and sand-free"**
  - Where: same answer, Policies page
  - Ask: Can you promise there is no sand in any pack?
- [ ] **"Sun-Dried Karuvadu & Small-Batch Fish Oorugai"**
  - Where: Home heading, `components/store/home-view.tsx`. "Small-batch" is also on the Policies page.
  - Ask: Is every karuvadu sun-dried, with no machine drying? Is the oorugai made in small batches?
- [ ] **"gingelly-oil oorugai"**
  - Where: "What is the shelf life?", Policies page
  - Ask: Is all your oorugai made with gingelly oil only?
- [ ] **"Properly sealed dry fish keeps well for weeks in the refrigerator"**
  - Where: "What is the shelf life?", Policies page
  - Ask: How long does each product keep, sealed and after opening?
- [ ] **"Cleaned and prepared"**
  - Where: "How we pack" on Home, `server/storeText.ts`
  - Ask: Is every fish cleaned before drying? What does cleaning include?

## Packing

- [ ] **"double-vacuum sealed"**
  - Where: "Delivery & Freshness Guarantee", `components/store/product-view.tsx`, and twice on the Policies page
  - Ask: Is every karuvadu pack vacuum sealed twice? The product page says "every pack", which includes oorugai jars. Is that right?
- [ ] **"Vacuum-sealed for zero odour"**
  - Where: top of the product list, `components/store/products-list-view.tsx`
  - Ask: Can you promise no smell at all, or should we say less smell?
- [ ] **"leak-proof" and "cushioned and leak-sealed" oorugai jars**
  - Where: Freshness & Refunds, Policies page
  - Ask: How are the jars sealed and padded? Have they been sent by courier without leaking?
- [ ] **"Packed fresh to order" and "Packed fresh at our Kanyakumari shop"**
  - Where: Policies page and `components/store/products-list-view.tsx`
  - Ask: Do you pack after each order comes in, and is it done at the Kanyakumari shop?

## Delivery, refunds and help

- [ ] **"Orders before 2 PM dispatch same day · 3–5 working days"**
  - Where: PIN check and Policies page. This is the starting value of the courier delivery time in Shop Details (`/ops/settings`), so it can be changed there. The same words are the fallback in `server/catalogue.ts`.
  - Ask: Can you send every order placed before 2 PM on the same day, including Sundays and holidays? Is 3–5 working days right for all of India?
- [ ] **Report damage "with a photo within 24 hours of delivery"**
  - Where: Freshness & Refunds, Policies page
  - Ask: Is 24 hours the time limit you want?
- [ ] **"a prompt replacement" or "a full refund for the affected item"**
  - Where: Freshness & Refunds, Policies page
  - Ask: Do you agree to offer both? Who decides which one the customer gets?
- [ ] **"custom cleaning requests, or bulk family packs"**
  - Where: Contact & Shop, Policies page
  - Ask: Do you offer both of these?
- [ ] **"Our staff may contact you by phone or WhatsApp"**
  - Where: Privacy Policy, Policies page. The site does not send order updates by itself, and no longer says it does.
  - Ask: Is this how you will contact customers about their orders? Which number will you use?
- [ ] **"Back soon" on sold-out products**
  - Where: `components/store/home-view.tsx`, `products-list-view.tsx` and `product-view.tsx`
  - Ask: Do all sold-out products come back? If not, we should show only "Sold out".
- [ ] **"We never sell, rent, or share customer contact details with third-party marketers"**
  - Where: Privacy Policy, Policies page
  - Ask: Is this true for the shop, including WhatsApp lists and paper records?

## Order handling

- [ ] **Alerts for new orders**
  - Where: `/ops/orders`. The site does not notify staff, and COD orders wait, holding stock, until staff confirm or cancel them.
  - Ask: Do you want COD at launch? Who will check new orders, and how should they be told: Telegram, email, or sound in `/ops`? Should COD customers get a "Confirm on WhatsApp" button?
