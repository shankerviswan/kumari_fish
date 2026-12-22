# Handover Package — Coding Agents

When design is approved and the technical PoC has succeeded, give the coding agent this package.

## Required Artefacts

1. **Project Plan (Version 2)** — `docs/PROJECT_PLAN_V2.md`
2. **Release 1 Spec (One-page)** — `docs/RELEASE_1_SPEC.md`
3. **State Transitions** — `docs/STATE_TRANSITIONS.md`
4. **Architecture Notes** — `docs/ARCHITECTURE.md`
5. Approved design screenshots + prototype link
6. Product data + photos (when ready)
7. Technical PoC results against the checks in `docs/POC_PLAN.md` — current run is [poc/RESULTS.md](../poc/RESULTS.md). Twelve checks passed. The Razorpay check is still blocked on test credentials. Development can continue while public ordering stays disabled.
8. List of any still-open business decisions

## Instructions for the Coding Agent

```
Follow the Release 1 scope and the one-page spec strictly.
Read the spec together with the project plan; the plan governs anything the spec does not cover. If something is in neither, do not implement it — raise it instead.
Prefer simple, readable code over clever abstractions.
All money and stock logic must live on the server.
Use database transactions for order creation, stock reservation and payment state changes.
Make webhook and stock operations idempotent.
Store money as integer paise.
Never trust prices, discounts or stock values sent by the browser.
```

## Recommended Development Order

1. Language setup in the foundation: one shared screen set with translation tables and English fallback. Launch in English only. Preserve existing Tamil data and defer the public Tamil route and language switch.
2. Data model + inventory movements + basic product/combo CRUD
3. Server-side pricing + delivery charge calculation
4. Guest checkout + stock reservation
5. Razorpay integration (signature + webhooks) including edge cases
6. Prepaid guest checkout with full delivery address, server quote, retry-safe placement, and verified capture. Keep COD disabled.
7. Order status page (secure token)
8. Essential admin screens with a To pack queue, delivery actions, and payment review. Reconcile dashboard refunds. Defer email and automated WhatsApp alerts.
9. Acceptance tests from the plan

## Definition of Done for Release 1

All acceptance tests in the Project Plan and the interaction checks in the design index must pass. Record the owner decisions on guest status-link lifetime and recovery, reporting window, and the CA-approved billing and tax examples in the handover.
