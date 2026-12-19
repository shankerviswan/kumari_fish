"use client"

import { useMemo, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import {
  AlertTriangleIcon,
  CheckIcon,
  ClockIcon,
  MapPinIcon,
  MessageCircleIcon,
  PackageIcon,
  PhoneIcon,
  RefreshCwIcon,
  SearchIcon,
  StickyNoteIcon,
  TruckIcon,
  XCircleIcon,
  XIcon,
} from "lucide-react"
import { formatRupees } from "@/lib/money"
import type { OpsOrder } from "@/server/ops"

type FilterKey =
  | "All"
  | "AwaitingConfirmation"
  | "PendingPayment"
  | "Confirmed"
  | "Packed"
  | "OutForDelivery"
  | "FailedDelivery"
  | "Delivered"
  | "Cancelled"
  | "NeedsReview"

type TransitionAction = {
  label: string
  to: string
  reason: string
  disposition?: "resaleable" | "damaged" | "hold"
  requiresDispositionChoice?: boolean
  variant: "primary" | "destructive"
  confirmMessage?: string
}

const validFilterKeys = new Set<FilterKey>([
  "All",
  "AwaitingConfirmation",
  "PendingPayment",
  "Confirmed",
  "Packed",
  "OutForDelivery",
  "FailedDelivery",
  "Delivered",
  "Cancelled",
  "NeedsReview",
])

function normalizeFilter(value?: string): FilterKey {
  if (value && validFilterKeys.has(value as FilterKey)) {
    return value as FilterKey
  }
  return "All"
}

const statusLabels: Record<string, string> = {
  AwaitingConfirmation: "Pending Confirmation",
  PendingPayment: "Pending Payment",
  Confirmed: "Confirmed",
  Packed: "Packed",
  OutForDelivery: "Out for Delivery",
  Delivered: "Delivered",
  FailedDelivery: "Failed Delivery",
  Cancelled: "Cancelled",
}

function statusPillClass(status: string): string {
  switch (status) {
    case "AwaitingConfirmation":
    case "PendingPayment":
      return "border-turmeric/40 bg-secondary text-ink"
    case "Confirmed":
    case "Packed":
      return "border-ink/20 bg-background text-ink"
    case "OutForDelivery":
      return "border-primary/30 bg-primary/10 text-primary"
    case "Delivered":
      return "border-whatsapp/40 bg-whatsapp/15 text-ink"
    case "FailedDelivery":
    case "Cancelled":
      return "border-destructive/30 bg-destructive/10 text-destructive"
    default:
      return "border-border bg-muted text-ink"
  }
}

function paymentStatusClass(paymentStatus: string): string {
  switch (paymentStatus) {
    case "Paid":
      return "border-whatsapp/40 bg-whatsapp/15 text-ink"
    case "Failed":
      return "border-destructive/30 bg-destructive/10 text-destructive"
    default:
      return "border-border bg-background text-muted-foreground"
  }
}

function formatOrderTime(iso: string): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso))
}

function whatsappHrefForPhone(phone: string): string | null {
  const digits = phone.replace(/\D/g, "")
  if (!digits) return null
  const normalized = digits.length === 10 ? `91${digits}` : digits
  return `https://wa.me/${normalized}`
}

