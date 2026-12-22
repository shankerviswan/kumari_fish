# Kumari Fish Market: Project Plan
**Version 2 baseline** · 27 Nov 2026 (design system and open decisions not yet approved) · @KumariKampany

## Summary

Kumari Fish Market will first launch as a local online store for Karuvadu (dried fish) and Fish Oorugai (fish pickle), delivering in selected Kanyakumari areas. UI/UX design comes first. No production code starts until the design is approved and a short technical proof-of-concept is completed.

| Topic | Position |
| --- | --- |
| Licence and GST | In place (owner confirmed) — still needs professional verification of coverage |
| Design direction | Traditional Tamil coastal identity with modern premium ecommerce |
| Language | English-only launch. Tamil is deferred. |
| Delivery | Local own delivery first (named zones); courier later |
| Selling features (Release 1) | Products + variants, fixed combos, simple coupons |
| Control | Business values editable in admin, never hardcoded |
| Technology | Primary: Next.js + Payload CMS + PostgreSQL + Razorpay. Shopify remains a documented fallback |

**How to read this plan:** The table above records agreed direction. Detailed rules below are the approved Version 2 baseline. All prices, discounts and distances marked *example* are placeholders.

**For reviewers / coding agents:** Challenge only where necessary. Do not expand scope.

---

## Business scope

### Release 1 — Local store (lean)

| Area | Included | Explicitly postponed |
| --- | --- | --- |
| Shopping | Home, shop, product, fixed combos, cart, guest checkout, confirmation, order status | Build-your-own box, customer accounts, order history, saved addresses, search, reviews |
| Offers | Fixed combos, one simple coupon type | Advanced promotions, buy-more-save-more, referral |
| Delivery | Named zones, served localities + PIN codes, slots, own delivery, optional pickup | Courier, kilometre-based pricing, India-wide |
| Payments | Prepaid Razorpay. Owner handles refunds in the Razorpay dashboard and reconciles status in the app | COD, in-app refunds, wallet |
| WhatsApp | Click-to-chat for questions and order help | Manual order entry, automated messages, chatbot |
| Admin | Catalogue, combos, delivery settings, coupons, orders, stock adjustments, basic content | Advanced reports, multi-branch, complex roles |

**Goals of Release 1:** Learn what customers buy, test packaging and delivery effort, confirm profit per order, and keep the system simple and maintainable.

**Local messaging:** “Home delivery in selected Kanyakumari areas”. Never claim India-wide delivery.

Do not expand the locality/PIN table to simulate Tamil Nadu–wide or India-wide coverage. Pan-India needs a separate courier path (partner, weight/PIN rates, packaging, longer SLA, checkout without local slots). Until that release, outside-zone customers can be pointed to WhatsApp for a manual quote without enabling courier checkout.

### Later releases (additive only)
- Release 2: Build-your-own box, customer accounts, better promotions, batch/expiry tracking if needed, richer reports
- Release 3: Courier expansion, multi-location if required

---

## Products, combos and offers

Each product defines its own sizes. Every size has its own price and stock.

**Catalogue:** Two categories — Karuvadu and Fish Oorugai. Products have English names/descriptions at launch, photos, ingredients, allergen note, storage instructions, shelf life and availability. Common sizes (250g, 500g, 1kg) are examples, not fixed.

### Ready-made combos (Release 1)
Start with 2–3 fixed combos. Owner sets contents, price and active dates. Selling a combo reduces stock of each component atomically. A combo is unavailable when any component lacks stock.

### Offers and price calculation order (server only)
1. Current product and combo prices (from database)
2. Fixed combo price (if applicable)
3. One simple coupon (applied only to eligible non-combo items, subject to min order, usage limit and expiry)
4. Delivery charge from the zone (or free if discounted item total reaches the free threshold)
5. Final payable total (GST included in displayed prices — exact rates confirmed by CA, never hardcoded)

Show only genuine previous prices. Snapshot every price, discount, delivery charge and tax when the order is created and before initiating gateway payment. Retries use the frozen total.

---

## Local delivery, orders and payments

Delivery uses **owner-managed named zones**. Each approved locality + PIN code is assigned to a zone.

