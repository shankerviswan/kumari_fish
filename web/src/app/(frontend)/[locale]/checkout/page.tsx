import { notFound } from "next/navigation"
import { CheckoutView } from "@/components/store/checkout-view"
import { loadStore, type Locale } from "@/server/catalogue"
import { getPool } from "@/server/db"

export const dynamic = "force-dynamic"

export default async function CheckoutPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params
  if (locale !== "en" && locale !== "ta") notFound()
  const [copy, slots, zone, settings] = await Promise.all([
    loadStore(locale as Locale),
    getPool().query<{ id: number; name: string }>(
      `SELECT s.id, s.name
       FROM slots s
       LEFT JOIN orders o ON o.slot_id = s.id AND o.status <> 'Cancelled'
       WHERE s.cutoff_at > now()
       GROUP BY s.id
       HAVING COUNT(o.id) < s.capacity
       ORDER BY s.cutoff_at, s.id`,
    ),
    getPool().query<{ free_above_paise: number; charge_paise: number }>(
      "SELECT free_above_paise, charge_paise FROM zones ORDER BY id LIMIT 1",
    ),
    getPool().query<{ online_payments_enabled: boolean }>(
      "SELECT online_payments_enabled FROM settings WHERE id = 1",
    ),
  ])
  const zoneRow = zone.rows[0]
  const settingsRow = settings.rows[0]
  const onlinePaymentEnabled = Boolean(
    settingsRow?.online_payments_enabled && process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET,
  )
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
