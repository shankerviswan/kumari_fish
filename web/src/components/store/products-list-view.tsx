"use client"

import Link from "next/link"
import { useMemo, useState } from "react"
import { formatRupees } from "@/lib/money"
import type { ProductCard as CatalogueProductCard, StoreCopy } from "@/server/catalogue"
import { useCart } from "./cart-context"

export type ProductCategoryId = "all" | "karuvadu" | "oorugai"
export type BudgetBandId = "under250" | "under500" | "under750"
type SortOptionId = "featured" | "price-asc" | "price-desc"

const budgetBands: readonly { id: BudgetBandId; maxPaise: number; label: string }[] = [
  { id: "under250", maxPaise: 25000, label: "Under ₹250" },
  { id: "under500", maxPaise: 50000, label: "Under ₹500" },
  { id: "under750", maxPaise: 75000, label: "Under ₹750" },
]

const sortOptions: readonly { id: SortOptionId; label: string }[] = [
  { id: "featured", label: "Featured" },
  { id: "price-asc", label: "Price: Low to High" },
  { id: "price-desc", label: "Price: High to Low" },
]

const categoryTitles: Record<ProductCategoryId, string> = {
  all: "All Products",
  karuvadu: "Karuvadu",
  oorugai: "Fish Oorugai",
}

function labelOr(value: string | undefined, fallback: string) {
  return value && value !== "nav.decrease" && value !== "nav.increase" ? value : fallback
}

function gramsFromLabel(label: string): number | null {
  const match = label.match(/(\d+)\s*g/i)
  return match ? Number(match[1]) : null
}

function activeVariantFor(product: CatalogueProductCard, chosenId?: number) {
  return (
    product.variants.find((item) => item.id === chosenId)
    ?? product.variants.find((item) => item.sellable > 0)
    ?? product.variants[0]
  )
}

