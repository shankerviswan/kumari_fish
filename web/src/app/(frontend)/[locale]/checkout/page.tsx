import { notFound } from "next/navigation"
import { CheckoutView } from "@/components/store/checkout-view"
import { loadStore, type Locale } from "@/server/catalogue"
import { getPool } from "@/server/db"

export default async function CheckoutPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params
  if (locale !== "en" && locale !== "ta") notFound()
  const [copy, slots, zone] = await Promise.all([
    loadStore(locale as Locale),
    getPool().query<{ id: number; name: string }>(
      "SELECT id, name FROM slots WHERE cutoff_at > now() ORDER BY cutoff_at, id",
    ),
    getPool().query<{ free_above_paise: number; charge_paise: number }>(
      "SELECT free_above_paise, charge_paise FROM zones ORDER BY id LIMIT 1",
    ),
  ])
  const zoneRow = zone.rows[0]
  const onlinePaymentEnabled = Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET)
  return (
    <CheckoutView
      locale={locale}
      copy={copy}
      slots={slots.rows}
      freeAbovePaise={zoneRow?.free_above_paise ?? 0}
      deliveryChargePaise={zoneRow ? zoneRow.charge_paise : null}
      onlinePaymentEnabled={onlinePaymentEnabled}
    />
  )
}
