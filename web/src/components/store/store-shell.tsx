"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useEffect, useState } from "react"
import { MapPinIcon, ShoppingCartIcon, XIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { deliveryIsFree } from "@/lib/deliveryAmount"
import { formatRupees } from "@/lib/money"
import type { StoreCopy } from "@/server/catalogue"
import { cartSubtotalPaise } from "./cart-view"
import { useCart } from "./cart-context"
import {
  DELIVERY_AREA_EVENT,
  PinCheck,
  buildUnservedHelp,
  readSavedDeliveryArea,
  type DeliveryArea,
} from "./pin-check"

const tagline = {
  en: "Kanyakumari Shop & Online · Est. 1998",
  ta: "கன்னியாகுமரி கடை & ஆன்லைன் · 1998 முதல்",
} as const

const sampleAreas = ["Nagercoil", "Marthandam", "Thuckalay", "Colachel", "Suchindram"]

const footerLinks = [
  ["footer.home", ""],
  ["footer.delivery", "/policies#delivery"],
  ["footer.contact", "/policies#contact"],
  ["footer.faq", "/policies#faq"],
  ["footer.refund", "/policies#refund"],
  ["footer.privacy", "/policies#privacy"],
  ["footer.terms", "/policies#terms"],
] as const

export function StoreShell({
  locale,
  copy,
  areas,
  freeAbovePaise,
  hasLocalZone,
  children,
}: {
  locale: "en" | "ta"
  copy: StoreCopy
  areas: string[]
  freeAbovePaise: number
  hasLocalZone: boolean
  children: React.ReactNode
}) {
  const cart = useCart()
  const pathname = usePathname()
  const hideShellCartBar =
    pathname === `/${locale}/cart` ||
    pathname === `/${locale}/checkout` ||
    pathname.startsWith(`/${locale}/orders`) ||
    pathname.startsWith(`/${locale}/products/`)
  const [barSpace, setBarSpace] = useState("0px")
  const [pinOpen, setPinOpen] = useState(false)
  const [confirmedArea, setConfirmedArea] = useState<DeliveryArea | null>(null)
  const tickerAreas = areas.length > 0 ? areas : sampleAreas
  const subtotal = cartSubtotalPaise(cart.items)
  const activeFreeAbovePaise =
    confirmedArea?.mode === "local"
      ? (confirmedArea.freeAbovePaise ?? freeAbovePaise)
      : copy.courierEnabled
        ? copy.courierFreeAbovePaise
        : freeAbovePaise
  // The layout fallback is also ₹0 when no zone exists, so only trust a ₹0 threshold from a known source.
  const hasKnownFreeAbove =
    hasLocalZone ||
    (confirmedArea?.mode === "local" ? confirmedArea.freeAbovePaise != null : copy.courierEnabled)

  useEffect(() => {
    setConfirmedArea(readSavedDeliveryArea())
    const onAreaChanged = (event: Event) => {
      const next = (event as CustomEvent<DeliveryArea | null>).detail ?? null
      setConfirmedArea(next)
    }
    window.addEventListener(DELIVERY_AREA_EVENT, onAreaChanged)
    return () => window.removeEventListener(DELIVERY_AREA_EVENT, onAreaChanged)
  }, [])

  useEffect(() => {
    if (!pinOpen) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPinOpen(false)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [pinOpen])

  useEffect(() => {
    const bar = document.getElementById("cart-bar")
    if (!bar) {
      setBarSpace("0px")
      return
    }
    const apply = () => setBarSpace(`${bar.offsetHeight}px`)
    apply()
    const observer = new ResizeObserver(apply)
    observer.observe(bar)
    return () => observer.disconnect()
  }, [cart.count, locale, pathname])

  useEffect(() => {
    document.documentElement.style.scrollPaddingBottom = barSpace
    document.documentElement.style.setProperty("--cart-bar", barSpace)
    return () => {
      document.documentElement.style.scrollPaddingBottom = ""
      document.documentElement.style.removeProperty("--cart-bar")
    }
  }, [barSpace])

  return (
    <div lang={locale} data-cart={cart.count > 0 ? "open" : "closed"}>
      {pinOpen ? (
        <button
          type="button"
          aria-label="Close delivery PIN panel"
          onClick={() => setPinOpen(false)}
          className="fixed inset-0 z-30 bg-ink/25"
        />
      ) : null}

      <header className="sticky top-0 z-40 border-b border-border bg-background">
        <div className="relative mx-auto flex max-w-7xl items-center justify-between gap-1.5 px-3 py-2.5 sm:gap-2 sm:px-4 md:gap-3 md:px-6">
          <Link href={`/${locale}`} className="flex min-h-11 min-w-0 flex-1 items-center gap-1.5 sm:gap-2.5 md:gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full border-2 border-ink bg-secondary sm:size-11" aria-hidden="true">
              <svg className="size-4 text-ink sm:size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M2 12s4-6 11-6c4 0 7 3 9 6-2 3-5 6-9 6-7 0-11-6-11-6z" />
                <circle cx="16" cy="11" r="1.2" fill="currentColor" />
              </svg>
            </span>
            <span className="min-w-0 leading-tight">
              <span className="block truncate font-heading text-sm font-bold text-ink sm:text-base md:text-lg">{copy.brandName}</span>
              <span className="hidden truncate text-[11px] text-muted-foreground sm:block md:text-xs">{tagline.en}</span>
            </span>
          </Link>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              aria-expanded={pinOpen}
              aria-controls="header-pin-popover"
              onClick={() => setPinOpen((open) => !open)}
              className={confirmedArea
                ? "flex min-h-11 max-w-[115px] items-center gap-1 rounded-full border border-ink bg-secondary px-2.5 text-xs font-bold text-ink transition-colors sm:max-w-[220px] sm:gap-1.5 sm:px-3"
                : "flex min-h-11 items-center gap-1 rounded-full border border-border bg-card px-2.5 text-xs font-bold text-ink transition-colors hover:border-ink sm:gap-1.5 sm:px-3"}
            >
              <MapPinIcon className="size-3.5 shrink-0 text-ink sm:size-4" aria-hidden="true" />
              {confirmedArea ? (
                <span className="truncate">
                  {confirmedArea.mode === "courier"
                    ? `Courier · ${confirmedArea.pin}`
                    : `${confirmedArea.locality} · ${confirmedArea.pin}`}
                </span>
              ) : (
                <>
                  <span className="sm:hidden">PIN</span>
                  <span className="hidden sm:inline">Check PIN</span>
                </>
              )}
            </button>

            <Link
              href={`/${locale}/cart`}
              aria-label={
                cart.count > 0
                  ? `${copy.text["nav.cart"]}: ${cart.count} ${copy.text["nav.items"]}, ${formatRupees(subtotal)}`
                  : copy.text["nav.cart"]
              }
              className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1.5 transition-colors hover:border-ink sm:gap-2.5 sm:px-3"
            >
              <span className="relative flex shrink-0 items-center justify-center">
                <ShoppingCartIcon className="size-4 text-ink sm:size-5" aria-hidden="true" />
                <span className="absolute -top-2 -right-2 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-ink px-1 text-[10px] font-bold text-card tabular-nums">
                  {cart.count}
                </span>
              </span>
              <span className="text-xs font-bold text-ink tabular-nums">{formatRupees(subtotal)}</span>
            </Link>
          </div>

          <div
            id="header-pin-popover"
            aria-label={copy.text["home.deliveryStrip"]}
            className={pinOpen
              ? "absolute top-full right-4 left-4 z-50 mt-2 rounded-2xl border-2 border-ink/15 bg-background p-4 shadow-xl md:left-auto md:right-6 md:w-96"
              : "hidden"}
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-ink">Check delivery PIN</p>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setPinOpen(false)}
                className="flex size-11 items-center justify-center rounded-full border border-border bg-card text-ink hover:border-ink"
              >
                <XIcon className="size-4" aria-hidden="true" />
              </button>
            </div>
            <PinCheck
              tone="header"
              label={copy.text["home.pinLabel"]}
              action={copy.text["home.pinCheck"]}
              choose={copy.text["home.pinChoose"]}
              yes={copy.text["home.pinYes"]}
              no={copy.text["home.pinNo"]}
              localityNo={copy.text["home.pinLocalityNo"]}
              freeDeliveryLabel={
                activeFreeAbovePaise > 0
                  ? `${copy.text["home.freeAbove"]} ${formatRupees(activeFreeAbovePaise)}`
                  : undefined
              }
              onConfirmed={setConfirmedArea}
              unservedHelp={buildUnservedHelp(copy)}
            />
          </div>
        </div>
      </header>

      <div className="area-ticker overflow-hidden border-b border-border bg-muted/80 py-2" aria-label="Delivery areas">
        <div className="area-ticker-track flex items-center gap-8 px-4">
          {[...tickerAreas, ...tickerAreas].map((area, index) => (
            <span key={`${area}-${index}`} className="inline-flex shrink-0 items-center gap-2 text-xs font-semibold text-ink">
              <span className="size-1.5 rounded-full bg-turmeric" aria-hidden="true" />
              {area}
            </span>
          ))}
        </div>
      </div>

      {children}

      <footer id="site-footer" className="mt-auto border-t border-border bg-muted/60 text-muted-foreground" style={{ paddingBottom: barSpace }}>
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-8 text-xs md:px-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:justify-between">
            <div>
              <p className="text-sm font-bold text-ink">{copy.brandName}</p>
              <p className="mt-1">{copy.address}</p>
              <p className="mt-0.5">{copy.orderHours}</p>
            </div>
            <div className="sm:text-right">
              <p className="text-sm font-bold text-ink">{copy.phoneDisplay}</p>
              <p className="mt-1">{copy.fssai}</p>
            </div>
          </div>
          <nav className="flex flex-wrap gap-x-4 gap-y-1 border-t border-border pt-4 text-sm">
            {footerLinks.map(([key, hash]) => (
              <Link key={key} href={`/${locale}${hash}`} className="inline-flex min-h-11 items-center font-semibold text-ink underline">
                {copy.text[key]}
              </Link>
            ))}
          </nav>
        </div>
      </footer>

      {cart.count > 0 && !hideShellCartBar ? (
        <div id="cart-bar" data-surface="ink" className="fixed inset-x-0 bottom-0 z-40 border-t-2 border-turmeric bg-ink pb-[env(safe-area-inset-bottom)] text-card md:hidden">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3">
            <div className="min-w-0">
              <p className="text-sm font-bold tabular-nums">{formatRupees(subtotal)}</p>
              <p className="truncate text-[11px] text-turmeric">
                {activeFreeAbovePaise > 0 && subtotal < activeFreeAbovePaise
                  ? `Add ${formatRupees(activeFreeAbovePaise - subtotal)} for free delivery`
                  : (activeFreeAbovePaise > 0 || hasKnownFreeAbove) && deliveryIsFree(subtotal, activeFreeAbovePaise)
                    ? "Free delivery unlocked!"
                    : `${cart.count} ${copy.text["nav.items"]}`}
              </p>
            </div>
            <Button className="h-auto min-h-11 rounded-full bg-turmeric px-5 text-xs font-bold text-ink hover:bg-turmeric/90" asChild>
              <Link href={`/${locale}/cart`}>{copy.text["nav.viewCart"]}</Link>
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  )
}
