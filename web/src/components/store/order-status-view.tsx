"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useCallback, useEffect, useState } from "react"
import { formatRupees } from "@/lib/money"
import { latePaidCancelDetail } from "@/lib/orderStatusCopy"
import { openRazorpayCheckout, type RazorpayPayment } from "@/lib/razorpay-checkout"
import { markPaymentSubmitted, usePaymentSubmitted } from "@/lib/submitted-payment"
import { buildWhatsappHref } from "@/lib/whatsapp"
import type { StoreCopy } from "@/server/catalogue"
import type { OrderStatusPayload } from "@/server/orderLink"

type StepState = "done" | "current" | "upcoming"

type TimelineStep = {
  title: string
  detail: string
  state: StepState
}

export type OrderTimeline =
  | { kind: "steps"; steps: TimelineStep[] }
  | { kind: "stopped"; title: string; detail: string }

const placed = "Order placed"
const packing = "Confirmed and packing"
const dispatch = "Out for delivery"
const delivered = "Delivered"

/**
 * Maps docs/STATE_TRANSITIONS.md order statuses onto four customer steps.
 * Does not invent database states. Cancelled and FailedDelivery are banners.
 * Step 1 is current while PendingPayment and done once payment is not pending.
 * Step 2 stays current through Packed. Step 3 is current for OutForDelivery.
 * Delivered marks every step done.
 */
export function timelineForStatus(status: string): OrderTimeline {
  if (status === "Cancelled") {
    return { kind: "stopped", title: "Order cancelled", detail: "This order will not be delivered." }
  }
  if (status === "FailedDelivery") {
    return {
      kind: "stopped",
      title: "Delivery did not go through",
      detail: "The shop will arrange another try or cancel the order.",
    }
  }
  if (status === "PendingPayment") {
    return {
      kind: "steps",
      steps: [
        { title: placed, detail: "Waiting for payment confirmation", state: "current" },
        { title: packing, detail: "After payment is confirmed", state: "upcoming" },
        { title: dispatch, detail: "After packing", state: "upcoming" },
        { title: delivered, detail: "After the delivery run", state: "upcoming" },
      ],
    }
  }
  if (status === "AwaitingConfirmation") {
    return {
      kind: "steps",
      steps: [
        { title: placed, detail: "We have your order", state: "done" },
        { title: packing, detail: "Waiting for the shop to confirm", state: "current" },
        { title: dispatch, detail: "After packing", state: "upcoming" },
        { title: delivered, detail: "After the delivery run", state: "upcoming" },
      ],
    }
  }
  if (status === "Confirmed") {
    return {
      kind: "steps",
      steps: [
        { title: placed, detail: "We have your order", state: "done" },
        { title: packing, detail: "Confirmed. Packing is next", state: "current" },
        { title: dispatch, detail: "After packing", state: "upcoming" },
        { title: delivered, detail: "After the delivery run", state: "upcoming" },
      ],
    }
  }
  if (status === "Packed") {
    return {
      kind: "steps",
      steps: [
        { title: placed, detail: "We have your order", state: "done" },
        { title: packing, detail: "Packed for the delivery run", state: "current" },
        { title: dispatch, detail: "Starts with the delivery run", state: "upcoming" },
        { title: delivered, detail: "After the delivery run", state: "upcoming" },
      ],
    }
  }
  if (status === "OutForDelivery") {
    return {
      kind: "steps",
      steps: [
        { title: placed, detail: "We have your order", state: "done" },
        { title: packing, detail: "Packed", state: "done" },
        { title: dispatch, detail: "On the way", state: "current" },
        { title: delivered, detail: "When it reaches you", state: "upcoming" },
      ],
    }
  }
  if (status === "Delivered") {
    return {
      kind: "steps",
      steps: [
        { title: placed, detail: "We have your order", state: "done" },
        { title: packing, detail: "Packed", state: "done" },
        { title: dispatch, detail: "On the way", state: "done" },
        { title: delivered, detail: "Handed over", state: "done" },
      ],
    }
  }
  return {
    kind: "stopped",
    title: "Order update",
    detail: "We'll update this page when the status changes.",
  }
}

