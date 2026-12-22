import { notFound } from "next/navigation"
import { CartView } from "@/components/store/cart-view"
import { listCatalogue, loadStore, type Locale } from "@/server/catalogue"
import { getPool } from "@/server/db"

export default async function CartPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params
  if (locale !== "en" && locale !== "ta") notFound()
  const [copy, catalogue, zone] = await Promise.all([
    loadStore(locale as Locale),
    listCatalogue(locale as Locale),
    getPool().query<{ charge_paise: number; free_above_paise: number }>(
      "SELECT charge_paise, free_above_paise FROM zones ORDER BY id LIMIT 1",
    ),
  ])
  const zoneRow = zone.rows[0]
  const upsells = catalogue.products.filter((product) => product.variants.some((variant) => variant.sellable > 0))
  return (
    <CartView
      locale={locale}
      copy={copy}
      freeAbovePaise={zoneRow?.free_above_paise ?? 0}
      deliveryChargePaise={zoneRow ? zoneRow.charge_paise : null}
      upsells={upsells}
    />
  )
}
