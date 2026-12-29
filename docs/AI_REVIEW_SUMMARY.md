# Kumari Fish Market: summary for AI review (7 Dec 2026)

## What this is
Online store for Karuvadu (dried fish) and Fish Oorugai (pickle). Local delivery in selected Kanyakumari areas first, courier later. Guest checkout, Razorpay and COD, WhatsApp orders entered by the owner, English and Tamil. Everything configurable from admin. Design is approved before any app code.

## What we did
1. Reviewed the first plan; added combos, one coupon type, named delivery zones, slots, configurable settings (Plan V2).
2. Wrote Release 1 spec, architecture notes, state transitions, handover and a design prompt (v2.1).
3. Designed three home concepts; owner picked one. Reviewed other shops and applied UI/UX fixes (PIN check, steppers, sticky cart bar, sold-out handling, combo savings, packing steps).
4. Built Home (mobile English, Tamil, desktop) and Product pages (same three).
5. Assessed Grok's review; applied its state and spec fixes to the docs (AwaitingConfirmation for COD, late payments flagged NeedsReview, FailedDelivery rules, expiry job, Received stock movement, concurrent slot and coupon limits, owner email alert, HSN and tax fields, CA-approved billing).
6. Designed Cart, Checkout and Order status (mobile English).
7. Added language dropdown (English, Tamil, Tanglish soon), optional usual price with savings, rating after delivery, and Report a problem. Removed footer spare space (the sticky bar did not overlap).
8. Added Tamil Cart, Checkout and Order status (wording needs native review).
9. Added desktop Cart, Checkout and Order status (two-column layout with a sticky summary), language dropdown and cart links on desktop Home and Product.
10. Added first admin design (desktop, interactive).
11. Owner reviewed the screens and said they look OK (7 Dec 2026).
12. Ran the disposable technical PoC on local PostgreSQL. Twelve checks passed. The Razorpay test-mode check is blocked without test keys. Results are in `poc/RESULTS.md`.

## Design decisions
- No login; order status via private secure link.
- Every COD order needs staff confirmation, including repeat customers. It waits without expiry until staff confirm or cancel it.
- Free delivery threshold, slots, online hold time are settings, not code.
- Placeholders such as [Locality 1] and ₹XXX are intentional until real data arrives.

## Pending
- Desktop Tamil screens (cart, checkout, status) not built.
- Real Tanglish and later Malayalam as translation data.
- Admin design is a first draft (orders with COD confirm, late-payment review and failed delivery; WhatsApp order entry; stock receive and damaged; zones and slots; combos and coupon; ratings and problem reports; settings). Needs owner review. Admin on mobile added (orders, stock, delivery, more).
- Buttons and states of the new three screens not yet click-tested (preview limitation).
- Six older screenshots still show no sticky bar.
- Blog and video section design (later).
- Technical proof-of-concept: 12 of 13 checks passed (`poc/RESULTS.md`). Check 5 stays blocked until Razorpay test keys are set and a test-mode order is created. The PoC has not fully succeeded, so production coding has not started.
- Owner inputs: verify Tamil wording, "Cleaned" as label or size variant, delivery areas and PINs, charges, free-delivery amount, cut-off time, FSSAI number, packing method, product photos, CA billing method.

## Questions for the reviewer
- Is the state model complete (STATE_TRANSITIONS.md)?
- Any gaps in the checkout flow, COD confirmation, or the order status page?
- Any risks in the pricing order or inventory rules?
