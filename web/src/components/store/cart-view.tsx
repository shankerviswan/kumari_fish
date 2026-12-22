"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import { formatRupees } from "@/lib/money"
import type { ProductCard, StoreCopy } from "@/server/catalogue"
import { type CartItem, useCart } from "./cart-context"
import {
  DELIVERY_AREA_EVENT,
  PinCheck,
  buildUnservedHelp,
  readSavedDeliveryArea,
  type DeliveryArea,
} from "./pin-check"

export const packingNoteKey = "kumari-packing-note"

export function cartSubtotalPaise(items: CartItem[]) {
  return items.reduce((sum, item) => sum + item.pricePaise * item.quantity, 0)
}

export function CartView({
  locale,
  copy,
  freeAbovePaise,
  deliveryChargePaise,
  upsells,
}: {
  locale: "en" | "ta"
  copy: StoreCopy
  freeAbovePaise: number
  deliveryChargePaise: number | null
  upsells: ProductCard[]
}) {
  const cart = useCart()
  const [savedArea, setSavedArea] = useState<DeliveryArea | null>(null)

  useEffect(() => {
    setSavedArea(readSavedDeliveryArea())
    const onAreaChanged = (event: Event) => {
      const next = (event as CustomEvent<DeliveryArea | null>).detail ?? null
      setSavedArea(next)
    }
    window.addEventListener(DELIVERY_AREA_EVENT, onAreaChanged)
    return () => window.removeEventListener(DELIVERY_AREA_EVENT, onAreaChanged)
  }, [])

  if (!cart.hydrated) {
    return (
      <main className="mx-auto flex w-full max-w-7xl flex-col gap-5 px-4 py-5 md:px-6 md:py-8">
        <div className="min-h-48 rounded-2xl border border-border bg-card/60 p-8" aria-busy="true" />
      </main>
    )
  }

  const isLocalMode = savedArea?.mode === "local"
  const activeFreeAbovePaise = isLocalMode
    ? (savedArea?.freeAbovePaise ?? freeAbovePaise)
    : copy.courierEnabled
      ? copy.courierFreeAbovePaise
      : freeAbovePaise
  const activeDeliveryChargePaise = isLocalMode
    ? (savedArea?.chargePaise ?? deliveryChargePaise)
    : copy.courierEnabled
      ? copy.courierChargePaise
      : deliveryChargePaise

  const subtotal = cartSubtotalPaise(cart.items)
  const delivery = deliveryAmountPaise(subtotal, activeFreeAbovePaise, activeDeliveryChargePaise)
  const estimate = subtotal + (delivery ?? 0)
  const offers = upsells
    .filter((product) => {
      const variant = product.variants.find((item) => item.sellable > 0)
      if (!variant) return false
      return !cart.items.some((item) => item.key === `variant-${variant.id}`)
    })
    .slice(0, 2)

  return (
    <main className="mx-auto flex w-full max-w-7xl flex-col gap-5 px-4 py-5 md:px-6 md:py-8">
      <Link href={`/${locale}`} className="inline-flex min-h-11 items-center gap-1.5 text-xs font-bold text-ink">
        <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M15 18l-6-6 6-6" />
        </svg>
        Shop
      </Link>

      <section className="flex flex-col gap-3">
        <div>
          <h1 className="font-heading text-2xl leading-snug font-bold text-ink lg:text-3xl">Your Harbour Basket</h1>
          <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
            {cart.count} {cart.count === 1 ? "item" : copy.text["nav.items"]}
          </p>
        </div>
        {activeFreeAbovePaise > 0 ? (
          <FreeDeliveryBanner subtotal={subtotal} freeAbovePaise={activeFreeAbovePaise} />
        ) : null}
      </section>

      {cart.items.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-border bg-card p-8 text-center">
          <p className="text-sm font-medium text-muted-foreground">Your basket is empty.</p>
          <Link href={`/${locale}`} className="inline-flex min-h-11 items-center rounded-full bg-ink px-5 text-xs font-bold text-card">
            Browse the shop
          </Link>
        </div>
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-[1fr_380px] lg:gap-8">
          <section className="flex flex-col gap-3 lg:col-start-1 lg:row-start-1">
            {cart.items.map((item) => (
              <CartLine
                key={item.key}
                item={item}
                decreaseLabel={labelOr(copy.text["nav.decrease"], "Decrease quantity")}
                increaseLabel={labelOr(copy.text["nav.increase"], "Increase quantity")}
                onQuantity={(quantity) => cart.setQuantity(item.key, quantity)}
              />
            ))}
          </section>

          {offers.length > 0 ? (
            <CartUpsells locale={locale} copy={copy} products={offers} />
          ) : null}

          <aside aria-label="Order summary" className="flex flex-col gap-5 lg:sticky lg:top-20 lg:col-start-2 lg:row-start-1 lg:row-span-2">
            <section className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4">
              <PinCheck
                label={copy.text["home.pinLabel"]}
                action={copy.text["home.pinCheck"]}
                choose={copy.text["home.pinChoose"]}
                yes={copy.text["home.pinYes"]}
                no={copy.text["home.pinNo"]}
                localityNo={copy.text["home.pinLocalityNo"]}
                unservedHelp={buildUnservedHelp(copy)}
              />
              <PackingNote />
            </section>
            <BillSummary
              subtotal={subtotal}
              freeAbovePaise={activeFreeAbovePaise}
              deliveryChargePaise={activeDeliveryChargePaise}
              delivery={delivery}
              estimate={estimate}
            />
            <Link
              href={`/${locale}/checkout`}
              className="hidden min-h-11 items-center justify-center rounded-full bg-turmeric px-5 text-xs font-bold text-ink hover:bg-turmeric/90 lg:inline-flex"
            >
              Proceed to checkout
            </Link>
          </aside>
        </div>
      )}

      {cart.count > 0 ? (
        <div id="cart-bar" data-surface="ink" className="fixed inset-x-0 bottom-0 z-40 border-t-2 border-turmeric bg-ink pb-[env(safe-area-inset-bottom)] text-card lg:hidden">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-2.5">
            <div className="min-w-0">
              <p className="text-sm font-bold tabular-nums">{formatRupees(estimate)}</p>
              {activeFreeAbovePaise > 0 ? (
                <p className="truncate text-[11px] text-turmeric">{freeDeliveryCopy(subtotal, activeFreeAbovePaise)}</p>
              ) : null}
            </div>
            <Link href={`/${locale}/checkout`} className="inline-flex min-h-11 shrink-0 items-center rounded-full bg-turmeric px-5 text-xs font-bold text-ink">
              Proceed to checkout
            </Link>
          </div>
        </div>
      ) : null}
    </main>
  )
}