| Zone (example) | Delivery charge (example) | Free above (example) |
| --- | --- | --- |
| Zone A (core areas) | ₹30 | ₹500 |
| Zone B | ₹50 | ₹750 |
| Zone C | ₹70 | ₹1,000 |

- Coverage check: match approved locality **and** PIN code together.
- Outside coverage: show “We don't deliver here yet” and (with consent) record the area/PIN for future expansion.
- Slots: fixed days or evening runs with an order cut-off and capacity counted in orders.
- Pickup: free collection, only if a collection point exists.
- Checkout: guest only (name, mobile, address, landmark, area, slot).

### Order / Payment / Inventory lifecycle

All states and transitions (inventory, order, payment, COD) live in [STATE_TRANSITIONS.md](STATE_TRANSITIONS.md), the single source. All changes are recorded as InventoryMovement records. Use database transactions so two customers cannot both take the last unit.

**Critical edge cases that must be handled and tested**
- Reservation expires before payment webhook arrives → payment goes to manual review
- Delayed or repeated webhooks
- Duplicate payment attempts
- Prepaid order cancelled or delivery fails; record the stock disposition and review the refund
- Owner force-release of a reservation
- Price or stock change after an order snapshot is taken (snapshot wins)

**Order status page:** Guests open it through a private, hard-to-guess, expiring token.

**WhatsApp support:** Customers can contact the shop with questions or ask for help with an order. All launch orders go through website checkout.

---

## Admin configuration and business rules

The owner changes business values in admin without a developer or redeployment. Code only controls *how* the values are applied.

| Area | Editable in admin |
| --- | --- |
| Products | English text at launch, photos, sizes, prices, stock, availability |
| Combos | Items, quantities, price, start/end dates, on/off |
| Coupons | Code, discount type/amount, minimum order, usage limit, expiry |
| Delivery | Named zones, localities, PIN codes, charges, free limits, slots, closed days |
| Payments | Online payment switch and stock hold time. COD stays disabled at launch. |
| Store content | Banners, announcements, WhatsApp number, hours, policy pages |

**Stays in code or secure settings:** Price calculation logic, stock handling, payment verification, access permissions, API keys.

**Safeguards**
- Reject negative prices, invalid dates and discounts above an owner-set cap
- Snapshot item names, prices, discounts, delivery charge and tax on every order
- Record who changed prices, stock, offers and order status, and when
- Preview banners and combos before publishing

**Roles (Release 1):** Owner (full access) + simple Staff role (orders and stock). Delivery role can be added later if needed.

---

## UI/UX design phase

Design mobile-first. Get owner approval. Only then proceed to technical PoC and production code.

### Design system (proposed)
| Element | Value |
| --- | --- |
| Ocean blue (navigation, footer) | `#123A48` |
| Warm cream (background) | `#F5F0E6` |
| Deep coral (buttons, links) | `#A9532F` |
| Light coral (decoration only) | `#C66C46` |
| Body text | `#253238` |
| Fonts | Inter (English), Noto Sans Tamil (Tamil) |
| Style | Real product photos, subtle coastal patterns, rounded clear buttons, little clutter |

### Screens in design order (Release 1 only)
1. Home (2–3 variations of the chosen direction)
2. Design system
3. Shop and product detail
4. Combo detail
5. Cart and checkout (area check, slot, coupon, free-delivery progress, payment choice)
6. Confirmation and order status
7. About, contact, FAQ, policies
8. Essential admin views (today’s orders, delivery run list, low stock)

Every relevant screen needs loading, empty, error, out-of-stock and out-of-area states. Check English on small screens for launch. Hide reviews until genuine ones exist.

**Approval checklist:** A first-time customer can order on a phone without help; the English flow works end to end; totals and savings are clear; owner has signed off every screen.

---

## Technical plan and data model

**Primary stack**
- Website: Next.js, TypeScript, Tailwind CSS, shadcn/ui
- Admin & backend: Payload CMS
- Database: PostgreSQL (transactions required for orders and stock)
- Payments: Razorpay (custom adapter with signature + webhook verification)
- Images: Cloud storage, compressed and responsive
- Hosting: Paid Node.js host (Vercel free plan is not suitable for commercial use)

