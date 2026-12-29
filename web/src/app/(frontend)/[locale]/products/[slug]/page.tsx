import { notFound } from "next/navigation"
import { ProductView } from "@/components/store/product-view"
import { getProduct, listCatalogue, loadStore, type Locale } from "@/server/catalogue"
import { getPool } from "@/server/db"

export default async function ProductPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>
}) {
  const { locale, slug } = await params
  if (locale !== "en" && locale !== "ta") notFound()
  const [{ products }, copy, product, zone] = await Promise.all([
    listCatalogue(locale as Locale),
    loadStore(locale as Locale),
    getProduct(slug, locale as Locale),
    getPool().query<{ charge_paise: number; free_above_paise: number }>(
      "SELECT charge_paise, free_above_paise FROM zones ORDER BY id LIMIT 1",
    ),
  ])
  if (!product) notFound()
  const zoneRow = zone.rows[0]
  const related = products
    .filter((item) => item.id !== product.id && item.variants.some((variant) => variant.sellable > 0))
    .slice(0, 4)
  return (
    <ProductView
      locale={locale}
      copy={copy}
      product={product}
      related={related}
      localChargePaise={zoneRow?.charge_paise ?? null}
      localFreeAbovePaise={zoneRow?.free_above_paise ?? null}
    />
  )
}