function paymentLabel(channel: string | null, paymentStatus: string, submitted: boolean) {
  if (channel === "cod") return paymentStatus === "Paid" ? "Cash on delivery · Collected" : "Cash on delivery"
  if (paymentStatus === "Paid") return "Paid online"
  if (paymentStatus === "Refunded") return "Refunded"
  if (submitted) return "Payment not confirmed yet"
  if (paymentStatus === "Failed") return "Payment failed"
  return "Payment pending"
}

function firstName(customerName: string | null) {
  const name = customerName?.trim().split(/\s+/)[0]
  return name || null
}

export function OrderStatusView({
  locale,
  copy,
  order,
  token,
  payBy,
  message,
}: {
  locale: string
  copy: StoreCopy
  order: OrderStatusPayload | null
  token: string
  payBy: string | null
  message: string
}) {
  const router = useRouter()
  const submitted = usePaymentSubmitted(order?.orderId ?? null)
  const [pollRun, setPollRun] = useState(0)
  const [pollingDone, setPollingDone] = useState(false)
  const [retrying, setRetrying] = useState(false)
  const onPollingDone = useCallback(() => setPollingDone(true), [])

  function checkAgain() {
    setPollingDone(false)
    setPollRun((run) => run + 1)
    router.refresh()
  }

  if (!order) {
    return (
      <main className="mx-auto flex max-w-xl flex-col gap-4 px-4 py-8">
        <h1 className="font-heading text-2xl font-bold text-ink">Order status</h1>
        <p role="alert" className="rounded-2xl border-2 border-border bg-card p-4 text-sm">{message}</p>
        <Link href={`/${locale}`} className="inline-flex min-h-11 items-center text-sm font-bold text-ink underline">
          Back to the shop
        </Link>
      </main>
    )
  }

  const statusTimeline = timelineForStatus(order.status)
  // The hero and the timeline both show this stopped detail.
  const timeline: OrderTimeline =
    order.latePaidCancel && statusTimeline.kind === "stopped"
      ? { ...statusTimeline, detail: latePaidCancelDetail(order.orderId) }
      : statusTimeline
  const name = firstName(order.customerName)
  const whatsapp = buildWhatsappHref(copy.whatsappE164)
  const payable = order.paymentWindow === "open"
  const checkingPayment = submitted && !retrying

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 py-6 lg:max-w-7xl lg:gap-6 lg:px-8 lg:py-8">
      {/* A new key restarts polling. */}
      {order.status === "PendingPayment" ? (
        <PendingPaymentPoller
          key={pollRun}
          holdEndsAt={order.holdUntil?.getTime() ?? null}
          onDone={onPollingDone}
        />
      ) : null}
      <OrderStatusHero
        order={order}
        name={name}
        timeline={timeline}
        whatsapp={whatsapp}
        locale={locale}
        submitted={submitted}
        retrying={retrying}
        payNow={
          payable && !checkingPayment ? (
            <PayNow
              token={token}
              payBy={payBy}
              shopName={copy.brandName}
              onSubmitted={() => {
                markPaymentSubmitted(order.orderId)
                setRetrying(false)
              }}
              onCheckAgain={checkAgain}
            />
          ) : null
        }
        onRetry={payable && checkingPayment && pollingDone ? () => setRetrying(true) : null}
      />
      <div className="grid items-start gap-5 lg:grid-cols-[1fr_420px] lg:gap-8">
        <div className="flex min-w-0 flex-col gap-5">
          <OrderTimeline timeline={timeline} />
          <OrderDetails order={order} submitted={submitted} />
        </div>
        <OrderLines order={order} />
      </div>
      <OrderActions locale={locale} whatsapp={whatsapp} className="lg:hidden" />
    </main>
  )
}

