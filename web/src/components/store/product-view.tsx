"use client"

import Link from "next/link"
import { useState } from "react"
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import { productDeliveryCopy } from "@/lib/deliveryAmount"
import { formatRupees } from "@/lib/money"
import { pricePerKgPaise } from "@/lib/packPrice"
import { buildWhatsappHref } from "@/lib/whatsapp"
import type { ProductCard, ProductDetail, StoreCopy, VariantCard } from "@/server/catalogue"
import { useCart } from "./cart-context"
import { PinCheck, buildUnservedHelp } from "./pin-check"

function productSoldOut(variants: { sellable: number }[]): boolean {
  return variants.length === 0 || variants.every((item) => item.sellable <= 0)
}

export function ProductView({
  locale,
  copy,
  product,
  related,
  localChargePaise,
  localFreeAbovePaise,
}: {
  locale: "en" | "ta"
  copy: StoreCopy
  product: ProductDetail
  related: ProductCard[]
  localChargePaise: number | null
  localFreeAbovePaise: number | null
}) {
  const text = copy.text
  const soldOut = productSoldOut(product.variants)
  const first = product.variants.find((variant) => variant.sellable > 0) ?? product.variants[0]
  const [variantId, setVariantId] = useState(String(first?.id ?? ""))
  const variant = product.variants.find((item) => String(item.id) === variantId) ?? first
  const perKgPaise = variant ? pricePerKgPaise(variant.pricePaise, variant.sizeLabel) : null
  const deliveryCopy = productDeliveryCopy({
    courierEnabled: copy.courierEnabled,
    courierChargePaise: copy.courierChargePaise,
    courierFreeAbovePaise: copy.courierFreeAbovePaise,
    localChargePaise,
    localFreeAbovePaise,
  })
  const cutoff = product.cutoffAt
    ? new Intl.DateTimeFormat(locale === "ta" ? "ta-IN" : "en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(product.cutoffAt))
    : ""
  const attributes = [
    product.shelfLife ? { label: text["product.shelf"], value: product.shelfLife } : null,
    product.saltNote ? { label: text["product.salt"], value: product.saltNote } : null,
    product.packingNotes ? { label: text["product.packing"], value: product.packingNotes } : null,
    product.bones?.trim() ? { label: text["product.bones"], value: product.bones } : null,
    product.texture?.trim() ? { label: text["product.texture"], value: product.texture } : null,
  ].filter((item): item is { label: string; value: string } => item !== null)
  const sections = [
    [text["product.ingredients"], product.ingredients],
    [text["product.prepare"], product.howToPrepare],
    [text["product.soak"], product.soak?.trim()],
    [text["product.bestDishes"], product.bestDishes?.trim()],
  ].filter((section): section is [string, string] => Boolean(section[1]))

  return (
    <main className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-5 md:gap-8 md:px-6 md:py-8">
      <Link href={`/${locale}/products`} className="inline-flex min-h-11 items-center text-sm font-bold text-ink">
        ← All products
      </Link>

      <section className="grid items-start gap-6 lg:grid-cols-[minmax(0,460px)_1fr] lg:gap-10">
        <div className="flex flex-col gap-3 lg:sticky lg:top-20">
          <div className="relative aspect-[4/5] overflow-hidden rounded-2xl border-2 border-border bg-muted">
            <img
              src={product.imagePath ?? "/catalogue/nethili-karuvadu.jpg"}
              alt={product.name}
              className={soldOut ? "h-full w-full object-cover opacity-40 grayscale" : "h-full w-full object-cover"}
            />
            {soldOut ? (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-muted/35 p-3">
                <span className="rounded-full border-2 border-card bg-destructive px-4 py-1.5 text-xs font-bold tracking-wider text-card uppercase">
                  Sold out
                </span>
              </div>
            ) : null}
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-5">
          <div>
            <div className="mb-2 flex flex-wrap items-center gap-2">
              {product.label ? (
                <span className="inline-block rounded-full border border-turmeric bg-secondary px-3 py-1 text-[11px] font-bold text-ink">
                  {product.label}
                </span>
              ) : null}
              {soldOut ? (
                <span className="inline-block rounded-full border border-destructive/30 bg-destructive/10 px-3 py-1 text-[11px] font-bold text-destructive">
                  Back soon
                </span>
              ) : null}
            </div>
            <h1 className="font-heading text-2xl leading-snug font-bold text-balance text-ink lg:text-3xl">{product.name}</h1>
            {product.altName ? (
              <p className="mt-0.5 text-base font-semibold text-muted-foreground">{product.altName}</p>
            ) : null}
            {product.summary ? <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{product.summary}</p> : null}
          </div>

          <AttributeGrid attributes={attributes} />

          <div className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-xs font-bold text-ink">{text["product.packSize"]}</span>
              {perKgPaise !== null ? (
                <span className="text-xs font-semibold text-muted-foreground tabular-nums">
                  {formatRupees(perKgPaise)} {text["product.perKg"]}
                </span>
              ) : null}
            </div>
            <SizeChips variants={product.variants} selectedId={variant ? String(variant.id) : ""} onSelect={setVariantId} />
          </div>

          <div className="flex flex-col gap-2 rounded-xl border border-border bg-card p-3">
            <p className="text-xs font-bold text-ink">{text["product.deliverQuestion"]}</p>
            <PinCheck
              label={text["home.pinLabel"]}
              action={text["home.pinCheck"]}
              choose={text["home.pinChoose"]}
              yes={text["home.pinYes"]}
              no={text["home.pinNo"]}
              localityNo={text["home.pinLocalityNo"]}
              unservedHelp={buildUnservedHelp(copy)}
            />
          </div>

          <PurchaseBox
            copy={copy}
            productName={product.name}
            imagePath={product.imagePath}
            variant={variant}
            soldOut={!variant || variant.sellable <= 0}
            deliveryCopy={deliveryCopy}
          />
          {cutoff ? <p className="text-sm text-muted-foreground">{text["product.cutoff"]} {cutoff}</p> : null}

          <div className="flex flex-col gap-2">
            {sections.map(([title, body]) => (
              <Accordion key={title} type="single" collapsible className="rounded-xl border border-border bg-card px-4">
                <AccordionItem value={title} className="border-b-0 not-last:border-b-0">
                  <AccordionTrigger className="min-h-11 text-xs font-bold text-ink hover:no-underline">{title}</AccordionTrigger>
                  <AccordionContent className="text-sm leading-relaxed text-muted-foreground">{body}</AccordionContent>
                </AccordionItem>
              </Accordion>
            ))}
            <Accordion type="single" collapsible className="rounded-xl border border-border bg-card px-4">
              <AccordionItem value="delivery-freshness-guarantee" className="border-b-0 not-last:border-b-0">
                <AccordionTrigger className="min-h-11 text-xs font-bold text-ink hover:no-underline">
                  Delivery &amp; Freshness Guarantee
                </AccordionTrigger>
                <AccordionContent className="flex flex-col gap-2 text-sm leading-relaxed text-muted-foreground">
                  <p>
                    Every pack is double-vacuum sealed to lock in aroma and keep moisture out. We send orders across India by courier, and deliver directly to selected Kanyakumari PIN codes.
                  </p>
                  <Link
                    href={`/${locale}/policies#refund`}
                    className="inline-flex w-fit items-center font-bold text-ink underline underline-offset-2"
                  >
                    Read delivery &amp; refund policy →
                  </Link>
                </AccordionContent>
              </AccordionItem>
            </Accordion>
          </div>
        </div>
      </section>

      {related.length > 0 ? (
        <section aria-label="Also in the shop" className="flex flex-col gap-3 border-t border-border pt-6">
          <h2 className="font-heading text-lg font-bold text-ink">Also in the shop</h2>
          <div className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 lg:mx-0 lg:grid lg:grid-cols-2 lg:overflow-visible lg:px-0 xl:grid-cols-3">
            {related.map((item) => (
              <RelatedCard key={item.id} locale={locale} copy={copy} product={item} />
            ))}
          </div>
        </section>
      ) : null}

      <PhonePurchaseBar
        copy={copy}
        productName={product.name}
        imagePath={product.imagePath}
        variant={variant}
        soldOut={!variant || variant.sellable <= 0}
      />
    </main>
  )
}

function RelatedCard({
  locale,
  copy,
  product,
}: {
  locale: "en" | "ta"
  copy: StoreCopy
  product: ProductCard
}) {
  const cart = useCart()
  const variant = product.variants.find((item) => item.sellable > 0)
  if (!variant) return null
  const quantity = cart.items.find((item) => item.key === `variant-${variant.id}`)?.quantity ?? 0

  return (
    <article className="flex w-[200px] shrink-0 snap-start flex-col justify-between overflow-hidden rounded-2xl border-2 border-border bg-card lg:w-auto">
      <div>
        <Link href={`/${locale}/products/${product.slug}`} className="block aspect-[4/5] overflow-hidden border-b-2 border-border bg-muted">
          <img src={product.imagePath ?? "/catalogue/nethili-karuvadu.jpg"} alt={product.name} className="h-full w-full object-cover" />
        </Link>
        <div className="p-3">
          <Link href={`/${locale}/products/${product.slug}`} className="block font-heading text-sm leading-snug font-bold text-ink">
            {product.name}
          </Link>
          {product.altName ? <p className="mt-0.5 text-xs font-medium text-muted-foreground">{product.altName}</p> : null}
        </div>
      </div>
      <div className="flex items-center justify-between gap-2 px-3 pb-3">
        <span className="min-w-0 text-sm font-bold text-ink tabular-nums">
          <span className="block truncate text-[11px] font-semibold text-muted-foreground">{variant.sizeLabel}</span>
          {formatRupees(variant.pricePaise)}
        </span>
        {quantity === 0 ? (
          <button
            type="button"
            className="min-h-11 rounded-full bg-ink px-4 text-xs font-bold text-card"
            onClick={() => cart.add({ key: `variant-${variant.id}`, name: product.name, sizeLabel: variant.sizeLabel, pricePaise: variant.pricePaise, imagePath: product.imagePath }, 1)}
          >
            + {copy.text["home.add"]}
          </button>
        ) : (
          <QuantityStepper
            quantity={quantity}
            decreaseLabel={copy.text["nav.decrease"]}
            increaseLabel={copy.text["nav.increase"]}
            onChange={(next) => cart.setQuantity(`variant-${variant.id}`, next)}
          />
        )}
      </div>
    </article>
  )
}

function AttributeGrid({ attributes }: { attributes: { label: string; value: string }[] }) {
  if (attributes.length === 0) return null
  return (
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
      {attributes.map((attribute) => (
        <div key={attribute.label} className="rounded-xl border border-border bg-card p-3" title={attribute.value}>
          <div className="text-[11px] font-semibold text-muted-foreground">{attribute.label}</div>
          <div className="mt-0.5 line-clamp-3 text-xs font-bold text-ink">{attribute.value}</div>
        </div>
      ))}
    </div>
  )
}

function SizeChips({
  variants,
  selectedId,
  onSelect,
}: {
  variants: VariantCard[]
  selectedId: string
  onSelect: (id: string) => void
}) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {variants.map((item) => {
        const unavailable = item.sellable <= 0
        const selected = String(item.id) === selectedId
        return (
          <button
            key={item.id}
            type="button"
            disabled={unavailable}
            aria-pressed={selected}
            onClick={() => onSelect(String(item.id))}
            className={
              unavailable
                ? "min-h-11 rounded-xl border border-border px-2 py-2 text-center text-muted-foreground line-through"
                : selected
                  ? "min-h-11 rounded-xl border-2 border-ink bg-turmeric px-2 py-2 text-center text-ink"
                  : "min-h-11 rounded-xl border-2 border-border bg-card px-2 py-2 text-center text-ink hover:border-ink"
            }
          >
            <span className="block text-xs font-bold">{item.sizeLabel}</span>
            <span className="block text-[11px] font-semibold tabular-nums">{formatRupees(item.pricePaise)}</span>
          </button>
        )
      })}
    </div>
  )
}