function FreeDeliveryBanner({ subtotal, freeAbovePaise }: { subtotal: number; freeAbovePaise: number }) {
  const progress = freeDeliveryProgress(subtotal, freeAbovePaise)
  return (
    <div data-surface="ink" className="flex flex-col gap-2 rounded-xl bg-ink p-3.5 text-card">
      <div className="flex items-center justify-between gap-3 text-xs font-bold">
        <span>{freeDeliveryCopy(subtotal, freeAbovePaise)}</span>
        <span className="text-turmeric tabular-nums">{progress}%</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-card/20">
        <div className="h-full rounded-full bg-turmeric transition-all duration-300" style={{ width: `${progress}%` }} />
      </div>
    </div>
  )
}

function CartLine({
  item,
  decreaseLabel,
  increaseLabel,
  onQuantity,
}: {
  item: CartItem
  decreaseLabel: string
  increaseLabel: string
  onQuantity: (quantity: number) => void
}) {
  return (
    <article className="flex items-center justify-between gap-3 rounded-2xl border-2 border-border bg-card p-3.5">
      <div className="flex min-w-0 items-center gap-3">
        <img
          src={item.imagePath || "/catalogue/nethili-karuvadu.jpg"}
          alt=""
          className="aspect-[4/5] w-16 shrink-0 rounded-xl border border-border object-cover"
        />
        <div className="min-w-0">
          <h2 className="font-heading text-sm leading-snug font-bold text-ink">{item.name}</h2>
          <p className="mt-0.5 text-[11px] text-muted-foreground">{item.sizeLabel}</p>
          <div className="mt-1 flex items-center gap-3">
            <span className="text-sm font-bold text-ink tabular-nums">{formatRupees(item.pricePaise * item.quantity)}</span>
            <button
              type="button"
              className="inline-flex min-h-11 items-center px-1 text-[11px] font-bold text-muted-foreground underline"
              onClick={() => onQuantity(0)}
            >
              Remove
            </button>
          </div>
        </div>
      </div>
      <div className="flex shrink-0 items-center overflow-hidden rounded-full border-2 border-ink bg-secondary">
        <button type="button" className="min-h-11 min-w-11 font-bold text-ink" aria-label={decreaseLabel} onClick={() => onQuantity(item.quantity - 1)}>−</button>
        <span className="min-w-6 text-center text-xs font-bold text-ink tabular-nums">{item.quantity}</span>
        <button type="button" className="min-h-11 min-w-11 font-bold text-ink" aria-label={increaseLabel} onClick={() => onQuantity(item.quantity + 1)}>+</button>
      </div>
    </article>
  )
}