export function ProductsListView({
  locale,
  copy,
  products,
  initialCategory = "all",
  initialQuery = "",
  initialBudget = null,
}: {
  locale: "en" | "ta"
  copy: StoreCopy
  products: CatalogueProductCard[]
  initialCategory?: ProductCategoryId
  initialQuery?: string
  initialBudget?: BudgetBandId | null
}) {
  const [category, setCategory] = useState<ProductCategoryId>(initialCategory)
  const [query, setQuery] = useState(initialQuery)
  const [budget, setBudget] = useState<BudgetBandId | null>(initialBudget)
  const [sortBy, setSortBy] = useState<SortOptionId>("featured")
  const [sizes, setSizes] = useState<Record<number, number>>({})

  const categories = useMemo(
    () => [
      { id: "all" as const, label: "All", count: products.length },
      {
        id: "karuvadu" as const,
        label: "Karuvadu",
        count: products.filter((item) => item.categorySlug === "karuvadu").length,
      },
      {
        id: "oorugai" as const,
        label: "Fish Oorugai",
        count: products.filter((item) => item.categorySlug === "oorugai").length,
      },
    ],
    [products],
  )

  const hasActiveFilters = category !== "all" || query.trim() !== "" || budget !== null

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase()
    const band = budget ? budgetBands.find((item) => item.id === budget) : null

    const filtered = products.filter((product) => {
      if (category !== "all" && product.categorySlug !== category) return false
      if (
        needle
        && !product.name.toLowerCase().includes(needle)
        && !(product.altName?.toLowerCase().includes(needle))
      ) {
        return false
      }
      if (!band) return true
      const chosen = activeVariantFor(product, sizes[product.id])
      return Boolean(chosen && chosen.pricePaise <= band.maxPaise)
    })

    if (sortBy === "featured") return filtered

    return [...filtered].sort((a, b) => {
      const priceA = activeVariantFor(a, sizes[a.id])?.pricePaise ?? Number.MAX_SAFE_INTEGER
      const priceB = activeVariantFor(b, sizes[b.id])?.pricePaise ?? Number.MAX_SAFE_INTEGER
      return sortBy === "price-asc" ? priceA - priceB : priceB - priceA
    })
  }, [products, category, query, budget, sortBy, sizes])

  function resetFilters() {
    setCategory("all")
    setQuery("")
    setBudget(null)
    setSortBy("featured")
  }

  return (
    <main className="mx-auto flex w-full max-w-7xl flex-col gap-5 px-4 py-5 md:gap-6 md:px-6 md:py-6">
      <div className="flex flex-col gap-1.5">
        <Link
          href={`/${locale}`}
          className="inline-flex min-h-11 items-center self-start text-xs font-bold text-muted-foreground hover:text-ink"
        >
          ← Back to Home
        </Link>
        <div>
          <h1 className="font-heading text-2xl leading-snug font-bold text-balance text-ink lg:text-3xl">
            {categoryTitles[category]}
          </h1>
          <p className="mt-1 text-xs text-muted-foreground md:text-sm">
            Packed fresh at our Kanyakumari shop · Vacuum-sealed for zero odour.
          </p>
        </div>
      </div>

      {/* Mobile stacked filter toolbar */}
      <section aria-label="Search and filters" className="flex flex-col gap-3 rounded-2xl border-2 border-border bg-card p-3 sm:p-4 lg:hidden">
        <SearchInput id="mobile-products-search" value={query} onChange={setQuery} />

        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto" role="tablist" aria-label="Product categories">
          {categories.map((item) => {
            const active = category === item.id
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setCategory(item.id)}
                className={
                  active
                    ? "min-h-11 shrink-0 rounded-full border-2 border-ink bg-ink px-3.5 text-xs font-bold text-card"
                    : "min-h-11 shrink-0 rounded-full border-2 border-border bg-background px-3.5 text-xs font-bold text-ink hover:border-ink"
                }
              >
                {item.label} <span className="tabular-nums opacity-80">({item.count})</span>
              </button>
            )
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2.5">
          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto">
            {budgetBands.map((band) => {
              const active = budget === band.id
              return (
                <button
                  key={band.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setBudget(active ? null : band.id)}
                  className={
                    active
                      ? "min-h-11 shrink-0 rounded-full border-2 border-ink bg-secondary px-3 text-[11px] font-bold text-ink"
                      : "min-h-11 shrink-0 rounded-full border border-border bg-background px-3 text-[11px] font-bold text-muted-foreground hover:border-ink hover:text-ink"
                  }
                >
                  {band.label}
                </button>
              )
            })}
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={resetFilters}
                className="min-h-11 shrink-0 px-2 text-xs font-bold text-primary underline"
              >
                Reset
              </button>
            ) : null}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <span className="hidden text-[11px] font-semibold text-muted-foreground tabular-nums sm:inline">
              {visible.length} {visible.length === 1 ? "item" : "items"}
            </span>
            <select
              aria-label="Sort products"
              value={sortBy}
              onChange={(event) => setSortBy(event.target.value as SortOptionId)}
              className="min-h-11 rounded-full border border-border bg-background px-3 py-1 text-[11px] font-bold text-ink"
            >
              {sortOptions.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[260px_1fr] lg:gap-7">
        {/* Desktop sticky left filter sidebar */}
        <aside
          aria-label="Search and filters"
          className="hidden flex-col gap-4 rounded-2xl border-2 border-border bg-card p-4 lg:sticky lg:top-20 lg:flex"
        >
          <div className="flex flex-col gap-1.5">
            <label htmlFor="desktop-products-search" className="text-xs font-bold tracking-wider text-muted-foreground uppercase">
              Search
            </label>
            <SearchInput id="desktop-products-search" value={query} onChange={setQuery} />
          </div>

          <div className="flex flex-col gap-2 border-t border-border pt-3">
            <span className="text-xs font-bold tracking-wider text-muted-foreground uppercase">Category</span>
            <div className="flex flex-col gap-1.5" role="tablist" aria-label="Product categories">
              {categories.map((item) => {
                const active = category === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setCategory(item.id)}
                    className={
                      active
                        ? "flex min-h-11 items-center justify-between rounded-full border-2 border-ink bg-ink px-4 text-xs font-bold text-card"
                        : "flex min-h-11 items-center justify-between rounded-full border border-border bg-background px-4 text-xs font-bold text-ink hover:border-ink"
                    }
                  >
                    <span>{item.label}</span>
                    <span className="tabular-nums opacity-80">{item.count}</span>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="flex flex-col gap-2 border-t border-border pt-3">
            <span className="text-xs font-bold tracking-wider text-muted-foreground uppercase">Budget</span>
            <div className="flex flex-col gap-1.5">
              {budgetBands.map((band) => {
                const active = budget === band.id
                return (
                  <button
                    key={band.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setBudget(active ? null : band.id)}
                    className={
                      active
                        ? "min-h-11 rounded-full border-2 border-ink bg-secondary px-4 text-left text-xs font-bold text-ink"
                        : "min-h-11 rounded-full border border-border bg-background px-4 text-left text-xs font-bold text-muted-foreground hover:border-ink hover:text-ink"
                    }
                  >
                    {band.label}
                  </button>
                )
              })}
            </div>
          </div>

          {hasActiveFilters ? (
            <button
              type="button"
              onClick={resetFilters}
              className="min-h-11 rounded-full border border-primary/40 px-4 text-xs font-bold text-primary hover:bg-background"
            >
              Reset all filters
            </button>
          ) : null}
        </aside>

        {/* Right column: desktop results toolbar + product grid */}
        <div className="flex min-w-0 flex-col gap-5">
          <div className="hidden items-center justify-between gap-4 rounded-2xl border-2 border-border bg-card px-4 py-2.5 lg:flex">
            <span className="text-sm font-semibold text-ink tabular-nums">
              Showing {visible.length} {visible.length === 1 ? "item" : "items"}
            </span>
            <div className="flex shrink-0 items-center gap-2">
              <label htmlFor="desktop-products-sort" className="text-xs font-semibold text-muted-foreground">
                Sort by:
              </label>
              <select
                id="desktop-products-sort"
                value={sortBy}
                onChange={(event) => setSortBy(event.target.value as SortOptionId)}
                className="min-h-11 rounded-full border border-border bg-background px-3.5 py-1 text-xs font-bold text-ink"
              >
                {sortOptions.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {visible.length === 0 ? (
            <div className="flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-border bg-card p-8 text-center">
              <p className="text-sm text-muted-foreground">
                No dry fish or oorugai matched those filters.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="min-h-11 rounded-full bg-ink px-5 text-xs font-bold text-card"
              >
                Show all items
              </button>
            </div>
          ) : (
            <section
              aria-label="Products"
              className="grid grid-cols-2 items-stretch gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4"
            >
              {visible.map((product) => (
                <ProductCard
                  key={product.id}
                  locale={locale}
                  copy={copy}
                  product={product}
                  variantId={sizes[product.id]}
                  onSize={(id) => setSizes((current) => ({ ...current, [product.id]: id }))}
                />
              ))}
            </section>
          )}
        </div>
      </div>
    </main>
  )
}

function SearchInput({
  id,
  value,
  onChange,
}: {
  id: string
  value: string
  onChange: (next: string) => void
}) {
  return (
    <div className="relative">
      <span className="sr-only">Search products</span>
      <SearchIcon />
      <input
        id={id}
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Search nethili, vanjaram, oorugai..."
        className={`min-h-11 w-full rounded-full border-2 border-border bg-background py-2 pl-10 text-xs text-ink placeholder:text-muted-foreground focus:border-ink sm:text-sm ${
          value ? "pr-11" : "pr-3"
        }`}
      />
      {value ? (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => onChange("")}
          className="absolute top-1/2 right-1 flex min-h-10 min-w-10 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:text-ink"
        >
          <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
            <path d="M18 6L6 18M6 6l12 12" />
          </svg>
        </button>
      ) : null}
    </div>
  )
}

function ProductCard({
  locale,
  copy,
  product,
  variantId,
  onSize,
}: {
  locale: "en" | "ta"
  copy: StoreCopy
  product: CatalogueProductCard
  variantId?: number
  onSize: (id: number) => void
}) {
  const cart = useCart()
  const variant = activeVariantFor(product, variantId)
  const productSoldOut = product.variants.length === 0 || product.variants.every((item) => item.sellable <= 0)
  const soldOut = productSoldOut || !variant || variant.sellable <= 0
  const quantity = variant ? cart.items.find((item) => item.key === `variant-${variant.id}`)?.quantity ?? 0 : 0
  const grams = variant ? gramsFromLabel(variant.sizeLabel) : null

  return (
    <article
      className={
        productSoldOut
          ? "flex h-full flex-col justify-between overflow-hidden rounded-2xl border-2 border-dashed border-border bg-muted/65"
          : "flex h-full flex-col justify-between overflow-hidden rounded-2xl border-2 border-border bg-card"
      }
    >
      <div>
        <Link
          href={`/${locale}/products/${product.slug}`}
          className="relative block aspect-[4/5] overflow-hidden border-b-2 border-border bg-muted"
        >
          {product.label ? (
            <span className="absolute top-2.5 left-2.5 z-10 rounded-full border border-border bg-card/95 px-2.5 py-0.5 text-[10px] font-bold text-ink sm:text-[11px]">
              {product.label}
            </span>
          ) : null}
          <img
            src={product.imagePath ?? "/catalogue/nethili-karuvadu.jpg"}
            alt={product.name}
            className={productSoldOut ? "h-full w-full object-cover opacity-40 grayscale" : "h-full w-full object-cover"}
          />
          {productSoldOut ? (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-muted/35 p-3">
              <span className="rounded-full border-2 border-card bg-destructive px-3 py-1 text-[11px] font-bold tracking-wider text-card uppercase sm:px-3.5 sm:py-1.5 sm:text-xs">
                Sold out
              </span>
            </div>
          ) : null}
        </Link>
        <div className="flex flex-col gap-2.5 p-3 sm:gap-3 sm:p-4">
          <Link href={`/${locale}/products/${product.slug}`} data-slot="card-title" className="block">
            <span
              className={
                productSoldOut
                  ? "font-heading text-sm leading-snug font-bold text-muted-foreground sm:text-base"
                  : "font-heading text-sm leading-snug font-bold text-ink sm:text-base"
              }
            >
              {product.name}
            </span>
            {product.altName ? (
              <span className="mt-0.5 block text-[11px] font-medium text-muted-foreground sm:text-xs">
                {product.altName}
              </span>
            ) : null}
          </Link>
          {productSoldOut ? (
            <span className="self-start rounded-full border border-destructive/30 bg-destructive/10 px-2.5 py-0.5 text-[11px] font-bold text-destructive">
              Back soon
            </span>
          ) : null}
          <div className="flex flex-wrap gap-1.5">
            {product.variants.map((item) => {
              const selected = item.id === variant?.id
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={item.sellable <= 0 || productSoldOut}
                  aria-pressed={selected}
                  onClick={() => onSize(item.id)}
                  className={
                    item.sellable <= 0 || productSoldOut
                      ? "min-h-11 rounded-full border border-border px-2.5 text-[11px] font-bold text-muted-foreground line-through sm:px-3 sm:text-xs"
                      : selected
                        ? "min-h-11 rounded-full border border-ink bg-turmeric px-2.5 text-[11px] font-bold text-ink sm:px-3 sm:text-xs"
                        : "min-h-11 rounded-full border border-border bg-background px-2.5 text-[11px] font-bold text-ink hover:border-ink sm:px-3 sm:text-xs"
                  }
                >
                  {item.sizeLabel}
                </button>
              )
            })}
          </div>
        </div>
      </div>
      <div className="flex flex-col items-stretch gap-2 px-3 pt-1 pb-3 sm:flex-row sm:items-center sm:justify-between sm:px-4 sm:pb-4">
        {variant && !soldOut ? (
          <span>
            <span className="block text-base font-bold text-ink tabular-nums sm:text-lg">
              {formatRupees(variant.pricePaise)}
            </span>
            {grams ? (
              <span className="block text-[10px] text-muted-foreground tabular-nums sm:text-[11px]">
                {formatRupees(Math.round((variant.pricePaise / grams) * 100))} / 100g
              </span>
            ) : null}
          </span>
        ) : (
          <span className="text-xs font-medium text-muted-foreground sm:text-sm">
            {copy.text["home.outOfStock"]}
          </span>
        )}
        {variant && !soldOut && quantity === 0 ? (
          <button
            type="button"
            className="min-h-11 w-full rounded-full bg-ink px-3.5 text-xs font-bold text-card sm:w-auto sm:px-5"
            onClick={() =>
              cart.add(
                {
                  key: `variant-${variant.id}`,
                  name: product.name,
                  sizeLabel: variant.sizeLabel,
                  pricePaise: variant.pricePaise,
                  imagePath: product.imagePath,
                },
                1,
              )
            }
          >
            + {copy.text["home.add"]}
          </button>
        ) : null}
        {variant && !soldOut && quantity > 0 ? (
          <QuantityStepper
            quantity={quantity}
            decreaseLabel={labelOr(copy.text["nav.decrease"], "Decrease quantity")}
            increaseLabel={labelOr(copy.text["nav.increase"], "Increase quantity")}
            onChange={(next) => cart.setQuantity(`variant-${variant.id}`, next)}
          />
        ) : null}
      </div>
    </article>
  )
}

function SearchIcon() {
  return (
    <svg
      className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-3.5-3.5" />
    </svg>
  )
}

function QuantityStepper({
  quantity,
  decreaseLabel,
  increaseLabel,
  onChange,
}: {
  quantity: number
  decreaseLabel: string
  increaseLabel: string
  onChange: (quantity: number) => void
}) {
  return (
    <div className="flex w-full items-center justify-between overflow-hidden rounded-full border-2 border-ink bg-secondary sm:w-auto">
      <button
        type="button"
        className="min-h-11 min-w-11 font-bold text-ink"
        aria-label={decreaseLabel}
        onClick={() => onChange(quantity - 1)}
      >
        −
      </button>
      <span className="min-w-6 text-center text-xs font-bold tabular-nums">{quantity}</span>
      <button
        type="button"
        className="min-h-11 min-w-11 font-bold text-ink"
        aria-label={increaseLabel}
        onClick={() => onChange(quantity + 1)}
      >
        +
      </button>
    </div>
  )
}