function getActionsForOrder(order: OpsOrder): TransitionAction[] {
  const canConfirmOnline = order.paymentMode !== "online" || order.paymentStatus === "Paid"

  switch (order.status) {
    case "AwaitingConfirmation":
      return [
        {
          label: "Confirm",
          to: "Confirmed",
          reason: "Confirmed by staff",
          variant: "primary",
        },
        {
          label: "Cancel",
          to: "Cancelled",
          reason: "Cancelled by staff",
          disposition: "hold",
          variant: "destructive",
          confirmMessage: `Cancel order #${order.id} and release its reserved stock hold?`,
        },
      ]
    case "PendingPayment":
      return [
        ...(canConfirmOnline
          ? [
              {
                label: "Confirm",
                to: "Confirmed",
                reason: "Confirmed by staff",
                variant: "primary" as const,
              },
            ]
          : []),
        {
          label: "Cancel",
          to: "Cancelled",
          reason: "Cancelled by staff",
          disposition: "hold",
          variant: "destructive",
          confirmMessage: `Cancel unpaid order #${order.id} and release its stock hold?`,
        },
      ]
    case "Confirmed":
      return [
        {
          label: "Mark Packed",
          to: "Packed",
          reason: "Packed for dispatch",
          variant: "primary",
        },
        {
          label: "Cancel",
          to: "Cancelled",
          reason: "Cancelled by staff",
          requiresDispositionChoice: true,
          variant: "destructive",
        },
      ]
    case "Packed":
      return [
        {
          label: "Out for Delivery",
          to: "OutForDelivery",
          reason: "Dispatched for delivery",
          variant: "primary",
        },
        {
          label: "Cancel",
          to: "Cancelled",
          reason: "Cancelled by staff",
          requiresDispositionChoice: true,
          variant: "destructive",
        },
      ]
    case "OutForDelivery":
      return [
        {
          label: "Mark Delivered",
          to: "Delivered",
          reason: "Delivered to customer",
          variant: "primary",
        },
        {
          label: "Failed Delivery",
          to: "FailedDelivery",
          reason: "Delivery attempt failed",
          variant: "destructive",
          confirmMessage: `Mark order #${order.id} as Failed Delivery?`,
        },
      ]
    case "FailedDelivery":
      return [
        {
          label: "Out for Delivery",
          to: "OutForDelivery",
          reason: "Re-dispatched for delivery",
          variant: "primary",
        },
        {
          label: "Cancel",
          to: "Cancelled",
          reason: "Cancelled after failed delivery",
          requiresDispositionChoice: true,
          variant: "destructive",
        },
      ]
    case "Cancelled":
      if (order.needsReview && canConfirmOnline) {
        return [
          {
            label: "Reconfirm Order",
            to: "Confirmed",
            reason: "Reconfirmed after staff review",
            variant: "primary",
          },
        ]
      }
      return []
    default:
      return []
  }
}

function lineDisplayName(nameEn: string, sizeLabel: string | null): string {
  if (!sizeLabel) return nameEn
  if (nameEn.toLowerCase().includes(sizeLabel.toLowerCase())) return nameEn
  return `${nameEn} (${sizeLabel})`
}