function PendingPaymentPoller({ holdEndsAt, onDone }: { holdEndsAt: number | null; onDone: () => void }) {
  const router = useRouter()

  // Refresh once when the hold ends so Pay now does not stay on an open page.
  useEffect(() => {
    const wait = holdEndsAt === null ? 0 : holdEndsAt - Date.now()
    if (wait <= 0) return
    const id = window.setTimeout(() => router.refresh(), wait + 1000)
    return () => window.clearTimeout(id)
  }, [holdEndsAt, router])

  useEffect(() => {
    let attempts = 0
    const id = window.setInterval(() => {
      attempts += 1
      router.refresh()
      if (attempts >= 8) {
        window.clearInterval(id)
        onDone()
      }
    }, 4000)
    return () => window.clearInterval(id)
  }, [router, onDone])

  return null
}

function PayNow({
  token,
  payBy,
  shopName,
  onSubmitted,
  onCheckAgain,
}: {
  token: string
  payBy: string | null
  shopName: string
  onSubmitted: () => void
  onCheckAgain: () => void
}) {
  const [opening, setOpening] = useState(false)
  const [message, setMessage] = useState("")

  async function onPay() {
    setOpening(true)
    setMessage("")
    try {
      const response = await fetch("/api/orders/pay", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token }),
      })
      if (!response.ok) {
        const body = (await response.json()) as { message?: string }
        setMessage(body.message ?? "Payment could not be opened. Please try again.")
        // The order may have changed since this page loaded, for example paid in another tab.
        onCheckAgain()
        return
      }
      const payment = (await response.json()) as RazorpayPayment & { name: string; phone: string }
      const result = await openRazorpayCheckout(payment, shopName, payment)
      if (result === "submitted") onSubmitted()
      onCheckAgain()
    } catch {
      setMessage("Payment could not be opened. Check your connection and try again.")
    } finally {
      setOpening(false)
    }
  }

  return (
    <>
      {payBy ? <p className="text-xs font-bold text-ink tabular-nums">Pay by {payBy}</p> : null}
      <button
        type="button"
        disabled={opening}
        onClick={onPay}
        className="inline-flex min-h-11 items-center justify-center rounded-full border-2 border-ink bg-turmeric px-6 text-xs font-bold text-ink hover:bg-turmeric/90 disabled:opacity-50"
      >
        {opening ? "Opening payment…" : "Pay now"}
      </button>
      {message ? <p role="alert" className="text-xs font-bold text-destructive">{message}</p> : null}
    </>
  )
}

// "submitted" means Razorpay reported a payment in this tab, so the text must never invite a second one.
function pendingPaymentText(order: OrderStatusPayload, name: string | null, submitted: boolean, retrying: boolean) {
  if (order.paymentWindow === "ended") {
    return submitted
      ? {
          title: "Checking your payment",
          detail: `Your payment is not confirmed yet. Please do not pay again. Check the status again shortly, or message the shop with order number ${order.orderId}.`,
        }
      : {
          title: "Payment time has ended",
          detail: "The payment time for this order has ended. If you have not paid, you can place a new order.",
        }
  }
  if (submitted && !retrying) {
    return {
      title: "Checking your payment",
      detail: "We are waiting for your payment to be confirmed. Please do not pay again. If this page has not changed in a minute, use Check payment status.",
    }
  }
  return {
    title: name ? `Payment pending, ${name}` : "Payment pending",
    detail: submitted
      ? "Your earlier payment is not confirmed yet. Pay again only if no money was debited."
      : "This order is waiting for payment. After paying, use Check payment status if this page has not changed.",
  }
}

