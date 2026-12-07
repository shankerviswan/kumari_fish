import assert from "node:assert/strict";
import { pool, withTx } from "../src/db.ts";
import { checkout } from "../src/checkout.ts";
import { applyInventory } from "../src/inventory.ts";
import type { SampleIds } from "../src/seed.ts";
import { guest, variantOf } from "./helpers.ts";

export async function runCheck03(ids: SampleIds): Promise<string> {
  await pool.query(`UPDATE slots SET capacity = 500 WHERE id = $1`, [ids.slot]);
  let standaloneWins = 0;
  for (let attempt = 0; attempt < 100; attempt += 1) {
    await pool.query(
      `UPDATE variants SET on_hand = 1, reserved = 0, committed = 0 WHERE id = $1`,
      [ids.nethili250],
    );
    const results = await Promise.allSettled([
      checkout(guest(ids, { phone: String(8000000100 + attempt), customerName: "A" })),
      checkout(guest(ids, { phone: String(8100000100 + attempt), customerName: "B" })),
    ]);
    const wins = results.filter((result) => result.status === "fulfilled");
    const losses = results.filter((result) => result.status === "rejected");
    assert.equal(wins.length, 1, `standalone attempt ${attempt} wins`);
    assert.equal(losses.length, 1);
    const loss = losses[0];
    assert.equal(loss.status, "rejected");
    assert.match(String(loss.reason), /Not enough stock/);
    const stock = await variantOf(ids.nethili250);
    assert.equal(stock.on_hand, 1);
    assert.equal(stock.reserved, 1);
    assert.equal(stock.committed, 0);
    standaloneWins += 1;
  }

  let comboWins = 0;
  let singleWins = 0;
  for (let attempt = 0; attempt < 100; attempt += 1) {
    await pool.query(
      `UPDATE variants SET on_hand = 1, reserved = 0, committed = 0 WHERE id = $1`,
      [ids.nethili250],
    );
    await pool.query(
      `UPDATE variants SET on_hand = 5, reserved = 0, committed = 0 WHERE id = $1`,
      [ids.vanjaram250],
    );
    const results = await Promise.allSettled([
      checkout(guest(ids, {
        phone: String(8200000100 + attempt),
        lines: [{ kind: "combo", comboId: ids.coastalBox, quantity: 1 }],
      })),
      checkout(guest(ids, { phone: String(8300000100 + attempt) })),
    ]);
    const wins = results.filter((result) => result.status === "fulfilled");
    assert.equal(wins.length, 1, `combo attempt ${attempt}`);
    const stock = await variantOf(ids.nethili250);
    const other = await variantOf(ids.vanjaram250);
    assert.equal(stock.on_hand - stock.reserved - stock.committed, 0);
    assert.equal(stock.reserved + stock.committed, 1);
    assert.ok(other.reserved + other.committed <= 1);
    assert.equal(wins[0].status, "fulfilled");
    const kind = await pool.query<{ line_kind: string }>(
      `SELECT line_kind FROM order_lines WHERE order_id = $1`,
      [wins[0].value.orderId],
    );
    if (kind.rows[0].line_kind === "combo") comboWins += 1;
    else singleWins += 1;
  }

  await assert.rejects(withTx(async (client) => {
    await applyInventory(client, {
      variantId: ids.nethili250,
      type: "reserve",
      quantity: 10_000,
      reason: "constraint probe",
      actor: "test",
    });
  }));

  return `100/100 standalone races had one winner; 100/100 combo-vs-single races had one winner (combo ${comboWins}, single ${singleWins}); a reserve past sellable stock rolled back`;
}
