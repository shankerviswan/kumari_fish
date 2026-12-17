import Link from "next/link"
import { notFound } from "next/navigation"
import { formatRupees } from "@/lib/money"
import { DomainError } from "@/server/errors"
import { readOrderByToken } from "@/server/orderLink"

export default async function OrderStatusPage({ params }: { params: Promise<{ locale: string; token: string }> }) {
  const { locale, token } = await params
  if (locale !== "en" && locale !== "ta") notFound()
  const ta = locale === "ta"
  let order: Awaited<ReturnType<typeof readOrderByToken>> | null = null
  let message = ""
  try {
    order = await readOrderByToken(token)
  } catch (error) {
    message = error instanceof DomainError ? error.message : (ta ? "இந்த ஆர்டர் இணைப்பு செல்லாது." : "This order link is not valid.")
  }

  return (
    <main className="mx-auto flex max-w-xl flex-col gap-4 px-4 py-8">
      <h1 className="text-2xl font-bold text-ink">{ta ? "ஆர்டர் நிலை" : "Order status"}</h1>
      {order ? (
        <section className="flex flex-col gap-2 rounded-2xl border-2 border-border bg-card p-4">
          <p className="text-sm">{ta ? "ஆர்டர்" : "Order"} {order.orderId}</p>
          <p className="font-bold">{order.status}</p>
          <p className="text-sm text-muted-foreground">{order.paymentStatus}</p>
          <p className="text-xl font-bold tabular-nums">{formatRupees(order.totalPaise)}</p>
          <p className="text-sm">{ta ? "டெலிவரியில் பணம். ஆன்லைன் கட்டணம் இல்லை." : "Cash on delivery. Online payment is off."}</p>
        </section>
      ) : (
        <p role="alert" className="rounded-2xl border-2 border-border bg-card p-4 text-sm">{message}</p>
      )}
      <Link href={`/${locale}`} className="inline-flex min-h-11 items-center text-sm font-bold text-ink underline">
        {ta ? "கடைக்குத் திரும்பு" : "Back to the shop"}
      </Link>
    </main>
  )
}
