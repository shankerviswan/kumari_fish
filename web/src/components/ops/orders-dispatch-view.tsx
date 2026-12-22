"use client"

import { useMemo, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import {
  AlertTriangleIcon,
  CheckIcon,
  ChevronDownIcon,
  ClockIcon,
  CopyIcon,
  Link2Icon,
  MapPinIcon,
  MessageCircleIcon,
  PackageIcon,
  PhoneIcon,
  RefreshCwIcon,
  SearchIcon,
  ShieldCheckIcon,
  StickyNoteIcon,
  TruckIcon,
  XCircleIcon,
  XIcon,
} from "lucide-react"
import { formatRupees } from "@/lib/money"
import type { OpsOrder } from "@/server/ops"

type QueueMode = "active" | "completed"

type ActiveFilterKey =
  | "AllActive"
  | "AwaitingConfirmation"
  | "PendingPayment"
  | "Confirmed"
  | "Packed"
  | "OutForDelivery"
  | "FailedDelivery"
  | "NeedsReview"

type CompletedFilterKey = "AllCompleted" | "Delivered" | "Cancelled"

type TransitionAction = {
  label: string
  to: string
  reason: string
  disposition?: "resaleable" | "damaged" | "hold"
  requiresDispositionChoice?: boolean
  variant: "primary" | "destructive"
  confirmMessage?: string
}

const validActiveFilterKeys = new Set<ActiveFilterKey>([
  "AllActive",
  "AwaitingConfirmation",
  "PendingPayment",
  "Confirmed",
  "Packed",
  "OutForDelivery",
  "FailedDelivery",
  "NeedsReview",
])

function isCompletedOrder(order: OpsOrder): boolean {
  return (
    (order.status === "Delivered" || order.status === "Cancelled") &&
    !order.needsReview &&
    order.unrefundedExtraCapturesCount === 0
  )
}

function canResolveOrRefund(order: OpsOrder): boolean {
  return (
    order.needsReview ||
    order.unrefundedExtraCapturesCount > 0 ||
    (order.status === "Cancelled" && order.paymentStatus === "Paid")
  )
}

function whatsappHrefWithText(phone: string, text: string): string | null {
  const base = whatsappHrefForPhone(phone)
  if (!base) return null
  return `${base}?text=${encodeURIComponent(text)}`
}

function initialQueueMode(value?: string): QueueMode {
  if (value === "Delivered" || value === "Cancelled") {
    return "completed"
  }
  return "active"
}

function initialActiveFilter(value?: string): ActiveFilterKey {
  if (value && validActiveFilterKeys.has(value as ActiveFilterKey)) {
    return value as ActiveFilterKey
  }
  return "AllActive"
}

function initialCompletedFilter(value?: string): CompletedFilterKey {
  if (value === "Delivered" || value === "Cancelled") {
    return value
  }
  return "AllCompleted"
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

function OrderDetailsBody({ order }: { order: OpsOrder }) {
  const waHref = whatsappHrefForPhone(order.phone)
  const isCourier = order.deliveryMode === "courier"
  const cityState = [order.deliveryCity, order.deliveryState].filter(Boolean).join(", ")
  const localityPin = isCourier
    ? [cityState, order.deliveryPin].filter(Boolean).join(" · ")
    : [order.deliveryLocality, order.deliveryPin].filter(Boolean).join(" · ")

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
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
          <MapPinIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <div className="space-y-0.5">
            {order.streetAddress ? (
              <p className="font-semibold text-ink">{order.streetAddress}</p>
            ) : null}
            {order.landmark ? (
              <p className="text-muted-foreground">Landmark: {order.landmark}</p>
            ) : null}
            {localityPin ? <p className="font-semibold text-ink">{localityPin}</p> : null}
          </div>
        </div>

        {order.packingNote ? (
          <div className="flex items-start gap-2 rounded-xl border border-turmeric/50 bg-secondary px-3 py-2.5 text-xs text-ink">
            <StickyNoteIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <div>
              <p className="text-[11px] font-bold tracking-wide uppercase">Packing Note</p>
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
                  <span className="font-bold text-ink tabular-nums">{line.quantity} &times;</span>{" "}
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
  )
}

export function OrdersDispatchView({
  orders,
  expiredHoldsCount = 0,
  initialFilter = "",
  initialQuery = "",
}: {
  orders: OpsOrder[]
  expiredHoldsCount?: number
  initialFilter?: string
  initialQuery?: string
}) {
  const router = useRouter()
  const [isRefreshing, startRefresh] = useTransition()
  const [mode, setMode] = useState<QueueMode>(() => initialQueueMode(initialFilter))
  const [activeFilter, setActiveFilter] = useState<ActiveFilterKey>(() =>
    initialActiveFilter(initialFilter),
  )
  const [completedFilter, setCompletedFilter] = useState<CompletedFilterKey>(() =>
    initialCompletedFilter(initialFilter),
  )
  const [query, setQuery] = useState(initialQuery)
  const [expandedOrderIds, setExpandedOrderIds] = useState<Record<number, boolean>>({})
  const [busyId, setBusyId] = useState<number | null>(null)
  const [busyTarget, setBusyTarget] = useState<string | null>(null)
  const [cancelPickerOrderId, setCancelPickerOrderId] = useState<number | null>(null)
  const [resolvePickerOrderId, setResolvePickerOrderId] = useState<number | null>(null)
  const [resolveNote, setResolveNote] = useState("")
  const [trackingOrderId, setTrackingOrderId] = useState<number | null>(null)
  const [trackingPartnerInput, setTrackingPartnerInput] = useState("")
  const [trackingNumberInput, setTrackingNumberInput] = useState("")
  const [reissueConfirmOrderId, setReissueConfirmOrderId] = useState<number | null>(null)
  const [reissuedLinks, setReissuedLinks] = useState<
    Record<number, { url: string; expiresAt: string }>
  >({})
  const [copiedOrderId, setCopiedOrderId] = useState<number | null>(null)
  const [releasingHolds, setReleasingHolds] = useState(false)
  const [holdsNotice, setHoldsNotice] = useState<{
    tone: "ok" | "error"
    message: string
  } | null>(null)
  const [errorsByOrderId, setErrorsByOrderId] = useState<Record<number, string>>({})

  const counts = useMemo(() => {
    const result = {
      AllActive: 0,
      AwaitingConfirmation: 0,
      PendingPayment: 0,
      Confirmed: 0,
      Packed: 0,
      OutForDelivery: 0,
      FailedDelivery: 0,
      NeedsReview: 0,
      AllCompleted: 0,
      Delivered: 0,
      Cancelled: 0,
    }

    for (const order of orders) {
      if (isCompletedOrder(order)) {
        result.AllCompleted += 1
        if (order.status === "Delivered") result.Delivered += 1
        if (order.status === "Cancelled") result.Cancelled += 1
      } else {
        result.AllActive += 1
        if (order.status === "AwaitingConfirmation") result.AwaitingConfirmation += 1
        else if (order.status === "PendingPayment") result.PendingPayment += 1
        else if (order.status === "Confirmed") result.Confirmed += 1
        else if (order.status === "Packed") result.Packed += 1
        else if (order.status === "OutForDelivery") result.OutForDelivery += 1
        else if (order.status === "FailedDelivery") result.FailedDelivery += 1
        if (order.needsReview || order.unrefundedExtraCapturesCount > 0) result.NeedsReview += 1
      }
    }
    return result
  }, [orders])

  const activeFilterPills: { key: ActiveFilterKey; label: string }[] = useMemo(() => {
    const base: { key: ActiveFilterKey; label: string }[] = [
      { key: "AllActive", label: "All Active" },
      { key: "AwaitingConfirmation", label: "Pending Confirm" },
      { key: "PendingPayment", label: "Pending Payment" },
      { key: "Confirmed", label: "Confirmed" },
      { key: "Packed", label: "Packed" },
      { key: "OutForDelivery", label: "Out for Delivery" },
    ]
    if (counts.FailedDelivery > 0 || activeFilter === "FailedDelivery") {
      base.push({ key: "FailedDelivery", label: "Failed Delivery" })
    }
    if (counts.NeedsReview > 0 || activeFilter === "NeedsReview") {
      base.push({ key: "NeedsReview", label: "Needs Review" })
    }
    return base
  }, [counts.FailedDelivery, counts.NeedsReview, activeFilter])

  const completedFilterPills: { key: CompletedFilterKey; label: string }[] = [
    { key: "AllCompleted", label: "All Completed" },
    { key: "Delivered", label: "Delivered" },
    { key: "Cancelled", label: "Cancelled" },
  ]

  const trimmedQuery = query.trim()
  const isSearching = trimmedQuery.length > 0

  const filteredOrders = useMemo(() => {
    const lower = trimmedQuery.toLowerCase()
    const normalizedId = lower.replace(/^#/, "")
    const queryDigits = lower.replace(/\D/g, "")

    if (lower.length > 0) {
      // Search spans both Active and Completed queues so old #IDs are always found.
      return orders.filter((order) => {
        if (String(order.id).includes(normalizedId) && normalizedId.length > 0) return true
        if (order.customerName.toLowerCase().includes(lower)) return true
        if (order.phone.toLowerCase().includes(lower)) return true
        if (queryDigits && order.phone.replace(/\D/g, "").includes(queryDigits)) return true
        if (order.deliveryPin?.toLowerCase().includes(lower)) return true
        if (order.deliveryLocality?.toLowerCase().includes(lower)) return true
        if (order.deliveryCity?.toLowerCase().includes(lower)) return true
        if (order.deliveryState?.toLowerCase().includes(lower)) return true
        if (order.trackingPartner?.toLowerCase().includes(lower)) return true
        if (order.trackingNumber?.toLowerCase().includes(lower)) return true
        if (order.slotName?.toLowerCase().includes(lower)) return true
        return false
      })
    }

    if (mode === "completed") {
      return orders.filter((order) => {
        if (!isCompletedOrder(order)) return false
        if (completedFilter === "AllCompleted") return true
        return order.status === completedFilter
      })
    }

    return orders.filter((order) => {
      if (isCompletedOrder(order)) return false
      if (activeFilter === "AllActive") return true
      if (activeFilter === "NeedsReview") {
        return order.needsReview || order.unrefundedExtraCapturesCount > 0
      }
      return order.status === activeFilter
    })
  }, [orders, trimmedQuery, mode, activeFilter, completedFilter])

  function toggleExpanded(orderId: number) {
    setExpandedOrderIds((prev) => ({ ...prev, [orderId]: !prev[orderId] }))
  }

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

  async function handleReleaseExpiredHolds() {
    if (releasingHolds) return
    setReleasingHolds(true)
    setHoldsNotice(null)
    try {
      const response = await fetch("/api/ops/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "releaseExpiredHolds" }),
      })
      const data = (await response.json()) as {
        error?: string
        onlineReleased?: number
        codReleased?: number
        totalReleased?: number
      }
      if (!response.ok) {
        setHoldsNotice({
          tone: "error",
          message: data.error ?? `Could not release expired holds (HTTP ${response.status}).`,
        })
        return
      }
      const total = data.totalReleased ?? 0
      const online = data.onlineReleased ?? 0
      const cod = data.codReleased ?? 0
      setHoldsNotice({
        tone: "ok",
        message:
          total === 0
            ? "No expired holds to release right now."
            : `Released ${total} expired ${total === 1 ? "hold" : "holds"} (${online} online, ${cod} COD).`,
      })
      router.refresh()
    } catch {
      setHoldsNotice({
        tone: "error",
        message: "Network error while releasing expired holds. Please try again.",
      })
    } finally {
      setReleasingHolds(false)
    }
  }

  async function handleResolveReview(order: OpsOrder, markRefunded: boolean) {
    if (busyId !== null) return
    setBusyId(order.id)
    setBusyTarget(markRefunded ? "resolve:refunded" : "resolve:clear")
    setErrorsByOrderId((prev) => {
      if (!(order.id in prev)) return prev
      const next = { ...prev }
      delete next[order.id]
      return next
    })
    try {
      const response = await fetch("/api/ops/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "resolveReview",
          orderId: order.id,
          markRefunded,
          note: resolveNote.trim() || undefined,
        }),
      })
      if (!response.ok) {
        let message = `Could not resolve order #${order.id} (HTTP ${response.status}).`
        try {
          const data = (await response.json()) as { error?: string }
          if (data.error) message = data.error
        } catch {
          // Keep fallback message.
        }
        setErrorsByOrderId((prev) => ({ ...prev, [order.id]: message }))
        return
      }
      setResolvePickerOrderId(null)
      setResolveNote("")
      router.refresh()
    } catch {
      setErrorsByOrderId((prev) => ({
        ...prev,
        [order.id]: "Network error while resolving review. Please try again.",
      }))
    } finally {
      setBusyId(null)
      setBusyTarget(null)
    }
  }

  async function handleUpdateTracking(order: OpsOrder, event: React.FormEvent) {
    event.preventDefault()
    if (busyId !== null) return
    setBusyId(order.id)
    setBusyTarget("updateTracking")
    setErrorsByOrderId((prev) => {
      if (!(order.id in prev)) return prev
      const next = { ...prev }
      delete next[order.id]
      return next
    })
    try {
      const response = await fetch("/api/ops/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "updateTracking",
          orderId: order.id,
          trackingPartner: trackingPartnerInput.trim(),
          trackingNumber: trackingNumberInput.trim(),
        }),
      })
      if (!response.ok) {
        let message = `Could not save tracking for order #${order.id} (HTTP ${response.status}).`
        try {
          const data = (await response.json()) as { error?: string }
          if (data.error) message = data.error
        } catch {
          // Keep fallback message.
        }
        setErrorsByOrderId((prev) => ({ ...prev, [order.id]: message }))
        return
      }
      setTrackingOrderId(null)
      router.refresh()
    } catch {
      setErrorsByOrderId((prev) => ({
        ...prev,
        [order.id]: "Network error while saving courier tracking. Please try again.",
      }))
    } finally {
      setBusyId(null)
      setBusyTarget(null)
    }
  }

  async function handleReissueLink(order: OpsOrder) {
    if (busyId !== null) return
    setBusyId(order.id)
    setBusyTarget("reissueLink")
    setErrorsByOrderId((prev) => {
      if (!(order.id in prev)) return prev
      const next = { ...prev }
      delete next[order.id]
      return next
    })
    try {
      const response = await fetch("/api/ops/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "reissueLink",
          orderId: order.id,
        }),
      })
      const data = (await response.json()) as {
        error?: string
        path?: string
        expiresAt?: string
      }
      if (!response.ok || !data.path || !data.expiresAt) {
        setErrorsByOrderId((prev) => ({
          ...prev,
          [order.id]: data.error ?? `Could not re-issue link for #${order.id}.`,
        }))
        return
      }
      const origin = typeof window !== "undefined" ? window.location.origin : ""
      setReissuedLinks((prev) => ({
        ...prev,
        [order.id]: {
          url: `${origin}${data.path}`,
          expiresAt: data.expiresAt as string,
        },
      }))
      setReissueConfirmOrderId(null)
    } catch {
      setErrorsByOrderId((prev) => ({
        ...prev,
        [order.id]: "Network error while re-issuing status link. Please try again.",
      }))
    } finally {
      setBusyId(null)
      setBusyTarget(null)
    }
  }

  async function handleCopyLink(orderId: number, url: string) {
    try {
      await navigator.clipboard.writeText(url)
      setCopiedOrderId(orderId)
      window.setTimeout(() => {
        setCopiedOrderId((current) => (current === orderId ? null : current))
      }, 2500)
    } catch {
      setErrorsByOrderId((prev) => ({
        ...prev,
        [orderId]: "Could not copy automatically. Select and copy the link above.",
      }))
    }
  }

  function renderOrderToolsSection(order: OpsOrder) {
    const isBusy = busyId === order.id
    const showResolve = canResolveOrRefund(order)
    const isResolveOpen = resolvePickerOrderId === order.id
    const isCourier = order.deliveryMode === "courier"
    const hasTracking = Boolean(order.trackingPartner || order.trackingNumber)
    const isTrackingOpen = trackingOrderId === order.id
    const isReissueConfirmOpen = reissueConfirmOrderId === order.id
    const reissued = reissuedLinks[order.id]
    const showRefundAction =
      order.unrefundedExtraCapturesCount > 0 ||
      (order.status === "Cancelled" && order.paymentStatus === "Paid")
    const shareHref = reissued
      ? whatsappHrefWithText(
          order.phone,
          `Hi ${order.customerName}, here is your updated Kumari Fish Market order #${order.id} status link: ${reissued.url}`,
        )
      : null

    return (
      <div className="space-y-3">
        {isCourier && hasTracking ? (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-ink/20 bg-secondary/60 px-3 py-2 text-xs text-ink">
            <TruckIcon className="size-3.5 shrink-0 text-ink" aria-hidden="true" />
            <span className="font-bold">Tracking:</span>
            <span>
              {[order.trackingPartner, order.trackingNumber].filter(Boolean).join(" · ")}
            </span>
          </div>
        ) : null}

        <div className="flex flex-wrap items-center gap-2">
          {isCourier ? (
            <button
              type="button"
              disabled={isBusy}
              aria-expanded={isTrackingOpen}
              onClick={() => {
                if (isTrackingOpen) {
                  setTrackingOrderId(null)
                } else {
                  setTrackingOrderId(order.id)
                  setTrackingPartnerInput(order.trackingPartner ?? "")
                  setTrackingNumberInput(order.trackingNumber ?? "")
                }
              }}
              className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-full border border-ink/30 bg-secondary px-3.5 text-xs font-bold text-ink transition-colors hover:border-ink disabled:opacity-50"
            >
              <TruckIcon className="size-3.5" aria-hidden="true" />
              <span>{hasTracking ? "Edit Tracking" : "Add Tracking"}</span>
            </button>
          ) : null}

          {showResolve ? (
            <button
              type="button"
              disabled={isBusy}
              aria-expanded={isResolveOpen}
              onClick={() => {
                setResolvePickerOrderId((current) => (current === order.id ? null : order.id))
                setResolveNote("")
              }}
              className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-full border border-turmeric/60 bg-secondary px-3.5 text-xs font-bold text-ink transition-colors hover:border-ink disabled:opacity-50"
            >
              <ShieldCheckIcon className="size-3.5" aria-hidden="true" />
              <span>
                {showRefundAction ? "Mark Refunded / Resolve" : "Resolve Review"}
              </span>
            </button>
          ) : null}

          <button
            type="button"
            disabled={isBusy}
            aria-expanded={isReissueConfirmOpen}
            onClick={() =>
              setReissueConfirmOrderId((current) => (current === order.id ? null : order.id))
            }
            className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-full border border-border bg-card px-3.5 text-xs font-semibold text-ink transition-colors hover:border-ink disabled:opacity-50"
          >
            <Link2Icon className="size-3.5 text-muted-foreground" aria-hidden="true" />
            <span>Re-issue status link</span>
          </button>
        </div>

        {isCourier && isTrackingOpen ? (
          <form
            onSubmit={(event) => handleUpdateTracking(order, event)}
            aria-label={`Courier tracking for order #${order.id}`}
            className="space-y-2.5 rounded-xl border border-border bg-background/70 p-3"
          >
            <p className="text-xs font-bold text-ink">
              Courier tracking for order #{order.id}
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <input
                type="text"
                value={trackingPartnerInput}
                onChange={(event) => setTrackingPartnerInput(event.target.value)}
                placeholder="Courier partner (e.g. DTDC, India Post)"
                aria-label="Courier partner"
                className="min-h-10 w-full rounded-xl border border-border bg-card px-3 text-xs text-ink placeholder:text-muted-foreground focus:border-ink focus:outline-none"
              />
              <input
                type="text"
                value={trackingNumberInput}
                onChange={(event) => setTrackingNumberInput(event.target.value)}
                placeholder="Tracking / AWB number"
                aria-label="Tracking number"
                className="min-h-10 w-full rounded-xl border border-border bg-card px-3 font-mono text-xs text-ink placeholder:font-sans placeholder:text-muted-foreground focus:border-ink focus:outline-none"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="submit"
                disabled={isBusy}
                className="inline-flex min-h-9 items-center justify-center rounded-full bg-ink px-3.5 text-xs font-bold text-card transition-colors hover:bg-ink/90 disabled:opacity-50"
              >
                {isBusy && busyTarget === "updateTracking" ? "Saving..." : "Save tracking"}
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => setTrackingOrderId(null)}
                className="inline-flex min-h-9 items-center justify-center rounded-full border border-border bg-card px-3.5 text-xs font-semibold text-muted-foreground hover:border-ink hover:text-ink disabled:opacity-50"
              >
                Cancel
              </button>
            </div>
          </form>
        ) : null}

        {isResolveOpen ? (
          <div
            role="region"
            aria-label={`Resolve review or refund for order #${order.id}`}
            className="space-y-2.5 rounded-xl border border-turmeric/50 bg-secondary/40 p-3"
          >
            <p className="text-xs font-bold text-ink">
              {showRefundAction
                ? `Confirm refund / resolve review for order #${order.id}`
                : `Resolve review flag for order #${order.id}`}
            </p>
            <input
              type="text"
              value={resolveNote}
              onChange={(event) => setResolveNote(event.target.value)}
              placeholder="Refund reference ID or note (optional)"
              className="min-h-10 w-full rounded-xl border border-border bg-card px-3 text-xs text-ink placeholder:text-muted-foreground focus:border-ink focus:outline-none"
            />
            <div className="flex flex-wrap items-center gap-2">
              {showRefundAction ? (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleResolveReview(order, true)}
                  className="inline-flex min-h-9 items-center justify-center rounded-full bg-ink px-3.5 text-xs font-bold text-card transition-colors hover:bg-ink/90 disabled:opacity-50"
                >
                  {isBusy && busyTarget === "resolve:refunded"
                    ? "Saving..."
                    : "Mark Refunded & Resolve"}
                </button>
              ) : null}
              {order.needsReview ? (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleResolveReview(order, false)}
                  className="inline-flex min-h-9 items-center justify-center rounded-full border border-ink/30 bg-card px-3.5 text-xs font-bold text-ink transition-colors hover:border-ink disabled:opacity-50"
                >
                  {isBusy && busyTarget === "resolve:clear"
                    ? "Saving..."
                    : "Clear Review Only"}
                </button>
              ) : null}
              <button
                type="button"
                disabled={isBusy}
                onClick={() => {
                  setResolvePickerOrderId(null)
                  setResolveNote("")
                }}
                className="inline-flex min-h-9 items-center justify-center rounded-full border border-border bg-card px-3.5 text-xs font-semibold text-muted-foreground hover:border-ink hover:text-ink disabled:opacity-50"
              >
                Dismiss
              </button>
            </div>
          </div>
        ) : null}

        {isReissueConfirmOpen ? (
          <div
            role="region"
            aria-label={`Confirm link re-issue for order #${order.id}`}
            className="flex flex-col gap-2.5 rounded-xl border border-border bg-background/70 p-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <p className="text-xs text-ink">
              <span className="font-bold">Generate a new status link?</span> This replaces the
              customer&rsquo;s previous link for #{order.id}.
            </p>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => handleReissueLink(order)}
                className="inline-flex min-h-9 items-center justify-center rounded-full bg-ink px-3.5 text-xs font-bold text-card transition-colors hover:bg-ink/90 disabled:opacity-50"
              >
                {isBusy && busyTarget === "reissueLink" ? "Generating..." : "Generate new link"}
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => setReissueConfirmOrderId(null)}
                className="inline-flex min-h-9 items-center justify-center rounded-full border border-border bg-card px-3.5 text-xs font-semibold text-ink hover:border-ink disabled:opacity-50"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : null}

        {reissued ? (
          <div className="space-y-2 rounded-xl border border-whatsapp/40 bg-whatsapp/10 p-3">
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-bold text-ink">
                New status link ready (valid until {formatOrderTime(reissued.expiresAt)})
              </p>
              <button
                type="button"
                onClick={() =>
                  setReissuedLinks((prev) => {
                    const next = { ...prev }
                    delete next[order.id]
                    return next
                  })
                }
                aria-label="Dismiss status link"
                className="rounded-full p-1 text-muted-foreground hover:bg-card hover:text-ink"
              >
                <XIcon className="size-3.5" aria-hidden="true" />
              </button>
            </div>
            <p className="break-all rounded-lg border border-border bg-card px-2.5 py-1.5 font-mono text-[11px] text-ink">
              {reissued.url}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleCopyLink(order.id, reissued.url)}
                className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-full bg-ink px-3.5 text-xs font-bold text-card transition-colors hover:bg-ink/90"
              >
                {copiedOrderId === order.id ? (
                  <>
                    <CheckIcon className="size-3.5" aria-hidden="true" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <CopyIcon className="size-3.5" aria-hidden="true" />
                    <span>Copy link</span>
                  </>
                )}
              </button>
              {shareHref ? (
                <a
                  href={shareHref}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-full border border-whatsapp/40 bg-card px-3.5 text-xs font-bold text-ink transition-colors hover:border-whatsapp"
                >
                  <MessageCircleIcon className="size-3.5 text-whatsapp" aria-hidden="true" />
                  <span>Send on WhatsApp</span>
                </a>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
    )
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

        <div className="flex w-full flex-wrap items-center gap-2 sm:max-w-xl sm:flex-nowrap">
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
            onClick={handleReleaseExpiredHolds}
            disabled={releasingHolds}
            className={
              expiredHoldsCount > 0
                ? "inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-full border border-turmeric/60 bg-secondary px-3.5 text-xs font-bold text-ink transition-colors hover:border-ink disabled:opacity-50"
                : "inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-full border border-border bg-card px-3.5 text-xs font-semibold text-ink transition-colors hover:border-ink disabled:opacity-50"
            }
          >
            <ClockIcon className="size-3.5" aria-hidden="true" />
            <span>
              {releasingHolds
                ? "Releasing..."
                : expiredHoldsCount > 0
                  ? `Release expired (${expiredHoldsCount})`
                  : "Release expired"}
            </span>
          </button>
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

      {holdsNotice ? (
        <div
          role={holdsNotice.tone === "error" ? "alert" : "status"}
          className={
            holdsNotice.tone === "error"
              ? "flex items-center justify-between gap-3 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-2.5 text-xs font-semibold text-destructive"
              : "flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-2.5 text-xs font-semibold text-ink"
          }
        >
          <span>{holdsNotice.message}</span>
          <button
            type="button"
            onClick={() => setHoldsNotice(null)}
            aria-label="Dismiss notice"
            className="rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-ink"
          >
            <XIcon className="size-3.5" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {/* Top-level 2-mode segmented toggle */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          role="tablist"
          aria-label="Order queue view"
          className="inline-flex w-full rounded-full border border-border bg-card p-1 sm:w-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={!isSearching && mode === "active"}
            onClick={() => {
              setMode("active")
              if (isSearching) setQuery("")
            }}
            className={
              !isSearching && mode === "active"
                ? "inline-flex min-h-9 flex-1 items-center justify-center gap-2 rounded-full bg-ink px-4 text-xs font-bold text-card transition-colors sm:flex-initial"
                : "inline-flex min-h-9 flex-1 items-center justify-center gap-2 rounded-full px-4 text-xs font-semibold text-ink transition-colors hover:bg-background sm:flex-initial"
            }
          >
            <span>Active Queue</span>
            <span
              className={
                !isSearching && mode === "active"
                  ? "rounded-full bg-card/20 px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-card"
                  : "rounded-full bg-background px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-muted-foreground"
              }
            >
              {counts.AllActive}
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={!isSearching && mode === "completed"}
            onClick={() => {
              setMode("completed")
              if (isSearching) setQuery("")
            }}
            className={
              !isSearching && mode === "completed"
                ? "inline-flex min-h-9 flex-1 items-center justify-center gap-2 rounded-full bg-ink px-4 text-xs font-bold text-card transition-colors sm:flex-initial"
                : "inline-flex min-h-9 flex-1 items-center justify-center gap-2 rounded-full px-4 text-xs font-semibold text-ink transition-colors hover:bg-background sm:flex-initial"
            }
          >
            <span>Completed &amp; Cancelled</span>
            <span
              className={
                !isSearching && mode === "completed"
                  ? "rounded-full bg-card/20 px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-card"
                  : "rounded-full bg-background px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-muted-foreground"
              }
            >
              {counts.AllCompleted}
            </span>
          </button>
        </div>

        {isSearching ? (
          <p className="text-xs font-semibold text-muted-foreground">
            Searching all orders ({filteredOrders.length}{" "}
            {filteredOrders.length === 1 ? "match" : "matches"})
          </p>
        ) : null}
      </div>

      {/* Sub-pills for Active Queue or Completed & Cancelled */}
      {!isSearching && mode === "active" ? (
        <div
          role="tablist"
          aria-label="Filter active orders by status"
          className="no-scrollbar -mx-4 flex items-center gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0"
        >
          {activeFilterPills.map((pill) => {
            const active = activeFilter === pill.key
            const count = counts[pill.key]
            const isAlertPill =
              (pill.key === "NeedsReview" || pill.key === "FailedDelivery") && count > 0
            return (
              <button
                key={pill.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveFilter(pill.key)}
                className={
                  active
                    ? "inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border border-ink bg-ink px-3.5 text-xs font-bold text-card"
                    : isAlertPill
                      ? "inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border border-destructive/40 bg-destructive/10 px-3.5 text-xs font-bold text-destructive hover:border-destructive"
                      : "inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border border-border bg-card px-3.5 text-xs font-semibold text-ink hover:border-ink"
                }
              >
                <span>{pill.label}</span>
                <span
                  className={
                    active
                      ? "rounded-full bg-card/20 px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-card"
                      : isAlertPill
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
      ) : !isSearching && mode === "completed" ? (
        <div
          role="tablist"
          aria-label="Filter completed orders by status"
          className="no-scrollbar -mx-4 flex items-center gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0"
        >
          {completedFilterPills.map((pill) => {
            const active = completedFilter === pill.key
            const count = counts[pill.key]
            return (
              <button
                key={pill.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setCompletedFilter(pill.key)}
                className={
                  active
                    ? "inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border border-ink bg-ink px-3.5 text-xs font-bold text-card"
                    : "inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border border-border bg-card px-3.5 text-xs font-semibold text-ink hover:border-ink"
                }
              >
                <span>{pill.label}</span>
                <span
                  className={
                    active
                      ? "rounded-full bg-card/20 px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-card"
                      : "rounded-full bg-background px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-muted-foreground"
                  }
                >
                  {count}
                </span>
              </button>
            )
          })}
        </div>
      ) : null}

      {filteredOrders.length === 0 ? (
        <div className="rounded-2xl border-2 border-border bg-card px-6 py-12 text-center">
          <p className="font-heading text-lg font-bold text-ink">No matching orders</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {orders.length === 0
              ? "Orders placed on the storefront will appear here for confirmation and dispatch."
              : isSearching
                ? "No orders matched your search across active or completed queues."
                : mode === "active"
                  ? "No orders currently in this active stage."
                  : "No completed or cancelled orders in this view yet."}
          </p>
        </div>
      ) : (
        <div className={mode === "completed" && !isSearching ? "space-y-2.5" : "space-y-4"}>
          {filteredOrders.map((order) => {
            if (isCompletedOrder(order)) {
              const isExpanded = Boolean(expandedOrderIds[order.id])
              const locality =
                order.deliveryMode === "courier"
                  ? [order.deliveryCity, order.deliveryState, order.deliveryPin]
                      .filter(Boolean)
                      .join(", ") || "All-India Courier"
                  : order.deliveryLocality || order.deliveryPin || "Local delivery"

              return (
                <article
                  key={order.id}
                  className="overflow-hidden rounded-2xl border border-border bg-card transition-colors hover:border-ink/40"
                >
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    onClick={() => toggleExpanded(order.id)}
                    className="flex w-full flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-3 text-left transition-colors hover:bg-background/50"
                  >
                    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2.5 gap-y-1">
                      <span className="font-heading text-sm font-bold text-ink tabular-nums">
                        #{order.id}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${statusPillClass(order.status)}`}
                      >
                        {statusLabels[order.status] ?? order.status}
                      </span>
                      <span
                        className={
                          order.deliveryMode === "courier"
                            ? "rounded-full border border-ink/25 bg-secondary px-2 py-0.5 text-[11px] font-bold text-ink"
                            : "rounded-full border border-border bg-background px-2 py-0.5 text-[11px] font-bold text-muted-foreground"
                        }
                      >
                        {order.deliveryMode === "courier" ? "Courier" : "Local"}
                      </span>
                      <span className="truncate text-sm font-semibold text-ink">
                        {order.customerName}
                      </span>
                      <span className="text-xs text-muted-foreground">&middot;</span>
                      <span className="truncate text-xs text-muted-foreground">
                        {locality}
                      </span>
                    </div>

                    <div className="flex shrink-0 items-center gap-3">
                      <span className="text-sm font-bold text-ink tabular-nums">
                        {formatRupees(order.totalPaise)}
                      </span>
                      <time
                        dateTime={order.createdAt}
                        className="hidden text-xs text-muted-foreground sm:inline"
                      >
                        {formatOrderTime(order.createdAt)}
                      </time>
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-ink">
                        <span>Details</span>
                        <ChevronDownIcon
                          className={
                            isExpanded
                              ? "size-4 rotate-180 transition-transform"
                              : "size-4 transition-transform"
                          }
                          aria-hidden="true"
                        />
                      </span>
                    </div>
                  </button>

                  {isExpanded ? (
                    <div className="space-y-4 border-t border-border bg-background/30 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={
                              order.deliveryMode === "courier"
                                ? "rounded-full border border-ink/25 bg-secondary px-2.5 py-0.5 font-bold text-ink"
                                : "rounded-full border border-border bg-card px-2.5 py-0.5 font-bold text-muted-foreground"
                            }
                          >
                            {order.deliveryMode === "courier" ? "Courier" : "Local"}
                          </span>
                          <span className="rounded-full border border-border bg-card px-2.5 py-0.5 font-bold text-ink uppercase">
                            {order.paymentMode}
                          </span>
                          <span
                            className={`rounded-full border px-2.5 py-0.5 font-bold ${paymentStatusClass(order.paymentStatus)}`}
                          >
                            {order.paymentStatus}
                          </span>
                          {order.paymentMode === "online" && order.gatewayOrderId ? (
                            <span
                              title="Payment gateway order ID"
                              className="rounded-full border border-border bg-card px-2.5 py-0.5 font-mono text-[11px] font-semibold text-muted-foreground"
                            >
                              {order.gatewayOrderId}
                            </span>
                          ) : null}
                          {order.slotName ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-2.5 py-0.5 font-semibold text-ink">
                              <ClockIcon
                                className="size-3 text-muted-foreground"
                                aria-hidden="true"
                              />
                              <span>{order.slotName}</span>
                            </span>
                          ) : null}
                        </div>
                        <time
                          dateTime={order.createdAt}
                          className="font-medium text-muted-foreground sm:hidden"
                        >
                          {formatOrderTime(order.createdAt)}
                        </time>
                      </div>

                      <OrderDetailsBody order={order} />

                      {errorsByOrderId[order.id] ? (
                        <div
                          role="alert"
                          className="flex items-start gap-2 rounded-xl border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-xs font-semibold text-destructive"
                        >
                          <XCircleIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                          <span>{errorsByOrderId[order.id]}</span>
                        </div>
                      ) : null}

                      <div className="border-t border-border pt-3">
                        {renderOrderToolsSection(order)}
                      </div>
                    </div>
                  ) : null}
                </article>
              )
            }

            const actions = getActionsForOrder(order)
            const isBusy = busyId === order.id
            const errorMessage = errorsByOrderId[order.id]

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
                    <span
                      className={
                        order.deliveryMode === "courier"
                          ? "rounded-full border border-ink/25 bg-secondary px-2.5 py-0.5 text-xs font-bold text-ink"
                          : "rounded-full border border-border bg-background px-2.5 py-0.5 text-xs font-bold text-muted-foreground"
                      }
                    >
                      {order.deliveryMode === "courier" ? "Courier" : "Local"}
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

                {order.needsReview || order.unrefundedExtraCapturesCount > 0 ? (
                  <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-destructive">
                    <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                    <div className="text-xs">
                      <p className="font-bold tracking-wide uppercase">
                        {order.unrefundedExtraCapturesCount > 0 && !order.needsReview
                          ? "Duplicate Payment — Refund Needed"
                          : "Needs Review"}
                      </p>
                      {order.reviewReason ? (
                        <p className="mt-0.5 text-destructive/90">{order.reviewReason}</p>
                      ) : null}
                      {order.unrefundedExtraCapturesCount > 0 ? (
                        <p className="mt-0.5 text-destructive/90">
                          {order.unrefundedExtraCapturesCount} extra{" "}
                          {order.unrefundedExtraCapturesCount === 1 ? "capture" : "captures"}{" "}
                          totalling {formatRupees(order.unrefundedExtraCapturesPaise)} marked for
                          refund.
                        </p>
                      ) : null}
                    </div>
                  </div>
                ) : null}

                {/* Body: Customer/Delivery + Items */}
                <div className="mt-4">
                  <OrderDetailsBody order={order} />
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
                            aria-expanded={
                              action.requiresDispositionChoice ? isPickerOpen : undefined
                            }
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

                    {cancelPickerOrderId === order.id
                      ? (() => {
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
                        })()
                      : null}
                  </div>
                ) : null}

                {/* Review/refund resolution + status link re-issue */}
                <div className="mt-3.5 border-t border-border pt-3.5">
                  {renderOrderToolsSection(order)}
                </div>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
