import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { OpsShell } from "@/components/ops/ops-shell"
import { OrdersDispatchView } from "@/components/ops/orders-dispatch-view"
import { countExpiredHolds, listOpsOrders } from "@/server/ops"
import { readStaffUser } from "@/server/staffAuth"

export const dynamic = "force-dynamic"

function firstParam(value?: string | string[]): string {
  if (Array.isArray(value)) return value[0] ?? ""
  return value ?? ""
}

export default async function OpsOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string | string[]; q?: string | string[] }>
}) {
  const staff = await readStaffUser(await headers())
  if (!staff) {
    redirect("/ops/login")
  }

  const [orders, expiredHoldsCount, resolvedSearch] = await Promise.all([
    listOpsOrders(),
    countExpiredHolds(),
    searchParams,
  ])
  const initialFilter = firstParam(resolvedSearch.filter)
  const initialQuery = firstParam(resolvedSearch.q)

  return (
    <OpsShell staff={staff}>
      <OrdersDispatchView
        orders={orders}
        expiredHoldsCount={expiredHoldsCount}
        initialFilter={initialFilter}
        initialQuery={initialQuery}
      />
    </OpsShell>
  )
}