function CartUpsells({
  locale,
  copy,
  products,
}: {
  locale: "en" | "ta"
  copy: StoreCopy
  products: ProductCard[]
}) {
  const cart = useCart()
  return (
    <section className="flex flex-col gap-2.5 lg:col-start-1 lg:row-start-2">
      <h2 className="font-heading text-base font-bold text-ink">Add before checkout</h2>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {products.map((product) => {
          const variant = product.variants.find((item) => item.sellable > 0)
          if (!variant) return null
          return (
            <div key={product.id} className="flex items-center justify-between gap-2 rounded-xl border border-border bg-card p-3">
              <div className="min-w-0">
                <Link href={`/${locale}/products/${product.slug}`} className="block truncate text-xs font-bold text-ink">
                  {product.name}
                </Link>
                <p className="text-[11px] text-muted-foreground tabular-nums">
                  {variant.sizeLabel} · {formatRupees(variant.pricePaise)}
                </p>
              </div>
              <button
                type="button"
                className="min-h-11 shrink-0 rounded-full border border-ink bg-secondary px-3.5 text-xs font-bold text-ink"
                onClick={() => cart.add({
                  key: `variant-${variant.id}`,
                  name: product.name,
                  sizeLabel: variant.sizeLabel,
                  pricePaise: variant.pricePaise,
                  imagePath: product.imagePath,
                }, 1)}
              >
                + {copy.text["home.add"]}
              </button>
            </div>
          )
        })}
      </div>
    </section>
  )
}

function PackingNote() {
  const [note, setNote] = useState("")
  const [ready, setReady] = useState(false)

  useEffect(() => {
    setNote(window.sessionStorage.getItem(packingNoteKey) ?? "")
    setReady(true)
  }, [])

  useEffect(() => {
    if (ready) window.sessionStorage.setItem(packingNoteKey, note)
  }, [note, ready])

  return (
    <div className="border-t border-border pt-3">
      <label htmlFor="packing-note" className="mb-1.5 block text-xs font-bold text-ink">
        Packing note (optional)
      </label>
      <input
        id="packing-note"
        type="text"
        maxLength={300}
        value={note}
        onChange={(event) => setNote(event.target.value)}
        placeholder="e.g. Pack nethili in two pouches"
        className="min-h-11 w-full rounded-xl border border-border bg-background px-3.5 py-2 text-xs text-ink placeholder:text-muted-foreground"
      />
    </div>
  )
}

function BillSummary({
  subtotal,
  freeAbovePaise,
  deliveryChargePaise,
  delivery,
  estimate,
}: {
  subtotal: number
  freeAbovePaise: number
  deliveryChargePaise: number | null
  delivery: number | null
  estimate: number
}) {
  return (
    <section className="flex flex-col gap-2 rounded-2xl border-2 border-border bg-card p-4 text-xs">
      <h2 className="mb-1 font-heading text-base font-bold text-ink">Bill summary</h2>
      <div className="flex justify-between text-muted-foreground">
        <span>Item total</span>
        <span className="font-bold text-ink tabular-nums">{formatRupees(subtotal)}</span>
      </div>
      <div className="flex items-baseline justify-between text-muted-foreground">
        <span>Delivery</span>
        <span className="text-right">
          {delivery == null ? (
            <span className="font-bold text-ink">Calculated at checkout</span>
          ) : freeAbovePaise > 0 && subtotal > 0 && subtotal >= freeAbovePaise ? (
            <span className="font-bold text-ink">Free</span>
          ) : (
            <>
              <span className="font-bold text-ink tabular-nums">{formatRupees(delivery)}</span>
              {freeAbovePaise > 0 ? (
                <span className="block text-[10px] text-muted-foreground">Free at {formatRupees(freeAbovePaise)}+</span>
              ) : null}
            </>
          )}
        </span>
      </div>
      <div className="mt-1 flex justify-between border-t border-border pt-2.5 text-sm font-bold text-ink">
        <span>Total estimate</span>
        <span className="tabular-nums">{formatRupees(estimate)}</span>
      </div>
      {deliveryChargePaise == null ? (
        <p className="text-[11px] text-muted-foreground">Checkout adds the delivery charge for your locality.</p>
      ) : null}
    </section>
  )
}

function deliveryAmountPaise(subtotal: number, freeAbovePaise: number, deliveryChargePaise: number | null) {
  if (deliveryChargePaise == null) return null
  if (freeAbovePaise > 0 && subtotal > 0 && subtotal >= freeAbovePaise) return 0
  return deliveryChargePaise
}

function freeDeliveryProgress(subtotal: number, freeAbovePaise: number) {
  if (freeAbovePaise <= 0) return subtotal > 0 ? 100 : 0
  return Math.min(100, Math.round((subtotal / freeAbovePaise) * 100))
}

function freeDeliveryCopy(subtotal: number, freeAbovePaise: number) {
  if (freeAbovePaise <= 0 || (subtotal > 0 && subtotal >= freeAbovePaise)) return "Free delivery unlocked!"
  return `Add ${formatRupees(freeAbovePaise - subtotal)} more for free delivery`
}

function labelOr(value: string | undefined, fallback: string) {
  return value && value !== "nav.decrease" && value !== "nav.increase" ? value : fallback
}
