"use client"

import Link from "next/link"
import { useState } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { formatRupees } from "@/lib/money"
import type { ComboCard, ProductCard, StoreCopy } from "@/server/catalogue"
import { useCart } from "./cart-context"
import { PinCheck } from "./pin-check"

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
  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-6">
      <section className="grid gap-4 rounded-2xl bg-card p-4 ring-1 ring-foreground/10 md:grid-cols-2 md:p-6">
        <div className="flex flex-col items-start gap-4">
          <h1 className="text-3xl leading-tight text-ink md:text-4xl">{text["home.heroTitle"]}</h1>
          <p className="text-muted-foreground">{text["home.heroBody"]}</p>
          <Button asChild className="min-h-12">
            <a href="#products">{text["home.shopNow"]}</a>
          </Button>
        </div>
        <img src="/catalogue/coast.svg" alt="" className="aspect-[4/3] w-full rounded-2xl object-cover" />
      </section>
      <nav className="grid gap-3 sm:grid-cols-2">
        <a href="#karuvadu" className="rounded-2xl bg-card p-4 ring-1 ring-foreground/10">Karuvadu</a>
        <a href="#oorugai" className="rounded-2xl bg-card p-4 ring-1 ring-foreground/10">Fish Oorugai</a>
      </nav>
      <section id="products" className="flex flex-col gap-4">
        <div>
          <h2 className="text-2xl text-ink">{text["home.productsTitle"]}</h2>
          <p className="text-sm text-muted-foreground">{text["home.productsNote"]}</p>
        </div>
        <div id="karuvadu" className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {products.filter((product) => product.categorySlug === "karuvadu").map((product) => (
            <ProductCardView key={product.id} locale={locale} copy={copy} product={product} />
          ))}
        </div>
        <div id="oorugai" className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {products.filter((product) => product.categorySlug === "oorugai").map((product) => (
            <ProductCardView key={product.id} locale={locale} copy={copy} product={product} />
          ))}
        </div>
      </section>
      <section id="combos" className="flex flex-col gap-4">
        <div>
          <h2 className="text-2xl text-ink">{text["home.combosTitle"]}</h2>
          <p className="text-sm text-muted-foreground">{text["home.combosNote"]}</p>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {combos.map((combo) => (
            <ComboCardView key={combo.id} copy={copy} combo={combo} />
          ))}
        </div>
      </section>
      <section className="grid gap-4 md:grid-cols-2">
        <Card id="pack">
          <CardHeader>
            <CardTitle>{text["home.packTitle"]}</CardTitle>
          </CardHeader>
          <CardContent>
            <ol className="flex list-decimal flex-col gap-2 pl-5">
              <li>{text["home.pack1"]}</li>
              <li>{text["home.pack2"]}</li>
              <li>{text["home.pack3"]}</li>
            </ol>
          </CardContent>
        </Card>
        <Card id="delivery">
          <CardHeader>
            <CardTitle>{text["home.deliveryTitle"]}</CardTitle>
            <p className="text-sm text-muted-foreground">{text["home.freeAbove"]} {formatRupees(freeAbovePaise)}</p>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <PinCheck
              label={text["home.pinLabel"]}
              action={text["home.pinCheck"]}
              choose={text["home.pinChoose"]}
              yes={text["home.pinYes"]}
              no={text["home.pinNo"]}
              localityNo={text["home.pinLocalityNo"]}
            />
            <Button asChild className="min-h-12 h-auto whitespace-normal bg-whatsapp text-ink hover:bg-whatsapp/90">
              <a href={`https://wa.me/${copy.whatsappE164}`} target="_blank" rel="noreferrer">{text["home.whatsapp"]}</a>
            </Button>
          </CardContent>
        </Card>
      </section>
    </main>
  )
}

function ProductCardView({ locale, copy, product }: { locale: "en" | "ta"; copy: StoreCopy; product: ProductCard }) {
  const cart = useCart()
  const first = product.variants.find((variant) => variant.sellable > 0) ?? product.variants[0]
  const [variantId, setVariantId] = useState(String(first?.id ?? ""))
  const [quantity, setQuantity] = useState(1)
  const variant = product.variants.find((item) => String(item.id) === variantId) ?? first
  const soldOut = !variant || variant.sellable <= 0
  return (
    <Card>
      <img src={product.imagePath ?? "/catalogue/nethili.svg"} alt="" className="aspect-[4/3] w-full object-cover" />
      <CardHeader>
        <CardTitle className="text-balance">{product.name}</CardTitle>
        {product.label ? <Badge variant="outline" className="h-auto whitespace-normal">{product.label}</Badge> : null}
        <Link href={`/${locale}/products/${product.slug}`} className="text-sm text-primary">{copy.text["home.viewDetails"]}</Link>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {variant ? (
          <ToggleGroup
            type="single"
            value={variantId}
            onValueChange={(value) => { if (value) setVariantId(value) }}
            variant="outline"
            spacing={2}
            className="flex-wrap justify-start"
          >
            {product.variants.map((item) => (
              <ToggleGroupItem key={item.id} value={String(item.id)} disabled={item.sellable <= 0} className="min-h-11">
                {item.sizeLabel}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        ) : null}
        <p>{variant ? `${formatRupees(variant.pricePaise)} ${copy.text["home.forSize"]} ${variant.sizeLabel}` : copy.text["home.outOfStock"]}</p>
      </CardContent>
      <CardFooter className="flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <Button variant="outline" className="size-11" onClick={() => setQuantity((value) => Math.max(1, value - 1))}>-</Button>
          <span>{quantity}</span>
          <Button variant="outline" className="size-11" onClick={() => setQuantity((value) => value + 1)}>+</Button>
        </div>
        <Button
          className="min-h-12 flex-1"
          disabled={soldOut}
          onClick={() => {
            if (!variant || soldOut) return
            cart.add({ key: `variant-${variant.id}`, name: product.name, sizeLabel: variant.sizeLabel }, quantity)
          }}
        >
          {soldOut ? copy.text["home.outOfStock"] : copy.text["home.add"]}
        </Button>
      </CardFooter>
    </Card>
  )
}

function ComboCardView({ copy, combo }: { copy: StoreCopy; combo: ComboCard }) {
  const cart = useCart()
  const saving = combo.componentValuePaise - combo.pricePaise
  return (
    <Card>
      <img src={combo.imagePath ?? "/catalogue/combo.svg"} alt="" className="aspect-[4/3] w-full object-cover" />
      <CardHeader>
        <CardTitle className="text-balance">{combo.name}</CardTitle>
        {combo.summary ? <p className="text-sm text-muted-foreground">{combo.summary}</p> : null}
      </CardHeader>
      <CardContent className="flex flex-col gap-1">
        <p>{formatRupees(combo.pricePaise)}</p>
        {saving > 0 ? <p className="text-sm text-muted-foreground">{copy.text["home.youSave"]} {formatRupees(saving)}</p> : null}
      </CardContent>
      <CardFooter>
        <Button
          className="min-h-12 w-full"
          disabled={!combo.available}
          onClick={() => cart.add({ key: `combo-${combo.id}`, name: combo.name, sizeLabel: combo.summary ?? "" }, 1)}
        >
          {combo.available ? copy.text["home.add"] : copy.text["home.outOfStock"]}
        </Button>
      </CardFooter>
    </Card>
  )
}