function OrderStatusHero({
  order,
  name,
  timeline,
  whatsapp,
  locale,
  submitted,
  retrying,
  payNow,
  onRetry,
}: {
  order: OrderStatusPayload
  name: string | null
  timeline: OrderTimeline
  whatsapp: string | null
  locale: string
  submitted: boolean
  retrying: boolean
  payNow: React.ReactNode
  onRetry: (() => void) | null
}) {
  const router = useRouter()
  const stopped = timeline.kind === "stopped"
  const pending = order.status === "PendingPayment"
  const postDispatch =
    order.status === "OutForDelivery" ||
    order.status === "Delivered" ||
    order.status === "FailedDelivery"
  // The expiry job cancels unpaid orders after the hold ends, so this also covers a missed payment time.
  const cancelledUnpaid = order.status === "Cancelled" && order.channel === "online" && order.paymentStatus === "Failed"
  const pendingText = pendingPaymentText(order, name, submitted, retrying)
  const title = stopped
    ? timeline.title
    : pending
      ? pendingText.title
      : name ? `Thank you, ${name}!` : "Thank you!"
  const detail = postDispatch
    ? "Need help with your order? Message us on WhatsApp."
    : cancelledUnpaid
      ? submitted
        ? `Your payment was not confirmed in time, so this order was cancelled. If money was debited, message the shop with order number ${order.orderId} before ordering again.`
        : "This order was not paid, so it was cancelled. You can place a new order."
      : stopped
        ? timeline.detail
        : pending
          ? pendingText.detail
          : whatsapp
            ? "This page shows the latest status of your order. Save this link to check it again. For help, message us on WhatsApp."
            : "This page shows the latest status of your order. Save this link to check it again."

  return (
    <section className="flex flex-col items-center gap-4 rounded-2xl border-2 border-ink bg-card p-5 text-center shadow-sm lg:flex-row lg:items-center lg:justify-between lg:p-8 lg:text-left">
      <div className="flex flex-col items-center gap-3 lg:flex-row lg:gap-5">
        <span className="flex size-14 shrink-0 items-center justify-center rounded-full border-2 border-ink bg-secondary" aria-hidden="true">
          {stopped || pending ? (
            <svg className="size-7 text-ink" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <path d="M12 8v5" />
              <path d="M12 16h.01" />
              <circle cx="12" cy="12" r="9" />
            </svg>
          ) : (
            <svg className="size-7 text-ink" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M20 6L9 17l-5-5" />
            </svg>
          )}
        </span>
        <div>
          <div className="mb-2 flex flex-wrap items-center justify-center gap-2 lg:justify-start">
            <span className="inline-block rounded-full bg-turmeric px-3 py-0.5 text-xs font-bold text-ink tabular-nums">
              Order #{order.orderId}
            </span>
            <span className="inline-block rounded-full border border-ink/25 bg-secondary px-3 py-0.5 text-xs font-bold text-ink">
              {order.deliveryMode === "courier" ? "All-India Courier" : "Local Direct Delivery"}
            </span>
          </div>
          <h1 className="font-heading text-2xl font-bold text-ink lg:text-3xl">{title}</h1>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground sm:text-sm">{detail}</p>
          {pending ? (
            <div className="mt-3 flex flex-col items-center gap-2 lg:items-start">
              {payNow}
              <button
                type="button"
                onClick={() => router.refresh()}
                className="inline-flex min-h-11 items-center justify-center rounded-full border-2 border-ink bg-card px-4 text-xs font-bold text-ink"
              >
                Check payment status
              </button>
              {onRetry ? (
                <button
                  type="button"
                  onClick={onRetry}
                  className="inline-flex min-h-11 items-center justify-center px-2 text-xs font-bold text-ink underline"
                >
                  Payment did not go through? Try again
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
      <OrderActions locale={locale} whatsapp={whatsapp} className="hidden lg:flex" />
    </section>
  )
}

function OrderTimeline({ timeline }: { timeline: OrderTimeline }) {
  if (timeline.kind === "stopped") {
    return (
      <section className="rounded-2xl border-2 border-border bg-card p-5 shadow-sm">
        <h2 className="font-heading text-lg font-bold text-ink">Order status</h2>
        <p role="status" className="mt-3 rounded-xl border border-border bg-background px-3 py-3 text-sm font-bold text-ink">{timeline.title}</p>
        <p className="mt-2 text-xs text-muted-foreground">{timeline.detail}</p>
      </section>
    )
  }

  return (
    <section className="flex flex-col gap-4 rounded-2xl border-2 border-border bg-card p-5 shadow-sm lg:p-6">
      <h2 className="font-heading text-lg font-bold text-ink">Order status</h2>
      <ol className="flex flex-col gap-4">
        {timeline.steps.map((step) => (
          <li key={step.title} className="flex items-start gap-3">
            <span className={stepMark(step.state)} aria-hidden="true">{step.state === "done" ? <CheckIcon /> : null}</span>
            <div className="min-w-0">
              <p className={`text-xs font-bold lg:text-sm ${step.state === "upcoming" ? "text-muted-foreground" : "text-ink"}`}>{step.title}</p>
              <p className="mt-0.5 text-[11px] text-muted-foreground lg:text-xs">{step.detail}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  )
}

function stepMark(state: StepState) {
  const base = "mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full border-2 lg:size-8"
  if (state === "done") return `${base} border-ink bg-ink text-card`
  if (state === "current") return `${base} border-ink bg-turmeric text-ink`
  return `${base} border-border bg-background text-muted-foreground`
}

function CheckIcon() {
  return (
    <svg className="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 6L9 17l-5-5" />
    </svg>
  )
}

function OrderDetails({ order, submitted }: { order: OrderStatusPayload; submitted: boolean }) {
  const pay = `${paymentLabel(order.channel, order.paymentStatus, submitted)} · ${formatRupees(order.totalPaise)}`
  const isCourier = order.deliveryMode === "courier"
  const cityState = [order.deliveryCity, order.deliveryState].filter(Boolean).join(", ")
  const area = isCourier
    ? [cityState, order.deliveryPin].filter(Boolean).join(" · ")
    : [order.deliveryLocality, order.deliveryPin].filter(Boolean).join(" · ")
  const hasTracking = Boolean(order.trackingPartner || order.trackingNumber)

  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 text-xs lg:p-6 lg:text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-heading text-base font-bold text-ink lg:text-lg">Delivery and payment</h2>
        <span className="rounded-full border border-border bg-background px-2.5 py-0.5 text-[11px] font-bold text-ink">
          {isCourier ? "All-India Courier" : "Local Direct Delivery"}
        </span>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-border bg-background p-3 lg:p-4">
          <p className="text-[11px] font-semibold text-muted-foreground lg:text-xs">Delivering to</p>
          {order.customerName ? <p className="mt-0.5 font-bold text-ink">{order.customerName}</p> : null}
          {order.phone ? <p className="mt-0.5 text-muted-foreground tabular-nums">{order.phone}</p> : null}
          {order.streetAddress ? <p className="mt-1.5 font-medium text-ink">{order.streetAddress}</p> : null}
          {order.landmark ? <p className="mt-0.5 text-muted-foreground">{order.landmark}</p> : null}
          {area ? <p className="mt-0.5 text-muted-foreground tabular-nums">{area}</p> : null}
        </div>
        <div className="rounded-xl border border-border bg-background p-3 lg:p-4">
          <p className="text-[11px] font-semibold text-muted-foreground lg:text-xs">
            {order.slotName ? "Slot and payment" : "Payment"}
          </p>
          {order.slotName ? <p className="mt-0.5 font-bold text-ink tabular-nums">{order.slotName}</p> : null}
          <p className="mt-0.5 text-muted-foreground tabular-nums">{pay}</p>
        </div>
        {hasTracking ? (
          <div className="rounded-xl border border-ink/25 bg-secondary p-3 sm:col-span-2 lg:p-4">
            <p className="text-[11px] font-bold tracking-wide text-muted-foreground uppercase lg:text-xs">
              Courier Tracking
            </p>
            <div className="mt-1 flex flex-wrap items-baseline gap-x-4 gap-y-1 text-ink">
              {order.trackingPartner ? (
                <p className="font-bold">{order.trackingPartner}</p>
              ) : null}
              {order.trackingNumber ? (
                <p className="font-mono text-xs font-semibold tabular-nums lg:text-sm">
                  {order.trackingNumber}
                </p>
              ) : null}
            </div>
          </div>
        ) : null}
        {order.packingNote ? (
          <div className="rounded-xl border border-border bg-background p-3 sm:col-span-2 lg:p-4">
            <p className="text-[11px] font-semibold text-muted-foreground lg:text-xs">Packing note</p>
            <p className="mt-0.5 text-ink">{order.packingNote}</p>
          </div>
        ) : null}
      </div>
    </section>
  )
}

function OrderLines({ order }: { order: OrderStatusPayload }) {
  const count = order.lines.length
  return (
    <aside aria-label="Items ordered" className="flex flex-col gap-3 rounded-2xl border-2 border-ink bg-card p-4 text-xs shadow-sm lg:sticky lg:top-20 lg:gap-4 lg:p-6 lg:text-sm">
      <div className="flex items-center justify-between gap-2 border-b border-border pb-2.5">
        <h2 className="font-heading text-base font-bold text-ink lg:text-lg">Items ordered</h2>
        <span className="text-[11px] font-semibold text-muted-foreground tabular-nums lg:text-xs">{count} {count === 1 ? "item" : "items"}</span>
      </div>
      <div className="flex flex-col gap-2.5">
        {order.lines.map((line, index) => {
          // Variant snapshots already append the size to both names.
          const sizeInName = line.sizeLabel
            ? line.nameEn.includes(line.sizeLabel) || Boolean(line.nameTa?.includes(line.sizeLabel))
            : false
          const meta = [line.nameTa, sizeInName ? null : line.sizeLabel].filter(Boolean).join(" · ")
          return (
            <div key={`${line.nameEn}-${index}`} className="flex items-start justify-between gap-3 border-b border-border pb-2.5 last:border-b-0 last:pb-0">
              <div className="min-w-0">
                <p className="font-bold text-ink">{line.quantity}× {line.nameEn}</p>
                {meta ? <p className="mt-0.5 text-[11px] text-muted-foreground lg:text-xs">{meta}</p> : null}
              </div>
              <p className="shrink-0 font-bold text-ink tabular-nums">{formatRupees(line.lineTotalPaise)}</p>
            </div>
          )
        })}
      </div>
      <div className="flex flex-col gap-2 border-t border-border pt-3 text-[11px] lg:text-xs">
        <div className="flex justify-between text-muted-foreground">
          <span>Delivery</span>
          <span className="font-bold text-ink tabular-nums">{order.deliveryPaise === 0 ? "Free" : formatRupees(order.deliveryPaise)}</span>
        </div>
        <div className="flex justify-between border-t border-border pt-2.5 text-sm font-bold text-ink lg:text-base">
          <span>Order total</span>
          <span className="tabular-nums">{formatRupees(order.totalPaise)}</span>
        </div>
      </div>
    </aside>
  )
}

function OrderActions({ locale, whatsapp, className }: { locale: string; whatsapp: string | null; className?: string }) {
  return (
    <div className={`flex flex-col gap-3 sm:flex-row ${className ?? ""}`}>
      <Link href={`/${locale}`} className="inline-flex min-h-11 flex-1 items-center justify-center rounded-full bg-ink px-5 text-xs font-bold text-card sm:text-sm">
        Continue shopping
      </Link>
      {whatsapp ? (
        <a
          href={whatsapp}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-11 flex-1 items-center justify-center rounded-full border-2 border-ink bg-card px-5 text-xs font-bold text-ink sm:text-sm"
        >
          Help on WhatsApp
        </a>
      ) : null}
    </div>
  )
}
