import { notFound } from "next/navigation"
import { OrderStatusView } from "@/components/store/order-status-view"
import { loadStore, type Locale } from "@/server/catalogue"
import { DomainError } from "@/server/errors"
import { readOrderByToken } from "@/server/orderLink"

export const dynamic = "force-dynamic"

export default async function OrderStatusPage({ params }: { params: Promise<{ locale: string; token: string }> }) {
  const { locale, token } = await params
  if (locale !== "en" && locale !== "ta") notFound()
  const copy = await loadStore(locale as Locale)
  let order: Awaited<ReturnType<typeof readOrderByToken>> | null = null
  let message = ""
  try {
    order = await readOrderByToken(token)
  } catch (error) {
    message = error instanceof DomainError ? error.message : "This order link is not valid."
  }

  return <OrderStatusView locale={locale} copy={copy} order={order} message={message} />
}
