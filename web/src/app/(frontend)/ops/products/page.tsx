import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { OpsShell } from "@/components/ops/ops-shell"
import { ProductsOpsView } from "@/components/ops/products-ops-view"
import { listOpsProducts } from "@/server/opsProducts"
import { readStaffUser } from "@/server/staffAuth"

export const dynamic = "force-dynamic"

export default async function OpsProductsPage() {
  const staff = await readStaffUser(await headers())
  if (!staff) {
    redirect("/ops/login")
  }

  const { products, combos } = await listOpsProducts()

  return (
    <OpsShell staff={staff}>
      <ProductsOpsView products={products} combos={combos} />
    </OpsShell>
  )
}
