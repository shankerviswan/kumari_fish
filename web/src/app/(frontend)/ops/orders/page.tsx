import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { OpsShell } from "@/components/ops/ops-shell"
import { OrdersDispatchView } from "@/components/ops/orders-dispatch-view"
import { listOpsOrders } from "@/server/ops"
import { readStaffUser } from "@/server/staffAuth"

export const dynamic = "force-dynamic"

export default async function OpsOrdersPage() {
  const staff = await readStaffUser(await headers())
  if (!staff) {
    redirect("/ops/login")
  }

  const orders = await listOpsOrders()

  return (
    <OpsShell staff={staff}>
      <OrdersDispatchView orders={orders} />
    </OpsShell>
  )
}
