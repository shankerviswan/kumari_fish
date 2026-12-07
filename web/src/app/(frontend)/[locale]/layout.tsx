import { notFound } from "next/navigation"
import { CartProvider } from "@/components/store/cart-context"
import { StoreShell } from "@/components/store/store-shell"
import { loadStore, type Locale } from "@/server/catalogue"

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  if (locale !== "en" && locale !== "ta") notFound()
  const copy = await loadStore(locale as Locale)
  return (
    <CartProvider>
      <StoreShell locale={locale} copy={copy}>{children}</StoreShell>
    </CartProvider>
  )
}
