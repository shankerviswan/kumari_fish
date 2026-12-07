import { notFound } from "next/navigation"
import { ProductView } from "@/components/store/product-view"
import { getProduct, loadStore, type Locale } from "@/server/catalogue"

export default async function ProductPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>
}) {
  const { locale, slug } = await params
  if (locale !== "en" && locale !== "ta") notFound()
  const [copy, product] = await Promise.all([
    loadStore(locale as Locale),
    getProduct(slug, locale as Locale),
  ])
  if (!product) notFound()
  return <ProductView locale={locale} copy={copy} product={product} />
}
