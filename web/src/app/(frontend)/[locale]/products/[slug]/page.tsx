import { notFound } from "next/navigation"
import { ProductView } from "@/components/store/product-view"
import { getProduct, listCatalogue, loadStore, type Locale } from "@/server/catalogue"

export default async function ProductPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>
}) {
  const { locale, slug } = await params
  if (locale !== "en" && locale !== "ta") notFound()
  const [{ products }, copy, product] = await Promise.all([
    listCatalogue(locale as Locale),
    loadStore(locale as Locale),
    getProduct(slug, locale as Locale),
  ])
  if (!product) notFound()
  const related = products
    .filter((item) => item.id !== product.id && item.variants.some((variant) => variant.sellable > 0))
    .slice(0, 4)
  return <ProductView locale={locale} copy={copy} product={product} related={related} />
}
