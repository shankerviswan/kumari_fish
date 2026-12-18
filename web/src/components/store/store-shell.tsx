"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useEffect, useState } from "react"
import { ShoppingCartIcon } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { formatRupees } from "@/lib/money"
import type { StoreCopy } from "@/server/catalogue"
import { cartSubtotalPaise } from "./cart-view"
import { useCart } from "./cart-context"
import { PinCheck } from "./pin-check"

const tagline = {
  en: "Kanyakumari Shop & Online · Est. 1998",
  ta: "கன்னியாகுமரி கடை & ஆன்லைன் · 1998 முதல்",
} as const

const sampleAreas = ["Nagercoil", "Marthandam", "Thuckalay", "Colachel", "Suchindram"]

const footerLinks = [
  ["footer.home", ""],
  ["footer.delivery", "#delivery"],
  ["footer.contact", "#delivery"],
  ["footer.faq", "#pack"],
  ["footer.refund", "#delivery"],
  ["footer.privacy", "#delivery"],
  ["footer.terms", "#delivery"],
] as const

export function StoreShell({
  locale,
  copy,
  areas,
  freeAbovePaise,
  children,
}: {
  locale: "en" | "ta"
  copy: StoreCopy
  areas: string[]
  freeAbovePaise: number
  children: React.ReactNode
}) {
  const cart = useCart()
  const pathname = usePathname()
  const hideShellCartBar =
    pathname === `/${locale}/cart` ||
    pathname === `/${locale}/checkout` ||
    pathname.startsWith(`/${locale}/orders`)
  const [barSpace, setBarSpace] = useState("0px")
  const tickerAreas = areas.length > 0 ? areas : sampleAreas
  const subtotal = cartSubtotalPaise(cart.items)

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
      <header className="sticky top-0 z-30 border-b border-border bg-background/95">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-2 md:px-6">
          <Link href={`/${locale}`} className="flex min-h-11 min-w-0 flex-1 items-center gap-3">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-full border-2 border-ink bg-secondary" aria-hidden="true">
              <svg className="size-5 text-ink" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M2 12s4-6 11-6c4 0 7 3 9 6-2 3-5 6-9 6-7 0-11-6-11-6z" />
                <circle cx="16" cy="11" r="1.2" fill="currentColor" />
              </svg>
            </span>
            <span className="min-w-0 leading-tight">
              <span className="block font-heading text-base font-bold text-ink md:text-lg">{copy.brandName}</span>
              <span className="block text-[11px] text-muted-foreground md:text-xs">{tagline.en}</span>
            </span>
          </Link>
          <Button variant="outline" className="min-h-11 min-w-11 border-ink/20 bg-card text-ink" asChild>
            <Link
              href={`/${locale}/cart`}
              aria-label={cart.count > 0 ? `${copy.text["nav.cart"]} ${cart.count}` : copy.text["nav.cart"]}
            >
              <ShoppingCartIcon data-icon="inline-start" />
              <span className="hidden sm:inline">{copy.text["nav.cart"]}</span>
              {cart.count > 0 ? <Badge variant="secondary">{cart.count}</Badge> : null}
            </Link>
          </Button>
        </div>
      </header>

      <section data-surface="ink" aria-label={copy.text["home.deliveryStrip"]} className="bg-ink text-card">
        <div className="mx-auto max-w-6xl px-4 py-2.5 md:px-6">
          <PinCheck
            tone="strip"
            label={copy.text["home.pinLabel"]}
            action={copy.text["home.pinCheck"]}
            choose={copy.text["home.pinChoose"]}
            yes={copy.text["home.pinYes"]}
            no={copy.text["home.pinNo"]}
            localityNo={copy.text["home.pinLocalityNo"]}
            freeDeliveryLabel={`${copy.text["home.freeAbove"]} ${formatRupees(freeAbovePaise)}`}
          />
        </div>
      </section>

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
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-xs md:px-6">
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
        <div id="cart-bar" data-surface="ink" className="fixed inset-x-0 bottom-0 z-40 border-t-2 border-turmeric bg-ink pb-[env(safe-area-inset-bottom)] text-card">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
            <div className="min-w-0">
              <p className="text-sm font-bold tabular-nums">{formatRupees(subtotal)}</p>
              <p className="truncate text-[11px] text-turmeric">
                {freeAbovePaise > 0 && subtotal < freeAbovePaise
                  ? `Add ${formatRupees(freeAbovePaise - subtotal)} for free delivery`
                  : subtotal > 0 && subtotal >= freeAbovePaise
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