export function OrdersDispatchView({
  orders,
  initialFilter = "All",
  initialQuery = "",
}: {
  orders: OpsOrder[]
  initialFilter?: string
  initialQuery?: string
}) {
  const router = useRouter()
  const [isRefreshing, startRefresh] = useTransition()
  const [filter, setFilter] = useState<FilterKey>(() => normalizeFilter(initialFilter))
  const [query, setQuery] = useState(initialQuery)
  const [busyId, setBusyId] = useState<number | null>(null)
  const [busyTarget, setBusyTarget] = useState<string | null>(null)
  const [cancelPickerOrderId, setCancelPickerOrderId] = useState<number | null>(null)
  const [errorsByOrderId, setErrorsByOrderId] = useState<Record<number, string>>({})

  const counts = useMemo(() => {
    const result: Record<FilterKey, number> = {
      All: orders.length,
      AwaitingConfirmation: 0,
      PendingPayment: 0,
      Confirmed: 0,
      Packed: 0,
      OutForDelivery: 0,
      FailedDelivery: 0,
      Delivered: 0,
      Cancelled: 0,
      NeedsReview: 0,
    }
    for (const order of orders) {
      if (order.status in result) {
        result[order.status as FilterKey] += 1
      }
      if (order.needsReview) {
        result.NeedsReview += 1
      }
    }
    return result
  }, [orders])

  const filterPills: { key: FilterKey; label: string }[] = useMemo(() => {
    const base: { key: FilterKey; label: string }[] = [
      { key: "All", label: "All" },
      { key: "AwaitingConfirmation", label: "Pending Confirmation" },
      { key: "PendingPayment", label: "Pending Payment" },
      { key: "Confirmed", label: "Confirmed" },
      { key: "Packed", label: "Packed" },
      { key: "OutForDelivery", label: "Out for Delivery" },
    ]
    if (counts.FailedDelivery > 0 || filter === "FailedDelivery") {
      base.push({ key: "FailedDelivery", label: "Failed Delivery" })
    }
    base.push(
      { key: "Delivered", label: "Delivered" },
      { key: "Cancelled", label: "Cancelled" },
      { key: "NeedsReview", label: "Needs Review" },
    )
    return base
  }, [counts.FailedDelivery, filter])

  const filteredOrders = useMemo(() => {
    const trimmed = query.trim().toLowerCase()
    const normalizedId = trimmed.replace(/^#/, "")
    const queryDigits = trimmed.replace(/\D/g, "")

    return orders.filter((order) => {
      if (filter === "NeedsReview") {
        if (!order.needsReview) return false
      } else if (filter !== "All") {
        if (order.status !== filter) return false
      }

      if (!trimmed) return true

      if (String(order.id).includes(normalizedId) && normalizedId.length > 0) return true
      if (order.customerName.toLowerCase().includes(trimmed)) return true
      if (order.phone.toLowerCase().includes(trimmed)) return true
      if (queryDigits && order.phone.replace(/\D/g, "").includes(queryDigits)) return true
      if (order.deliveryPin?.toLowerCase().includes(trimmed)) return true
      if (order.deliveryLocality?.toLowerCase().includes(trimmed)) return true
      if (order.slotName?.toLowerCase().includes(trimmed)) return true
      return false
    })
  }, [orders, filter, query])

  async function submitTransition(
    order: OpsOrder,
    action: Pick<TransitionAction, "to" | "reason" | "disposition">,
  ) {
    if (busyId !== null) return

    setBusyId(order.id)
    setBusyTarget(action.disposition ? `${action.to}:${action.disposition}` : action.to)
    setErrorsByOrderId((prev) => {
      if (!(order.id in prev)) return prev
      const next = { ...prev }
      delete next[order.id]
      return next
    })

    try {
      const response = await fetch("/api/orders/transitions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId: order.id,
          to: action.to,
          reason: action.reason,
          ...(action.disposition ? { disposition: action.disposition } : {}),
        }),
      })

      if (!response.ok) {
        let message = `Could not update order #${order.id} (HTTP ${response.status}).`
        try {
          const data = (await response.json()) as { error?: string }
          if (data.error) message = data.error
        } catch {
          // Keep fallback error message if response body is not JSON.
        }
        setErrorsByOrderId((prev) => ({ ...prev, [order.id]: message }))
        return
      }

      setCancelPickerOrderId((current) => (current === order.id ? null : current))
      router.refresh()
    } catch {
      setErrorsByOrderId((prev) => ({
        ...prev,
        [order.id]: "Network error while updating order status. Please try again.",
      }))
    } finally {
      setBusyId(null)
      setBusyTarget(null)
    }
  }

  async function handleTransition(order: OpsOrder, action: TransitionAction) {
    if (busyId !== null) return
    if (action.requiresDispositionChoice) {
      setCancelPickerOrderId((current) => (current === order.id ? null : order.id))
      return
    }
    if (action.confirmMessage && !window.confirm(action.confirmMessage)) {
      return
    }
    await submitTransition(order, action)
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold tracking-wide text-muted-foreground uppercase">
            Harbour Morning Dispatch
          </p>
          <h1 className="mt-1 font-heading text-2xl font-bold text-ink sm:text-3xl">
            Orders &amp; Dispatch
          </h1>
        </div>

        <div className="flex w-full items-center gap-2 sm:max-w-md">
          <div className="relative flex-1">
            <SearchIcon
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search #ID, name, phone, PIN, locality, slot..."
              aria-label="Search orders"
              className="min-h-11 w-full rounded-full border border-border bg-card pr-9 pl-10 text-sm text-ink placeholder:text-muted-foreground focus:border-ink focus:outline-none"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="absolute top-1/2 right-2.5 flex size-7 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-ink"
              >
                <XIcon className="size-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </div>
          <button
            type="button"
            onClick={() => startRefresh(() => router.refresh())}
            disabled={isRefreshing}
            aria-label="Refresh orders"
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-full border border-border bg-card px-3.5 text-xs font-bold text-ink transition-colors hover:border-ink disabled:opacity-50"
          >
            <RefreshCwIcon
              className={isRefreshing ? "size-3.5 animate-spin" : "size-3.5"}
              aria-hidden="true"
            />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      <div
        role="tablist"
        aria-label="Filter orders by status"
        className="no-scrollbar -mx-4 flex items-center gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0"
      >
        {filterPills.map((pill) => {
          const active = filter === pill.key
          const count = counts[pill.key]
          const isReviewPill = pill.key === "NeedsReview" && count > 0
          return (
            <button
              key={pill.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setFilter(pill.key)}
              className={
                active
                  ? "inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border border-ink bg-ink px-3.5 text-xs font-bold text-card"
                  : isReviewPill
                    ? "inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border border-destructive/40 bg-destructive/10 px-3.5 text-xs font-bold text-destructive hover:border-destructive"
                    : "inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border border-border bg-card px-3.5 text-xs font-semibold text-ink hover:border-ink"
              }
            >
              <span>{pill.label}</span>
              <span
                className={
                  active
                    ? "rounded-full bg-card/20 px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-card"
                    : isReviewPill
                      ? "rounded-full bg-destructive/15 px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-destructive"
                      : "rounded-full bg-background px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-muted-foreground"
                }
              >
                {count}
              </span>
            </button>
          )
        })}
      </div>

      {filteredOrders.length === 0 ? (
        <div className="rounded-2xl border-2 border-border bg-card px-6 py-12 text-center">
          <p className="font-heading text-lg font-bold text-ink">No matching orders</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {orders.length === 0
              ? "Orders placed on the storefront will appear here for confirmation and dispatch."
              : "Try switching the status filter or clearing your search query."}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredOrders.map((order) => {
            const actions = getActionsForOrder(order)
            const isBusy = busyId === order.id
            const errorMessage = errorsByOrderId[order.id]
            const waHref = whatsappHrefForPhone(order.phone)
            const localityPin = [order.deliveryLocality, order.deliveryPin]
              .filter(Boolean)
              .join(" · ")

            return (
              <article
                key={order.id}
                className="rounded-2xl border-2 border-border bg-card p-4 sm:p-5"
              >
                {/* Top row */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-heading text-lg font-bold text-ink tabular-nums">
                      #{order.id}
                    </span>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${statusPillClass(order.status)}`}
                    >
                      {statusLabels[order.status] ?? order.status}
                    </span>
                    <span className="rounded-full border border-border bg-background px-2.5 py-0.5 text-xs font-bold text-ink uppercase">
                      {order.paymentMode}
                    </span>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${paymentStatusClass(order.paymentStatus)}`}
                    >
                      {order.paymentStatus}
                    </span>
                    {order.paymentMode === "online" && order.gatewayOrderId ? (
                      <span
                        title="Payment gateway order ID"
                        className="rounded-full border border-border bg-background px-2.5 py-0.5 font-mono text-[11px] font-semibold text-muted-foreground"
                      >
                        {order.gatewayOrderId}
                      </span>
                    ) : null}
                    {order.slotName ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-border bg-background px-2.5 py-0.5 text-xs font-semibold text-ink">
                        <ClockIcon className="size-3 text-muted-foreground" aria-hidden="true" />
                        <span>{order.slotName}</span>
                      </span>
                    ) : null}
                    {(order.status === "PendingPayment" ||
                      order.status === "AwaitingConfirmation") &&
                    order.holdUntil ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-turmeric/40 bg-secondary px-2.5 py-0.5 text-xs font-semibold text-ink">
                        <ClockIcon className="size-3 text-ink/70" aria-hidden="true" />
                        <span>Hold until {formatOrderTime(order.holdUntil)}</span>
                      </span>
                    ) : null}
                  </div>
                  <time
                    dateTime={order.createdAt}
                    className="text-xs font-medium text-muted-foreground"
                  >
                    {formatOrderTime(order.createdAt)}
                  </time>
                </div>

                {order.needsReview ? (
                  <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-destructive">
                    <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                    <div className="text-xs">
                      <p className="font-bold uppercase tracking-wide">Needs Review</p>
                      {order.reviewReason ? (
                        <p className="mt-0.5 text-destructive/90">{order.reviewReason}</p>
                      ) : null}
                    </div>
                  </div>
                ) : null}

                {/* Body: Customer/Delivery + Items */}
                <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12">
                  {/* Customer & Delivery */}
                  <div className="space-y-2.5 lg:col-span-5">
                    <div>
                      <p className="text-[11px] font-bold tracking-wide text-muted-foreground uppercase">
                        Customer &amp; Delivery
                      </p>
                      <p className="mt-1 text-base font-bold text-ink">{order.customerName}</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={`tel:${order.phone}`}
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-border bg-background px-3 text-xs font-bold text-ink transition-colors hover:border-ink"
                      >
                        <PhoneIcon className="size-3.5" aria-hidden="true" />
                        <span className="tabular-nums">{order.phone}</span>
                      </a>
                      {waHref ? (
                        <a
                          href={waHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-whatsapp px-3 text-xs font-bold text-white transition-opacity hover:opacity-90"
                        >
                          <MessageCircleIcon className="size-3.5" aria-hidden="true" />
                          <span>WhatsApp</span>
                        </a>
                      ) : null}
                    </div>

                    <div className="flex items-start gap-2 rounded-xl border border-border/80 bg-background/70 p-3 text-xs text-ink">
                      <MapPinIcon
                        className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                        aria-hidden="true"
                      />
                      <div className="space-y-0.5">
                        {order.streetAddress ? (
                          <p className="font-semibold text-ink">{order.streetAddress}</p>
                        ) : null}
                        {order.landmark ? (
                          <p className="text-muted-foreground">Landmark: {order.landmark}</p>
                        ) : null}
                        {localityPin ? (
                          <p className="font-semibold text-ink">{localityPin}</p>
                        ) : null}
                      </div>
                    </div>

                    {order.packingNote ? (
                      <div className="flex items-start gap-2 rounded-xl border border-turmeric/50 bg-secondary px-3 py-2.5 text-xs text-ink">
                        <StickyNoteIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                        <div>
                          <p className="font-bold uppercase tracking-wide text-[11px]">
                            Packing Note
                          </p>
                          <p className="mt-0.5 font-medium">{order.packingNote}</p>
                        </div>
                      </div>
                    ) : null}
                  </div>

                  {/* Items & Totals */}
                  <div className="flex flex-col justify-between rounded-xl border border-border/80 bg-background/50 p-3.5 lg:col-span-7">
                    <div>
                      <p className="text-[11px] font-bold tracking-wide text-muted-foreground uppercase">
                        Items ({order.lines.reduce((sum, line) => sum + line.quantity, 0)})
                      </p>
                      <ul className="mt-2 divide-y divide-border/70">
                        {order.lines.map((line) => (
                          <li
                            key={line.id}
                            className="flex items-baseline justify-between gap-3 py-2 text-sm"
                          >
                            <div className="min-w-0">
                              <span className="font-bold text-ink tabular-nums">
                                {line.quantity} &times;
                              </span>{" "}
                              <span className="font-semibold text-ink">
                                {lineDisplayName(line.nameEn, line.sizeLabel)}
                              </span>
                            </div>
                            <span className="shrink-0 font-bold text-ink tabular-nums">
                              {formatRupees(line.lineTotalPaise)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="mt-3 space-y-1 border-t border-border pt-3 text-xs">
                      <div className="flex items-center justify-between text-muted-foreground">
                        <span>Subtotal</span>
                        <span className="font-semibold tabular-nums">
                          {formatRupees(order.subtotalPaise)}
                        </span>
                      </div>
                      {order.discountPaise > 0 ? (
                        <div className="flex items-center justify-between text-ink">
                          <span>Discount</span>
                          <span className="font-semibold tabular-nums">
                            &minus;{formatRupees(order.discountPaise)}
                          </span>
                        </div>
                      ) : null}
                      <div className="flex items-center justify-between text-muted-foreground">
                        <span>Delivery</span>
                        <span className="font-semibold tabular-nums">
                          {order.deliveryChargePaise === 0
                            ? "Free"
                            : formatRupees(order.deliveryChargePaise)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between pt-1 text-sm font-bold text-ink">
                        <span>Total</span>
                        <span className="tabular-nums">{formatRupees(order.totalPaise)}</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Inline transition error */}
                {errorMessage ? (
                  <div
                    role="alert"
                    className="mt-3 flex items-start gap-2 rounded-xl border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-xs font-semibold text-destructive"
                  >
                    <XCircleIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                    <span>{errorMessage}</span>
                  </div>
                ) : null}

                {/* Action bar */}
                {actions.length > 0 ? (
                  <div className="mt-4 space-y-3 border-t border-border pt-3.5">
                    <div className="flex flex-wrap items-center gap-2">
                      {actions.map((action) => {
                        const targetKey = action.disposition
                          ? `${action.to}:${action.disposition}`
                          : action.to
                        const isThisBusy = isBusy && busyTarget === targetKey
                        const isPrimary = action.variant === "primary"
                        const isPickerOpen =
                          action.requiresDispositionChoice && cancelPickerOrderId === order.id
                        return (
                          <button
                            key={`${action.to}-${action.label}`}
                            type="button"
                            disabled={isBusy}
                            aria-expanded={action.requiresDispositionChoice ? isPickerOpen : undefined}
                            onClick={() => handleTransition(order, action)}
                            className={
                              isPrimary
                                ? "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full bg-ink px-4 text-xs font-bold text-card transition-colors hover:bg-ink/90 disabled:opacity-50"
                                : "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full border border-destructive/40 bg-destructive/10 px-4 text-xs font-bold text-destructive transition-colors hover:border-destructive hover:bg-destructive/15 disabled:opacity-50"
                            }
                          >
                            {action.to === "Confirmed" || action.to === "Delivered" ? (
                              <CheckIcon className="size-3.5" aria-hidden="true" />
                            ) : action.to === "Packed" ? (
                              <PackageIcon className="size-3.5" aria-hidden="true" />
                            ) : action.to === "OutForDelivery" ? (
                              <TruckIcon className="size-3.5" aria-hidden="true" />
                            ) : (
                              <XCircleIcon className="size-3.5" aria-hidden="true" />
                            )}
                            <span>{isThisBusy ? "Updating..." : action.label}</span>
                          </button>
                        )
                      })}
                    </div>

                    {cancelPickerOrderId === order.id ? (() => {
                      const cancelAction = actions.find((a) => a.requiresDispositionChoice)
                      if (!cancelAction) return null
                      return (
                        <div
                          role="region"
                          aria-label={`Cancel disposition for order #${order.id}`}
                          className="flex flex-col gap-2.5 rounded-xl border border-destructive/40 bg-destructive/5 p-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between"
                        >
                          <p className="text-xs font-bold text-ink">
                            Cancel order #{order.id} — choose stock disposition:
                          </p>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                submitTransition(order, {
                                  to: cancelAction.to,
                                  reason: cancelAction.reason,
                                  disposition: "resaleable",
                                })
                              }
                              className="inline-flex min-h-10 items-center justify-center rounded-full bg-ink px-3.5 text-xs font-bold text-card transition-colors hover:bg-ink/90 disabled:opacity-50"
                            >
                              {isBusy && busyTarget === "Cancelled:resaleable"
                                ? "Updating..."
                                : "Return to stock"}
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                submitTransition(order, {
                                  to: cancelAction.to,
                                  reason: cancelAction.reason,
                                  disposition: "damaged",
                                })
                              }
                              className="inline-flex min-h-10 items-center justify-center rounded-full border border-destructive bg-destructive px-3.5 text-xs font-bold text-card transition-opacity hover:opacity-90 disabled:opacity-50"
                            >
                              {isBusy && busyTarget === "Cancelled:damaged"
                                ? "Updating..."
                                : "Write off as damaged"}
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setCancelPickerOrderId(null)}
                              className="inline-flex min-h-10 items-center justify-center rounded-full border border-border bg-card px-3.5 text-xs font-bold text-ink transition-colors hover:border-ink disabled:opacity-50"
                            >
                              Dismiss
                            </button>
                          </div>
                        </div>
                      )
                    })() : null}
                  </div>
                ) : null}
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
