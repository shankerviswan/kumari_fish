"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useEffect } from "react"
import { ShoppingCartIcon } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Separator } from "@/components/ui/separator"
import type { StoreCopy } from "@/server/catalogue"
import { useCart } from "./cart-context"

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
  children,
}: {
  locale: "en" | "ta"
  copy: StoreCopy
  children: React.ReactNode
}) {
  const cart = useCart()
  const pathname = usePathname()
  const other = locale === "en" ? "ta" : "en"
  const switched = pathname.replace(/^\/(en|ta)/, `/${other}`)
  const barSpace = cart.count > 0 ? "calc(4.75rem + env(safe-area-inset-bottom))" : "0px"
  useEffect(() => {
    document.documentElement.style.scrollPaddingBottom = barSpace
    return () => {
      document.documentElement.style.scrollPaddingBottom = ""
    }
  }, [barSpace])

  return (
    <div
      lang={locale}
      data-cart={cart.count > 0 ? "open" : "closed"}
      className={locale === "ta" ? "font-[family-name:var(--font-tamil)]" : undefined}
      style={{ paddingBottom: barSpace }}
    >
      <header className="bg-ink text-background">
        <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-3">
          <Link href={`/${locale}`} className="min-w-0 flex-1 leading-tight">
            <span className="block text-base font-semibold">{copy.brandName}</span>
            <span className="block text-xs text-background/80">Fish Market</span>
          </Link>
          <nav className="hidden items-center gap-4 text-sm md:flex">
            <Link href={`/${locale}#karuvadu`}>Karuvadu</Link>
            <Link href={`/${locale}#oorugai`}>Fish Oorugai</Link>
            <Link href={`/${locale}#combos`}>Combos</Link>
          </nav>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" className="min-h-11 border-background/30 bg-transparent text-background">
                {locale === "en" ? "EN" : "தமிழ்"}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuGroup>
                <DropdownMenuItem asChild>
                  <Link href={switched}>{other === "en" ? "English" : "தமிழ்"}</Link>
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button
            variant="outline"
            className="min-h-11 border-background/30 bg-transparent text-background"
            aria-label={cart.count > 0 ? `${copy.text["nav.cart"]} ${cart.count}` : copy.text["nav.cart"]}
            onClick={() => cart.setOpen(true)}
          >
            <ShoppingCartIcon data-icon="inline-start" />
            <span className="hidden sm:inline">{copy.text["nav.cart"]}</span>
            {cart.count > 0 ? <Badge variant="secondary">{cart.count}</Badge> : null}
          </Button>
        </div>
      </header>
      <div className="bg-ink text-background">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-2 text-sm">
          <p>{copy.text["home.deliveryStrip"]}</p>
          <a href="#delivery" className="underline">{copy.text["home.checkArea"]}</a>
        </div>
      </div>
      {children}
      <footer id="site-footer" className="bg-ink text-background">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-8">
          <div className="flex flex-col gap-4 md:flex-row md:justify-between">
            <div className="flex flex-col gap-1">
              <p className="font-semibold">{copy.brandName}</p>
              <p className="text-sm text-background/80">{copy.address}</p>
            </div>
            <div className="flex flex-col gap-1 text-sm">
              <p>{copy.phoneDisplay}</p>
              <p>{copy.orderHours}</p>
            </div>
          </div>
          <Separator className="bg-background/20" />
          <nav className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
            {footerLinks.map(([key, hash]) => (
              <Link key={key} href={`/${locale}${hash}`} className="min-h-11 inline-flex items-center">
                {copy.text[key]}
              </Link>
            ))}
          </nav>
          <p className="text-xs text-background/70">{copy.fssai}</p>
        </div>
      </footer>
      {cart.count > 0 ? (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-background/20 bg-ink text-background pb-[env(safe-area-inset-bottom)]">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
            <p className="text-sm">
              {cart.count} {copy.text["nav.items"]}
            </p>
            <Button className="min-h-12" onClick={() => cart.setOpen(true)}>
              {copy.text["nav.viewCart"]}
            </Button>
          </div>
        </div>
      ) : null}
      <Dialog open={cart.open} onOpenChange={cart.setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{copy.text["nav.cart"]}</DialogTitle>
            <DialogDescription>{copy.text["nav.items"]}</DialogDescription>
          </DialogHeader>
          <ul className="flex flex-col gap-3">
            {cart.items.map((item) => (
              <li key={item.key} className="flex items-center justify-between gap-3">
                <span className="min-w-0">
                  <span className="block font-medium">{item.name}</span>
                  <span className="block text-sm text-muted-foreground">{item.sizeLabel}</span>
                </span>
                <span className="flex items-center gap-2">
                  <Button variant="outline" className="size-11" onClick={() => cart.setQuantity(item.key, item.quantity - 1)}>-</Button>
                  <span>{item.quantity}</span>
                  <Button variant="outline" className="size-11" onClick={() => cart.setQuantity(item.key, item.quantity + 1)}>+</Button>
                </span>
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>
    </div>
  )
}
