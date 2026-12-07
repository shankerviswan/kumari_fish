import "./testEnv"
import assert from "node:assert/strict"
import { after, test } from "node:test"
import { listCatalogue, localitiesForPin } from "../../src/server/catalogue"
import { closePool, getPool } from "../../src/server/db"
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
  assert.deepEqual(await localitiesForPin("000000"), [])
})
