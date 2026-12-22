import { notFound } from "next/navigation"
import { HomeView } from "@/components/store/home-view"
import { listCatalogue, loadStore, type Locale } from "@/server/catalogue"
import { getPool } from "@/server/db"

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params
  if (locale !== "en" && locale !== "ta") notFound()
  const [copy, catalogue, zone] = await Promise.all([
    loadStore(locale as Locale),
    listCatalogue(locale as Locale),
    getPool().query<{ free_above_paise: number }>("SELECT free_above_paise FROM zones ORDER BY id LIMIT 1"),
  ])
  return (
    <HomeView
      locale={locale}
      copy={copy}
      products={catalogue.products}
      combos={catalogue.combos}
      freeAbovePaise={zone.rows[0]?.free_above_paise ?? 0}
    />
  )
}