**Fallback:** Shopify (documented alternative if the custom PoC proves too heavy).

### Core data model
| Record | Key contents |
| --- | --- |
| Product, Variant | Translatable text, size, price, stock |
| Combo | Items, quantities, price, dates |
| Coupon | Conditions, usage, expiry |
| Delivery zone, Service area, Slot | Charge, free limit, PIN/locality, capacity |
| Order, Order line | Customer details, price snapshot, status, source (web at launch) |
| Payment | Gateway references, status, processed webhook events |
| InventoryMovement | Hold, commit, sale, release, adjustment, who and why |
| Settings, Content, Area request, Audit log | Configuration, pages, demand signals, change history |

### Implementation rules
- Never trust prices, discounts, stock or delivery charges sent by the browser
- Never mark an order paid from the browser redirect alone
- Make order creation, payment webhooks and stock updates safe to repeat (idempotent)
- Prevent two customers buying the last item
- Store money as whole paise
- Keep secrets out of Git; restrict admin by role; rate-limit checkout and coupon attempts

### Technical Proof of Concept (mandatory, after design approval)
Use [the PoC plan](POC_PLAN.md) for the full pass criteria. The core flow covers:

1. Create a product with 250g and 500g variants and stock
2. Create a fixed combo that deducts component stock atomically
3. Accept a Razorpay payment with server-side signature + webhook verification (including delayed and duplicate cases)
4. Calculate delivery charge from an owner-managed named zone + locality/PIN list

The PoC may run alongside design. Hold a one-week checkpoint with pass criteria, including hold expiry and two customers buying the last item. The PoC is disposable. Only after it succeeds cleanly does production development begin.

---

## Compliance and operations

Licence and GST registration are in place, but coverage still needs confirmation.

- [ ] Food licence category covers these products and online selling
- [ ] CA confirms HSN codes and GST rates for dried fish, fish pickle, mixed combos and delivery charges
- [ ] Pack labels checked (licence number, non-veg mark, allergen, ingredients, net weight, MRP, batch, best-before, maker details)
- [ ] Shelf life and leak-proof packing tested
- [ ] Delivery, refund/cancellation, privacy and terms pages written
- [ ] GST invoice format and numbering agreed
- [ ] Only necessary customer data is collected

**Daily routine:** Check the To pack queue for paid orders → pack → dispatch → record delivery or failed delivery. Reconcile refunds from the Razorpay dashboard.

**Damaged or wrong items:** Define reporting window, photo proof and replacement/refund rule before launch.

---

## Phases, acceptance tests and open decisions

Build one phase at a time. Design → PoC → production development with tests and commits.

### Acceptance tests (Release 1)
- [ ] Phone user completes an order in English
- [ ] Out-of-area addresses cannot check out
- [ ] Delivery charge and free-delivery limit are correct at boundary amounts
- [ ] Combo orders reduce each component’s stock correctly and atomically
- [ ] Simple coupon rules work; expired or invalid coupons are rejected
- [ ] Altered browser prices are ignored
- [ ] Failed, repeated and late payments never create duplicate orders or incorrect stock changes
- [ ] Two concurrent buyers cannot both get the last unit
- [ ] Reservation expires correctly and stock becomes available again
- [ ] Real Razorpay Test Mode checkout and capture webhook pass; COD is unavailable in public checkout
- [ ] Changing a price leaves past orders unchanged
- [ ] Each role sees only what it should
- [ ] Database backup can be restored

### Open decisions (must be settled before or during design)
- [ ] Exact dispatch area and list of served localities + PIN codes
- [ ] Who delivers, which days, capacity per slot
- [ ] Final product list, sizes, selling prices and costs
- [ ] Final combos, coupon rules and delivery charges
- [ ] Pickup point: yes or no
- [ ] Refund policy
- [ ] Product photos and English copy ownership
- [ ] Domain, hosting and running budget
- [ ] Target launch date (Pongal mid-January 2027 is a stretch target only)

---

**Next milestone:** Implement the Harbour Morning prepaid checkout and owner fulfilment flow. Test Mode verification gates public ordering.
