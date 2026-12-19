import Link from "next/link"
import { headers } from "next/headers"
import { redirect } from "next/navigation"
import {
  AlertTriangleIcon,
  ArrowRightIcon,
  ClockIcon,
  IndianRupeeIcon,
  PackageIcon,
  TruckIcon,
} from "lucide-react"
import { OpsShell } from "@/components/ops/ops-shell"
import { formatRupees } from "@/lib/money"
import { readOpsOverview } from "@/server/ops"
import { readStaffUser } from "@/server/staffAuth"

export const dynamic = "force-dynamic"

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

function formatOrderTime(iso: string): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso))
}

export default async function OpsOverviewPage() {
  const staff = await readStaffUser(await headers())
  if (!staff) {
    redirect("/ops/login")
  }

  const overview = await readOpsOverview()

  return (
    <OpsShell staff={staff}>
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-bold tracking-wide text-muted-foreground uppercase">
              Harbour Morning Operations
            </p>
            <h1 className="mt-1 font-heading text-2xl font-bold text-ink sm:text-3xl">
              Admin Overview
            </h1>
          </div>
          <Link
            href="/ops/orders"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-ink px-5 text-sm font-bold text-card transition-colors hover:bg-ink/90"
          >
            <span>Open Orders &amp; Dispatch</span>
            <ArrowRightIcon className="size-4" aria-hidden="true" />
          </Link>
        </div>

        {overview.needsReview > 0 ? (
          <div className="flex flex-col gap-3 rounded-2xl border-2 border-turmeric bg-secondary p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <AlertTriangleIcon className="mt-0.5 size-5 shrink-0 text-ink" aria-hidden="true" />
              <div>
                <p className="text-sm font-bold text-ink">
                  {overview.needsReview}{" "}
                  {overview.needsReview === 1 ? "order needs" : "orders need"} staff review
                </p>
                <p className="text-xs text-ink/80">
                  Check late payments, extra captures, or cancelled orders flagged for manual follow-up.
                </p>
              </div>
            </div>
            <Link
              href="/ops/orders?filter=NeedsReview"
              className="inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-full bg-ink px-4 text-xs font-bold text-card hover:bg-ink/90"
            >
              <span>Review Orders</span>
              <ArrowRightIcon className="size-3.5" aria-hidden="true" />
            </Link>
          </div>
        ) : null}

        <section aria-label="Key metrics" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 lg:gap-4">
          <Link
            href="/ops/orders?filter=AwaitingConfirmation"
            className="block rounded-2xl border border-border bg-card p-4 transition-colors hover:border-ink focus-visible:border-ink focus-visible:outline-none"
          >
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-xs font-bold uppercase">Pending Confirm</span>
              <ClockIcon className="size-4 text-turmeric" aria-hidden="true" />
            </div>
            <p className="mt-2 font-heading text-3xl font-bold text-ink tabular-nums">
              {overview.pendingConfirmation}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {overview.pendingPayment > 0
                ? `+ ${overview.pendingPayment} awaiting online payment`
                : "COD orders awaiting call"}
            </p>
          </Link>

          <Link
            href="/ops/orders?filter=Confirmed"
            className="block rounded-2xl border border-border bg-card p-4 transition-colors hover:border-ink focus-visible:border-ink focus-visible:outline-none"
          >
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-xs font-bold uppercase">To Pack</span>
              <PackageIcon className="size-4 text-ink" aria-hidden="true" />
            </div>
            <p className="mt-2 font-heading text-3xl font-bold text-ink tabular-nums">
              {overview.confirmed}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {overview.packed} packed &amp; ready
            </p>
          </Link>

          <Link
            href="/ops/orders?filter=OutForDelivery"
            className="block rounded-2xl border border-border bg-card p-4 transition-colors hover:border-ink focus-visible:border-ink focus-visible:outline-none"
          >
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-xs font-bold uppercase">Out for Delivery</span>
              <TruckIcon className="size-4 text-primary" aria-hidden="true" />
            </div>
            <p className="mt-2 font-heading text-3xl font-bold text-ink tabular-nums">
              {overview.outForDelivery}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {overview.deliveredToday} delivered today
            </p>
            {overview.failedDelivery > 0 ? (
              <span className="mt-1.5 inline-flex items-center rounded-full border border-destructive/30 bg-destructive/10 px-2 py-0.5 text-[11px] font-bold text-destructive">
                {overview.failedDelivery} failed delivery
              </span>
            ) : null}
          </Link>

          <Link
            href="/ops/orders"
            className="block rounded-2xl border border-border bg-card p-4 transition-colors hover:border-ink focus-visible:border-ink focus-visible:outline-none"
          >
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-xs font-bold uppercase">Today&apos;s Revenue</span>
              <IndianRupeeIcon className="size-4 text-ink" aria-hidden="true" />
            </div>
            <p className="mt-2 font-heading text-2xl font-bold text-ink tabular-nums sm:text-3xl">
              {formatRupees(overview.revenueTodayPaise)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {overview.ordersToday} {overview.ordersToday === 1 ? "order" : "orders"} today
            </p>
          </Link>

          <Link
            href="/ops/products"
            className="col-span-2 block rounded-2xl border border-border bg-card p-4 transition-colors hover:border-ink focus-visible:border-ink focus-visible:outline-none sm:col-span-1"
          >
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-xs font-bold uppercase">Low Stock</span>
              <AlertTriangleIcon className="size-4 text-destructive" aria-hidden="true" />
            </div>
            <p className="mt-2 font-heading text-3xl font-bold text-ink tabular-nums">
              {overview.lowStock.length}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Variants with &le; 5 sellable
            </p>
          </Link>
        </section>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <section className="rounded-2xl border border-border bg-card p-5 lg:col-span-2">
            <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
              <div>
                <h2 className="font-heading text-lg font-bold text-ink">Recent Orders</h2>
                <p className="text-xs text-muted-foreground">Latest 6 orders placed on the storefront</p>
              </div>
              <Link
                href="/ops/orders"
                className="inline-flex min-h-9 items-center gap-1 text-xs font-bold text-ink underline"
              >
                <span>View all</span>
                <ArrowRightIcon className="size-3.5" aria-hidden="true" />
              </Link>
            </div>

            {overview.recentOrders.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                No orders yet. New storefront orders will appear here.
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {overview.recentOrders.map((order) => (
                  <li key={order.id} className="flex flex-col gap-2 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-ink tabular-nums">
                          #{order.id}
                        </span>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${statusPillClass(order.status)}`}
                        >
                          {statusLabels[order.status] ?? order.status}
                        </span>
                        {order.needsReview ? (
                          <span className="rounded-full border border-turmeric bg-secondary px-2 py-0.5 text-[11px] font-bold text-ink">
                            Needs Review
                          </span>
                        ) : null}
                      </div>
                      <p className="truncate text-sm font-semibold text-ink">
                        {order.customerName}
                        {order.deliveryLocality || order.deliveryPin ? (
                          <span className="font-normal text-muted-foreground">
                            {" "}
                            &middot; {[order.deliveryLocality, order.deliveryPin].filter(Boolean).join(" ")}
                          </span>
                        ) : null}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {order.paymentMode.toUpperCase()} &middot; {order.paymentStatus} &middot;{" "}
                        {formatOrderTime(order.createdAt)}
                      </p>
                    </div>
                    <div className="flex items-center justify-between gap-3 sm:flex-col sm:items-end">
                      <span className="text-sm font-bold text-ink tabular-nums">
                        {formatRupees(order.totalPaise)}
                      </span>
                      <Link
                        href={`/ops/orders?q=${order.id}`}
                        className="text-xs font-bold text-primary hover:underline"
                      >
                        Manage &rarr;
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-2xl border border-border bg-card p-5">
            <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
              <div>
                <h2 className="font-heading text-lg font-bold text-ink">Low Stock Alerts</h2>
                <p className="text-xs text-muted-foreground">Packs with 5 or fewer sellable units</p>
              </div>
              <Link
                href="/ops/products"
                className="inline-flex min-h-9 shrink-0 items-center gap-1 text-xs font-bold text-ink underline"
              >
                <span>Manage</span>
                <ArrowRightIcon className="size-3.5" aria-hidden="true" />
              </Link>
            </div>

            {overview.lowStock.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                All active variants have healthy stock.
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {overview.lowStock.map((item) => (
                  <li key={item.variantId} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ink">{item.productName}</p>
                      <p className="text-xs text-muted-foreground">{item.sizeLabel}</p>
                    </div>
                    <span
                      className={
                        item.sellable <= 0
                          ? "shrink-0 rounded-full border border-destructive/30 bg-destructive/10 px-2.5 py-0.5 text-xs font-bold text-destructive tabular-nums"
                          : "shrink-0 rounded-full border border-turmeric/40 bg-secondary px-2.5 py-0.5 text-xs font-bold text-ink tabular-nums"
                      }
                    >
                      {item.sellable <= 0 ? "Out of stock" : `${item.sellable} left`}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </OpsShell>
  )
}
