import { notFound } from "next/navigation"
import { CartProvider } from "@/components/store/cart-context"
import { StoreShell } from "@/components/store/store-shell"
import { loadStore, type Locale } from "@/server/catalogue"
import { getPool } from "@/server/db"

export const dynamic = "force-dynamic"

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  if (locale !== "en" && locale !== "ta") notFound()
  const [copy, places, zone] = await Promise.all([
    loadStore(locale as Locale),
    getPool().query<{ locality: string }>("SELECT DISTINCT locality FROM localities ORDER BY locality"),
    getPool().query<{ free_above_paise: number }>("SELECT free_above_paise FROM zones ORDER BY id LIMIT 1"),
  ])
  return (
    <CartProvider>
      <StoreShell
        locale={locale}
        copy={copy}
        areas={places.rows.map((row) => row.locality)}
        freeAbovePaise={zone.rows[0]?.free_above_paise ?? 0}
        hasLocalZone={zone.rows.length > 0}
      >
        {children}
      </StoreShell>
    </CartProvider>
  )
}