function PurchaseBox({
  copy,
  productName,
  imagePath,
  variant,
  soldOut,
  deliveryCopy,
}: {
  copy: StoreCopy
  productName: string
  imagePath: string | null
  variant: VariantCard | undefined
  soldOut: boolean
  deliveryCopy: string | null
}) {
  const text = copy.text

  return (
    <div
      className={
        soldOut
          ? "flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-dashed border-destructive bg-destructive/10 p-4"
          : "flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-border bg-card p-4"
      }
    >
      <div>
        {variant ? (
          <div className={soldOut ? "text-xl font-bold text-muted-foreground tabular-nums" : "text-xl font-bold text-ink tabular-nums"}>
            {formatRupees(variant.pricePaise)}
          </div>
        ) : null}
        <div className={soldOut ? "text-[11px] font-semibold text-destructive" : "text-[11px] text-muted-foreground"}>
          {variant ? `${variant.sizeLabel}${soldOut ? ` · ${text["home.outOfStock"]}` : ""}` : text["home.outOfStock"]}
        </div>
      </div>
      <PurchaseAction copy={copy} productName={productName} imagePath={imagePath} variant={variant} soldOut={soldOut} />
      {deliveryCopy ? (
        <p className="w-full text-xs text-muted-foreground tabular-nums">{deliveryCopy}</p>
      ) : null}
    </div>
  )
}

