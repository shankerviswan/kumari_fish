"use client"

import Link from "next/link"
import { useMemo, useState } from "react"
import { courierFeeIsFree } from "@/lib/deliveryAmount"
import { formatRupees } from "@/lib/money"
import { buildWhatsappHref } from "@/lib/whatsapp"
import type { ComboCard, ProductCard, StoreCopy } from "@/server/catalogue"
import { useCart } from "./cart-context"

const heroTitle = "Sun-Dried Karuvadu & Small-Batch Fish Oorugai"
const heroAction = "Shop All Items"

const budgetBands = [
  { id: "under250", maxPaise: 25000, label: "Under ₹250", note: "Single packs" },
  { id: "under500", maxPaise: 50000, label: "Under ₹500", note: "Weekly home" },
  { id: "under750", maxPaise: 75000, label: "Under ₹750", note: "Family value" },
] as const

const processPhotos = [
  "/catalogue/process-coast-catch.jpg",
  "/catalogue/process-raised-rack.jpg",
  "/catalogue/process-vacuum-seal.jpg",
] as const

type CategoryId = "all" | "karuvadu" | "oorugai" | "combos"

export function HomeView({
  locale,
  copy,
  products,
  combos,
  freeAbovePaise,
}: {
  locale: "en" | "ta"
  copy: StoreCopy
  products: ProductCard[]
  combos: ComboCard[]
  freeAbovePaise: number
}) {
  const text = copy.text
  const fssaiTrimmed = copy.fssai.trim()
  const fssaiLabel = fssaiTrimmed
    ? /fssai/i.test(fssaiTrimmed)
      ? fssaiTrimmed
      : `FSSAI: ${fssaiTrimmed}`
    : null
  const [category, setCategory] = useState<CategoryId>("all")
  const [query, setQuery] = useState("")
  const [budget, setBudget] = useState<(typeof budgetBands)[number]["id"] | null>(null)
  const [sizes, setSizes] = useState<Record<number, number>>({})
  const comboWhatsappHref = buildWhatsappHref(
    copy.whatsappE164,
    "Hi Kumari Fish Market — I would like to build a custom combo.",
  )
  const deliveryWhatsappHref = buildWhatsappHref(copy.whatsappE164)

  const categories = [
    { id: "all" as const, label: "All" },
    { id: "karuvadu" as const, label: "Karuvadu" },
    { id: "oorugai" as const, label: "Fish Oorugai" },
    { id: "combos" as const, label: "Combos" },
  ]

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return products.filter((product) => {
      if (category !== "all" && category !== "combos" && product.categorySlug !== category) return false
      if (
        needle
        && !product.name.toLowerCase().includes(needle)
        && !(product.altName?.toLowerCase().includes(needle))
      ) return false
      if (!budget) return true
      const band = budgetBands.find((item) => item.id === budget)
      const chosenId = sizes[product.id]
      const chosen = product.variants.find((item) => item.id === chosenId)
        ?? product.variants.find((item) => item.sellable > 0)
        ?? product.variants[0]
      return Boolean(band && chosen && chosen.pricePaise <= band.maxPaise)
    })
  }, [products, category, query, budget, sizes])

  function resetFilters() {
    setCategory("all")
    setQuery("")
    setBudget(null)
  }

  return (
    <main className="mx-auto flex max-w-7xl flex-col gap-5 px-4 py-4 md:gap-7 md:px-6 md:py-5">
      <section aria-label="Kumari Fish Market story" className="relative flex min-h-[172px] items-center overflow-hidden rounded-2xl border-2 border-ink bg-ink text-card md:grid md:min-h-[184px] md:grid-cols-[1.35fr_1fr] md:items-stretch">
        <img src="/catalogue/hero-shop.jpg" alt="" className="absolute inset-0 h-full w-full object-cover md:static md:order-2 md:h-full" />
        <div className="absolute inset-0 bg-gradient-to-r from-ink via-ink/90 to-ink/35 md:hidden" aria-hidden="true" />
        <div className="relative z-10 flex max-w-[260px] flex-col items-start gap-2.5 p-4 md:max-w-none md:justify-center md:px-6 md:py-4">
          <span className="rounded-full border border-turmeric/40 bg-ink/80 px-2 py-0.5 text-[10px] font-bold text-turmeric md:text-[11px]">
            Kanyakumari Shop & Online
          </span>
          <h1 className="text-balance text-base leading-snug font-bold text-card md:text-2xl">{heroTitle}</h1>
          <Link href={`/${locale}/products`} className="inline-flex min-h-11 items-center rounded-full bg-turmeric px-4 text-xs font-bold text-ink">
            {heroAction}
          </Link>
        </div>
      </section>

      <section className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between lg:gap-4">
        <label className="relative block w-full lg:w-96">
          <span className="sr-only">Search products</span>
          <SearchIcon />
          <input
            id="home-search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search nethili, vanjaram, oorugai..."
            className="min-h-11 w-full rounded-full border-2 border-border bg-card py-2 pr-4 pl-10 text-sm text-ink placeholder:text-muted-foreground"
          />
        </label>
        <CategoryChips categories={categories} selected={category} onSelect={(id) => {
          setCategory(id)
          if (id === "combos") document.getElementById("combos")?.scrollIntoView({ behavior: "smooth" })
        }} />
      </section>

      {category !== "combos" ? (
        <section id="products" className="flex flex-col gap-4">
          <div className="flex items-end justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold text-ink md:text-2xl">{text["home.productsTitle"]}</h2>
              <p className="text-xs text-muted-foreground md:text-sm">{text["home.productsNote"]}</p>
            </div>
            {budget || category !== "all" || query ? (
              <button type="button" className="min-h-11 text-xs font-bold text-primary underline" onClick={resetFilters}>Reset</button>
            ) : null}
          </div>
          {visible.length === 0 ? (
            <div className="flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-border bg-card p-8 text-center">
              <p className="text-sm text-muted-foreground">No dry fish or oorugai matched that search or budget.</p>
              <button type="button" className="min-h-11 rounded-full bg-ink px-5 text-xs font-bold text-card" onClick={resetFilters}>Reset</button>
            </div>
          ) : (
            <div className="no-scrollbar flex snap-x snap-mandatory gap-4 overflow-x-auto pb-1 md:grid md:grid-cols-2 md:overflow-visible md:pb-0 xl:grid-cols-4">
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
            </div>
          )}
        </section>
      ) : null}

      <section className="flex flex-col gap-4">
        <h2 className="text-xl font-bold text-ink">Shop by budget</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          {budgetBands.map((band) => {
            const active = budget === band.id
            return (
              <button
                key={band.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  if (category === "combos") setCategory("all")
                  setBudget(active ? null : band.id)
                }}
                className={active
                  ? "min-h-11 rounded-xl border-2 border-ink bg-secondary p-5 text-left"
                  : "min-h-11 rounded-xl border-2 border-border bg-card p-5 text-left hover:border-ink"}
              >
                <span className="block font-heading text-lg font-bold text-ink">{band.label}</span>
                <span className="mt-1 block text-xs text-muted-foreground">{band.note}</span>
              </button>
            )
          })}
        </div>
      </section>

      <section id="combos" className="flex flex-col gap-5">
        <h2 className="text-xl font-bold text-ink">{text["home.combosTitle"]}</h2>
        <div className="grid gap-4 md:grid-cols-2">
          {combos.map((combo) => (
            <ComboCard key={combo.id} copy={copy} combo={combo} />
          ))}
        </div>
        {/* Combo builder screen is not built yet; WhatsApp takes the custom mix request for now. */}
        <div className="flex flex-col gap-3 rounded-2xl border-2 border-ink bg-secondary p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-xl font-bold text-ink">Build your own combo</h3>
            <p className="mt-1 text-sm text-muted-foreground">Tell us your mix on WhatsApp and we will pack it.</p>
          </div>
          {comboWhatsappHref ? (
            <a
              href={comboWhatsappHref}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-full bg-ink px-5 text-xs font-bold text-card"
            >
              Request Combo on WhatsApp →
            </a>
          ) : null}
        </div>
      </section>

      <section id="pack" className="flex flex-col gap-4 rounded-2xl border-2 border-border bg-card p-5 md:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-bold text-ink">{text["home.packTitle"]}</h2>
          {fssaiLabel ? (
            <span className="inline-flex items-center rounded-full border border-ink/20 bg-secondary px-3 py-1 text-xs font-bold text-ink tabular-nums">
              {fssaiLabel}
            </span>
          ) : null}
        </div>
        <ol className="grid gap-3 md:grid-cols-3">
          {[text["home.pack1"], text["home.pack2"], text["home.pack3"]].map((step, index) => (
            <li key={step} className="flex flex-col gap-3 rounded-xl border border-border bg-background/70 p-4">
              <img
                src={processPhotos[index]}
                alt={step}
                className="aspect-[16/10] w-full rounded-lg border border-border object-cover"
              />
              <div>
                <span className="text-xs font-bold text-muted-foreground">Step {index + 1}</span>
                <p className="mt-1 text-sm font-bold text-ink">{step}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section id="delivery" className="flex flex-col gap-4 rounded-2xl border-2 border-border bg-card p-5 md:p-6">
        <h2 className="text-xl font-bold text-ink">{text["home.deliveryTitle"]}</h2>
        {copy.courierEnabled ? (
          <p className="text-sm text-muted-foreground">
            {text["home.courierDelivery"]}: {courierFeeIsFree(copy.courierChargePaise, copy.courierFreeAbovePaise) ? "Free" : formatRupees(copy.courierChargePaise)}
            {copy.courierChargePaise > 0 && copy.courierFreeAbovePaise > 0
              ? ` · ${text["home.freeAbove"]} ${formatRupees(copy.courierFreeAbovePaise)}`
              : null}
          </p>
        ) : null}
        {freeAbovePaise > 0 ? (
          <p className="text-sm text-muted-foreground">
            {text["home.localDelivery"]}: {text["home.freeAbove"]} {formatRupees(freeAbovePaise)}
          </p>
        ) : null}
        <p className="text-sm text-muted-foreground">{copy.address}</p>
        <p className="text-sm text-muted-foreground">{copy.orderHours}</p>
        {deliveryWhatsappHref ? (
          <a
            href={deliveryWhatsappHref}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-12 items-center justify-center rounded-xl bg-whatsapp px-4 text-sm font-bold text-ink"
          >
            {text["home.whatsapp"]}
          </a>
        ) : null}
      </section>

      <ShopTrust copy={copy} fssaiLabel={fssaiLabel} />
    </main>
  )
}

function ShopTrust({ copy, fssaiLabel }: { copy: StoreCopy; fssaiLabel: string | null }) {
  const title = copy.brandName.trim()
  const facts = [
    { label: "Address", value: copy.address.trim() },
    { label: "Phone", value: copy.phoneDisplay.trim() },
    { label: "Order hours", value: copy.orderHours.trim() },
  ].filter((fact) => fact.value)
  if (facts.length === 0 && !fssaiLabel) return null

  return (
    <section id="shop-trust" className="flex flex-col gap-4 rounded-2xl border-2 border-border bg-card p-5 md:p-6">
      {title ? <h2 className="text-xl font-bold text-ink">{title}</h2> : null}
      {facts.length > 0 ? (
        <dl className="grid gap-3 md:grid-cols-3">
          {facts.map((fact) => (
            <div key={fact.label} className="rounded-xl border border-border bg-background/70 p-4">
              <dt className="text-xs font-bold text-muted-foreground">{fact.label}</dt>
              <dd className="mt-1 text-sm font-bold break-words text-ink">{fact.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {fssaiLabel ? (
        <p className="inline-flex items-center self-start rounded-full border border-ink/20 bg-secondary px-3 py-1 text-xs font-bold text-ink tabular-nums">
          {fssaiLabel}
        </p>
      ) : null}
    </section>
  )
}

function CategoryChips({
  categories,
  selected,
  onSelect,
}: {
  categories: { id: CategoryId; label: string }[]
  selected: CategoryId
  onSelect: (id: CategoryId) => void
}) {
  return (
    <div className="no-scrollbar flex items-center gap-2 overflow-x-auto" role="tablist" aria-label="Product categories">
      {categories.map((item) => {
        const active = selected === item.id
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onSelect(item.id)}
            className={active
              ? "min-h-11 shrink-0 rounded-full border-2 border-ink bg-ink px-4 text-xs font-bold text-card"
              : "min-h-11 shrink-0 rounded-full border-2 border-border bg-card px-4 text-xs font-bold text-ink hover:border-ink"}
          >
            {item.label}
          </button>
        )
      })}
    </div>
  )
}

function gramsFromLabel(label: string): number | null {
  const match = label.match(/(\d+)\s*g/i)
  return match ? Number(match[1]) : null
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
  product: ProductCard
  variantId?: number
  onSize: (id: number) => void
}) {
  const cart = useCart()
  const first = product.variants.find((variant) => variant.sellable > 0) ?? product.variants[0]
  const variant = product.variants.find((item) => item.id === variantId) ?? first
  const productSoldOut = product.variants.length === 0 || product.variants.every((item) => item.sellable <= 0)
  const soldOut = productSoldOut || !variant || variant.sellable <= 0
  const quantity = variant ? cart.items.find((item) => item.key === `variant-${variant.id}`)?.quantity ?? 0 : 0
  const grams = variant ? gramsFromLabel(variant.sizeLabel) : null

  return (
    <article
      className={
        productSoldOut
          ? "flex w-[260px] shrink-0 snap-start flex-col justify-between overflow-hidden rounded-2xl border-2 border-dashed border-border bg-muted/65 md:w-auto"
          : "flex w-[260px] shrink-0 snap-start flex-col justify-between overflow-hidden rounded-2xl border-2 border-border bg-card md:w-auto"
      }
    >
      <div>
        <Link href={`/${locale}/products/${product.slug}`} className="relative block aspect-[4/5] overflow-hidden border-b-2 border-border bg-muted">
          {product.label ? (
            <span className="absolute top-3 left-3 z-10 rounded-full border border-border bg-card/95 px-2.5 py-0.5 text-[11px] font-bold text-ink">{product.label}</span>
          ) : null}
          <img
            src={product.imagePath ?? "/catalogue/nethili-karuvadu.jpg"}
            alt={product.name}
            className={productSoldOut ? "h-full w-full object-cover opacity-40 grayscale" : "h-full w-full object-cover"}
          />
          {productSoldOut ? (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-muted/35 p-3">
              <span className="rounded-full border-2 border-card bg-destructive px-3.5 py-1.5 text-xs font-bold tracking-wider text-card uppercase">
                Sold out
              </span>
            </div>
          ) : null}
        </Link>
        <div className="flex flex-col gap-3 p-4">
          <Link href={`/${locale}/products/${product.slug}`} data-slot="card-title" className="block">
            <span className={productSoldOut ? "font-heading text-base leading-snug font-bold text-muted-foreground" : "font-heading text-base leading-snug font-bold text-ink"}>
              {product.name}
            </span>
            {product.altName ? (
              <span className="mt-0.5 block text-xs font-medium text-muted-foreground">{product.altName}</span>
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
                      ? "min-h-11 rounded-full border border-border px-3 text-xs font-bold text-muted-foreground line-through"
                      : selected
                        ? "min-h-11 rounded-full border border-ink bg-turmeric px-3 text-xs font-bold text-ink"
                        : "min-h-11 rounded-full border border-border bg-background px-3 text-xs font-bold text-ink hover:border-ink"
                  }
                >
                  {item.sizeLabel}
                </button>
              )
            })}
          </div>
        </div>
      </div>
      <div className="flex items-center justify-between gap-2 px-4 pt-1 pb-4">
        {variant && !soldOut ? (
          <span>
            <span className="block text-lg font-bold text-ink tabular-nums">{formatRupees(variant.pricePaise)}</span>
            {grams ? <span className="block text-[11px] text-muted-foreground tabular-nums">{formatRupees(Math.round((variant.pricePaise / grams) * 100))} / 100g</span> : null}
          </span>
        ) : (
          <span className="text-sm font-medium text-muted-foreground">{copy.text["home.outOfStock"]}</span>
        )}
        {variant && !soldOut && quantity === 0 ? (
          <button
            type="button"
            className="min-h-11 rounded-full bg-ink px-5 text-xs font-bold text-card"
            onClick={() => cart.add({ key: `variant-${variant.id}`, name: product.name, sizeLabel: variant.sizeLabel, pricePaise: variant.pricePaise, imagePath: product.imagePath }, 1)}
          >
            + {copy.text["home.add"]}
          </button>
        ) : null}
        {variant && !soldOut && quantity > 0 ? (
          <QuantityStepper
            quantity={quantity}
            decreaseLabel={copy.text["nav.decrease"]}
            increaseLabel={copy.text["nav.increase"]}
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

function ComboCard({ copy, combo }: { copy: StoreCopy; combo: ComboCard }) {
  const cart = useCart()
  const quantity = cart.items.find((item) => item.key === `combo-${combo.id}`)?.quantity ?? 0
  return (
    <article className="flex h-full flex-col justify-between gap-4 rounded-2xl border-2 border-border bg-card p-5">
      <div className="flex items-center gap-4">
        <img src={combo.imagePath ?? "/catalogue/harbour-starter-pack.jpg"} alt="" className="aspect-[4/5] w-24 shrink-0 rounded-xl border border-border object-cover" />
        <div className="min-w-0">
          {combo.savingsPaise > 0 ? (
            <span className="mb-1.5 inline-block rounded-full border border-turmeric/60 bg-secondary px-2.5 py-0.5 text-[11px] font-bold text-ink tabular-nums">
              You save {formatRupees(combo.savingsPaise)}
            </span>
          ) : null}
          <h3 data-slot="card-title" className="font-heading text-lg leading-snug font-bold text-ink">{combo.name}</h3>
          {combo.summary ? <p className="mt-1 text-xs text-muted-foreground">{combo.summary}</p> : null}
        </div>
      </div>
      <div className="flex items-center justify-between border-t border-border pt-3">
        <span className="text-xl font-bold text-ink tabular-nums">{formatRupees(combo.pricePaise)}</span>
        {!combo.available ? (
          <span className="text-sm font-medium text-muted-foreground">{copy.text["home.outOfStock"]}</span>
        ) : quantity === 0 ? (
          <button type="button" className="min-h-11 rounded-full border border-ink bg-turmeric px-5 text-xs font-bold text-ink" onClick={() => cart.add({ key: `combo-${combo.id}`, name: combo.name, sizeLabel: combo.summary ?? "", pricePaise: combo.pricePaise, imagePath: combo.imagePath }, 1)}>
            + {copy.text["home.add"]}
          </button>
        ) : (
          <QuantityStepper
            quantity={quantity}
            decreaseLabel={copy.text["nav.decrease"]}
            increaseLabel={copy.text["nav.increase"]}
            onChange={(next) => cart.setQuantity(`combo-${combo.id}`, next)}
          />
        )}
      </div>
    </article>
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
    <div className="flex items-center overflow-hidden rounded-full border-2 border-ink bg-secondary">
      <button type="button" className="min-h-11 min-w-11 font-bold text-ink" aria-label={decreaseLabel} onClick={() => onChange(quantity - 1)}>−</button>
      <span className="min-w-6 text-center text-xs font-bold tabular-nums">{quantity}</span>
      <button type="button" className="min-h-11 min-w-11 font-bold text-ink" aria-label={increaseLabel} onClick={() => onChange(quantity + 1)}>+</button>
    </div>
  )
}
