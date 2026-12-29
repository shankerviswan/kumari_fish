import "./testEnv"
import assert from "node:assert/strict"
import { after, test } from "node:test"
import { deliveryCovers, listCatalogue, loadStore, localitiesForPin } from "../../src/server/catalogue"
import { closePool, getPool } from "../../src/server/db"
import { storeText, textKeys } from "../../src/server/storeText"
import { resetAndSeed } from "./seed"

after(async () => {
  await closePool()
})

test("tamil catalogue falls back to English and does not change stock", async () => {
  const ids = await resetAndSeed()
  const before = await getPool().query("SELECT on_hand, reserved, committed FROM variants WHERE id = $1", [ids.nethili250])
  const english = await listCatalogue("en")
  const tamil = await listCatalogue("ta")
  const enName = english.products.find((product) => product.id === ids.vanjaram)?.name
  const taName = tamil.products.find((product) => product.id === ids.vanjaram)?.name
  assert.equal(enName, "Vanjaram Oorugai")
  assert.equal(taName, "Vanjaram Oorugai")
  assert.equal(tamil.products.find((product) => product.id === ids.vanjaram)?.fellBack, true)
  const nethili = tamil.products.find((product) => product.id === ids.nethili)
  assert.equal(nethili?.name, "நெத்திலி கருவாடு")
  assert.equal(nethili?.variants.find((variant) => variant.id === ids.nethili250)?.sellable, 20)
  const afterStock = await getPool().query("SELECT on_hand, reserved, committed FROM variants WHERE id = $1", [ids.nethili250])
  assert.deepEqual(afterStock.rows[0], before.rows[0])
})

test("a combo is unavailable when a component is sold out", async () => {
  const ids = await resetAndSeed()
  await getPool().query("UPDATE variants SET on_hand = 0, reserved = 0, committed = 0 WHERE id = $1", [ids.vanjaram250])
  const catalogue = await listCatalogue("en")
  const combo = catalogue.combos.find((item) => item.id === ids.coastalBox)
  assert.equal(combo?.available, false)
  assert.ok((combo?.componentValuePaise ?? 0) > combo!.pricePaise)
})

test("delivery check uses the saved locality and PIN", async () => {
  await resetAndSeed()
  const served = await localitiesForPin("629001")
  assert.equal(served[0]?.locality, "Nagercoil")
  assert.equal(await deliveryCovers("Nagercoil", "629001"), true)
  assert.equal(await deliveryCovers("Kanyakumari", "629001"), false)
  assert.deepEqual(await localitiesForPin("000000"), [])
})

test("an active combo with no components is unavailable", async () => {
  await resetAndSeed()
  const inserted = await getPool().query<{ id: number }>(
    `INSERT INTO combos (slug, price_paise, tax_rate_bps, active)
     VALUES ('bare-box', 10000, 500, true)
     RETURNING id`,
  )
  const comboId = inserted.rows[0].id
  await getPool().query(
    `INSERT INTO combo_translations (combo_id, locale, name) VALUES ($1, 'en', 'Bare box')`,
    [comboId],
  )
  const catalogue = await listCatalogue("en")
  assert.equal(catalogue.combos.find((combo) => combo.id === comboId)?.available, false)
})

test("store text uses the built-in English until a ui_strings row overrides it", async () => {
  await resetAndSeed()
  await getPool().query("DELETE FROM ui_strings")
  const empty = await loadStore("en")
  assert.deepEqual(Object.keys(empty.text).sort(), [...textKeys].sort())
  for (const [key, value] of Object.entries(empty.text)) {
    assert.ok(value.trim(), `${key} has no text`)
    assert.notEqual(value, key)
  }

  await getPool().query(
    `INSERT INTO ui_strings (string_key, locale, value) VALUES ('footer.refund', 'en', 'Returns and refunds')`,
  )
  const overridden = await loadStore("en")
  assert.equal(overridden.text["footer.refund"], "Returns and refunds")
  assert.equal(overridden.text["home.productsTitle"], storeText["home.productsTitle"])
  const tamil = await loadStore("ta")
  assert.equal(tamil.text["footer.refund"], "Returns and refunds")
})