function PhonePurchaseBar({
  copy,
  productName,
  imagePath,
  variant,
  soldOut,
}: {
  copy: StoreCopy
  productName: string
  imagePath: string | null
  variant: VariantCard | undefined
  soldOut: boolean
}) {
  const text = copy.text

  // The shared id lets StoreShell measure this bar and pad the footer beneath it.
  return (
    <div id="cart-bar" data-surface="ink" className="fixed inset-x-0 bottom-0 z-40 border-t-2 border-turmeric bg-ink pb-[env(safe-area-inset-bottom)] text-card lg:hidden">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3">
        <div className="min-w-0">
          {variant ? <p className="text-sm font-bold tabular-nums">{formatRupees(variant.pricePaise)}</p> : null}
          <p className="truncate text-[11px] text-turmeric">
            {variant ? `${variant.sizeLabel}${soldOut ? ` · ${text["home.outOfStock"]}` : ""}` : text["home.outOfStock"]}
          </p>
        </div>
        <PurchaseAction copy={copy} productName={productName} imagePath={imagePath} variant={variant} soldOut={soldOut} onInk />
      </div>
    </div>
  )
}

function PurchaseAction({
  copy,
  productName,
  imagePath,
  variant,
  soldOut,
  onInk = false,
}: {
  copy: StoreCopy
  productName: string
  imagePath: string | null
  variant: VariantCard | undefined
  soldOut: boolean
  onInk?: boolean
}) {
  const cart = useCart()
  const text = copy.text
  const quantity = variant ? cart.items.find((item) => item.key === `variant-${variant.id}`)?.quantity ?? 0 : 0
  const notify = buildWhatsappHref(
    copy.whatsappE164,
    variant
      ? `Hi ${copy.brandName}, please notify me when ${productName} (${variant.sizeLabel}) is back in stock.`
      : `Hi ${copy.brandName}, please notify me when ${productName} is back in stock.`,
  )

  if (soldOut) {
    return notify ? (
      <a
        href={notify}
        target="_blank"
        rel="noreferrer"
        className={
          onInk
            ? "inline-flex min-h-11 shrink-0 items-center rounded-full bg-turmeric px-4 text-xs font-bold text-ink hover:bg-turmeric/90"
            : "inline-flex min-h-11 shrink-0 items-center rounded-full bg-ink px-4 text-xs font-bold text-card"
        }
      >
        Notify me on WhatsApp
      </a>
    ) : null
  }
  if (!variant) return null
  if (quantity === 0) {
    return (
      <button
        type="button"
        className={
          onInk
            ? "min-h-11 shrink-0 rounded-full bg-turmeric px-5 text-xs font-bold text-ink hover:bg-turmeric/90"
            : "min-h-11 rounded-full bg-ink px-6 text-xs font-bold text-card"
        }
        onClick={() => cart.add({ key: `variant-${variant.id}`, name: productName, sizeLabel: variant.sizeLabel, pricePaise: variant.pricePaise, imagePath }, 1)}
      >
        {text["product.add"]}
      </button>
    )
  }
  return (
    <QuantityStepper
      quantity={quantity}
      decreaseLabel={text["nav.decrease"]}
      increaseLabel={text["nav.increase"]}
      onChange={(next) => cart.setQuantity(`variant-${variant.id}`, next)}
    />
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
      <span className="min-w-6 text-center text-xs font-bold text-ink tabular-nums">{quantity}</span>
      <button type="button" className="min-h-11 min-w-11 font-bold text-ink" aria-label={increaseLabel} onClick={() => onChange(quantity + 1)}>+</button>
    </div>
  )
}
