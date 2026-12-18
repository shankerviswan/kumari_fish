import { notFound } from "next/navigation"
import {
  ProductsListView,
  type BudgetBandId,
  type ProductCategoryId,
} from "@/components/store/products-list-view"
import { listCatalogue, loadStore, type Locale } from "@/server/catalogue"

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value
}

function parseCategory(value: string | undefined): ProductCategoryId {
  if (value === "karuvadu" || value === "oorugai") return value
  return "all"
}

function parseBudget(value: string | undefined): BudgetBandId | null {
  if (value === "under250" || value === "250") return "under250"
  if (value === "under500" || value === "500") return "under500"
  if (value === "under750" || value === "750") return "under750"
  return null
}

export default async function ProductsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ category?: string | string[]; q?: string | string[]; budget?: string | string[] }>
}) {
  const [{ locale }, resolvedSearch] = await Promise.all([params, searchParams])
  if (locale !== "en" && locale !== "ta") notFound()

  const [copy, catalogue] = await Promise.all([
    loadStore(locale as Locale),
    listCatalogue(locale as Locale),
  ])

  return (
    <ProductsListView
      locale={locale}
      copy={copy}
      products={catalogue.products}
      initialCategory={parseCategory(firstParam(resolvedSearch.category))}
      initialQuery={firstParam(resolvedSearch.q) ?? ""}
      initialBudget={parseBudget(firstParam(resolvedSearch.budget))}
    />
  )
}
