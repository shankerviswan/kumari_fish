# Technical PoC results

Disposable proof under `poc/`. This is not the production app. PostgreSQL 16 ran as a local cluster on a socket; no Razorpay test keys were available.

## Rerun

The tests connect to the socket hardcoded in `poc/src/db.ts`: user `poc`, database `kumari_poc`, port `5433`, directory `/opt/projects/kumari_fish/poc/.pgsock`. From a machine with PostgreSQL 16:

```bash
PG=/usr/lib/postgresql/16/bin
BASE=/opt/projects/kumari_fish/poc
mkdir -p "$BASE/.pgsock"
"$PG/initdb" -D "$BASE/.pgdata" --username=poc --auth=trust --locale=C --encoding=UTF8 --no-instructions
"$PG/pg_ctl" -D "$BASE/.pgdata" -l "$BASE/.pg.log" -o "-p 5433 -k $BASE/.pgsock -c listen_addresses= -c shared_buffers=16MB" start
"$PG/createdb" -h "$BASE/.pgsock" -p 5433 -U poc kumari_poc
cd "$BASE" && npm install && npm test
```

Skip `initdb` and `createdb` when that cluster and database already exist. `npm test` drops and recreates the schema. Set `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` before expecting check 5 to call Razorpay.

| # | Check | Result | Evidence |
|---|---|---|---|
| 1 | Variant stock | Passed | 500g stock moved only through `InventoryMovement`. Counter totals matched movement deltas. Failed delivery and redelivery left stock committed. Resaleable cancel restored sellable stock. Damaged cancel and a sellable damage adjustment reduced on-hand. A thrown reservation rolled back the counter and the movement together. |
| 2 | Fixed combo | Passed | Coastal box reserved Nethili 250g and Vanjaram 250g together. With Vanjaram unsellable, the combo was unavailable and Nethili stock did not change. A partial reserve of both components rolled back. |
| 3 | Last-unit race | Passed | 100/100 standalone races and 100/100 combo-versus-single races had exactly one winner. A reserve beyond sellable stock was rejected by the database constraint. Script: `poc/tests/check03-last-unit.ts`. |
| 4 | Hold and expiry | Passed | The online hold expired, the order was cancelled, and stock was released. A COD order in AwaitingConfirmation kept its reservation through the same job, including when its own hold time was already past. Force-release cleared that hold. A phone with a delivered order was confirmed as COD immediately. Script: `poc/tests/check04-hold-expiry.ts`. |
| 5 | Razorpay payment | Blocked | `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` are not set. No Razorpay test-mode order was created. Local HMAC checkout signatures verify, and the browser return does not confirm an order, but that does not close this check. |
| 6 | Webhook problems | Passed | Payloads were signed with Razorpay's HMAC-SHA256 using a local webhook secret. Live Razorpay delivery was not run. Duplicate parallel events, a repeated event, and a second event for the same payment moved stock once. A failure after capture did not downgrade a paid order. A failure before a later capture still confirmed. A second payment id was stored for refund review and did not move stock. A bad signature wrote nothing. Script: `poc/tests/check06-webhooks.ts`. |
| 7 | Late payment | Passed | Capture after expiry was Paid and NeedsReview. Reconfirm failed after another order took the last coupon use, then the refund was recorded and a second refund was refused. Reconfirm succeeded at the frozen total when stock, slot, and coupon were free. A full slot blocked reconfirm. Live Razorpay refund API was not called. Script: `poc/tests/check07-late-payment.ts`. |
| 8 | Failed payment retry | Passed | A failed attempt left the hold and the frozen total in place. Retry after a catalogue price change still returned the frozen total. Capture after the deadline, without running the expiry job, was Paid and NeedsReview, released the unit, and did not confirm the order. |
| 9 | Delivery charge | Passed | Nagercoil 629001 and Kottar 629002 used Zone A. Marthandam 629165 used Zone B. Nagercoil with Zone B's PIN, and Chennai 600001, were refused. Changing Zone A's charge in data changed the next order only. Item total ₹500.00 was free; ₹499.99 was charged. |
| 10 | Slot and coupon limits | Passed | 50 concurrent orders stopped at slot capacity 5 and at coupon limit 3. Cancelling an order freed a slot seat and a coupon use. Script: `poc/tests/check10-slot-coupon.ts`. |
| 11 | Price snapshot | Passed | A ₹100.00 discount on a ₹600.00 item met the ₹500.00 free-delivery line: delivery ₹0, inclusive tax ₹23.81, total ₹500.00. One paise more discount charged ₹30 delivery and totalled ₹529.99. A mixed combo plus 10% on the eligible line totalled ₹1,080.00 with tax ₹62.15 (combo ₹42.86, eligible line ₹19.29). Changing the catalogue price left the frozen total, and retry used that total. Fixture tax is inclusive GST, rounded half up. It is not a CA-approved invoice rule. |
| 12 | Order link | Passed | The guest token was 43 characters, opened the order with no login, and was not the order id. A guess failed. The link was rejected after its expiry. |
| 13 | Languages | Passed | Checkout title and Nethili Karuvadu switched between English and Tamil from stored text. Vanjaram Oorugai has no Tamil row and fell back to English. |

## Surprises, costs, and decisions for the real build

- The last-unit races did not split evenly. The combo won 83 of 100 contests against a single unit, and the single unit won 17. Each contest still had one winner. The lock is correct; the split is scheduling.
- Webhook effects are once per gateway payment and event type. A failed attempt and a later capture on the same Razorpay order are different payment ids and can both be recorded. A second captured payment is kept for refund review.
- Lock order that held under the concurrent tests is coupon, then slot, then variants. Late reconfirm uses that same order before it locks the order row.
- Sample settings, not owner decisions: online hold 15 minutes, COD confirmation hold 180 minutes, order link 72 hours, Zone A ₹30 free above ₹500, Zone B ₹50 free above ₹750.
- No Razorpay or hosting spend. The database was a local PostgreSQL 16 cluster.
- Check 5 stays open until Razorpay test key id and secret are set and a test-mode order is created and confirmed from a webhook.
- Production tax rounding, status-link lifetime, and expired-link recovery are still owner decisions. Production code was not started.
