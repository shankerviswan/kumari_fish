"use client"

import Link from "next/link"
import { useState } from "react"
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { formatRupees } from "@/lib/money"
import type { ProductDetail, StoreCopy } from "@/server/catalogue"
import { useCart } from "./cart-context"
import { PinCheck } from "./pin-check"

export function ProductView({
  locale,
  copy,
  product,
}: {
  locale: "en" | "ta"
  copy: StoreCopy
  product: ProductDetail
}) {
  const cart = useCart()
  const text = copy.text
  const first = product.variants.find((variant) => variant.sellable > 0) ?? product.variants[0]
  const [variantId, setVariantId] = useState(String(first?.id ?? ""))
  const [quantity, setQuantity] = useState(1)
  const variant = product.variants.find((item) => String(item.id) === variantId) ?? first
  const soldOut = !variant || variant.sellable <= 0
  const cutoff = product.cutoffAt
    ? new Intl.DateTimeFormat(locale === "ta" ? "ta-IN" : "en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(product.cutoffAt))
    : ""
  const sections = [
    [text["product.ingredients"], product.ingredients],
    [text["product.salt"], product.saltNote],
    [text["product.shelf"], product.shelfLife],
    [text["product.prepare"], product.howToPrepare],
    [text["product.packing"], product.packingNotes],
  ].filter((section): section is [string, string] => Boolean(section[1]))

  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-6">
      <Link href={`/${locale}#${product.categorySlug}`} className="text-sm text-primary">{text["product.back"]}</Link>
      <div className="grid gap-6 md:grid-cols-2 [&>*]:min-w-0">
        <img src={product.imagePath ?? "/catalogue/nethili.svg"} alt="" className="aspect-square w-full max-w-full rounded-2xl object-cover" />
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-3xl text-balance text-ink">{product.name}</h1>
            {product.label ? <Badge variant="outline" className="h-auto whitespace-normal">{product.label}</Badge> : null}
          </div>
          {product.summary ? <p className="text-muted-foreground">{product.summary}</p> : null}
          <div className="flex flex-col gap-2">
            <p className="text-sm">{text["product.packSize"]}</p>
            <ToggleGroup
              type="single"
              value={variantId}
              onValueChange={(value) => { if (value) setVariantId(value) }}
              variant="outline"
              className="flex-wrap justify-start"
            >
              {product.variants.map((item) => (
                <ToggleGroupItem key={item.id} value={String(item.id)} disabled={item.sellable <= 0} className="min-h-11">
                  {item.sizeLabel} {formatRupees(item.pricePaise)}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
          <p>{soldOut ? text["home.outOfStock"] : text["product.inStock"]}</p>
          {cutoff ? <p className="text-sm text-muted-foreground">{text["product.cutoff"]} {cutoff}</p> : null}
          <div className="flex flex-col gap-2">
            <p className="text-sm">{text["product.deliverQuestion"]}</p>
            <PinCheck
              label={text["home.pinLabel"]}
              action={text["home.pinCheck"]}
              choose={text["home.pinChoose"]}
              yes={text["home.pinYes"]}
              no={text["home.pinNo"]}
              localityNo={text["home.pinLocalityNo"]}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" className="size-11" onClick={() => setQuantity((value) => Math.max(1, value - 1))}>-</Button>
            <span>{quantity}</span>
            <Button variant="outline" className="size-11" onClick={() => setQuantity((value) => value + 1)}>+</Button>
            <Button
              className="min-h-12 h-auto flex-1 whitespace-normal"
              disabled={soldOut || !variant}
              onClick={() => {
                if (!variant || soldOut) return
                cart.add({ key: `variant-${variant.id}`, name: product.name, sizeLabel: variant.sizeLabel }, quantity)
              }}
            >
              {soldOut ? text["home.outOfStock"] : `${text["product.add"]} ${variant ? formatRupees(variant.pricePaise * quantity) : ""}`}
            </Button>
          </div>
          <Button asChild variant="secondary" className="min-h-12 h-auto whitespace-normal bg-whatsapp text-ink hover:bg-whatsapp/90">
            <a href={`https://wa.me/${copy.whatsappE164}`} target="_blank" rel="noreferrer">{text["product.whatsapp"]}</a>
          </Button>
        </div>
      </div>
      <Accordion type="multiple" className="rounded-2xl bg-card px-4 ring-1 ring-foreground/10">
        {sections.map(([title, body]) => (
          <AccordionItem key={title} value={title}>
            <AccordionTrigger className="min-h-12 text-left">{title}</AccordionTrigger>
            <AccordionContent>{body}</AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </main>
  )
}
