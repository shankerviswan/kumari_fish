import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { OpsShell } from "@/components/ops/ops-shell"
import { SettingsOpsView } from "@/components/ops/settings-ops-view"
import { readOpsSettings } from "@/server/opsSettings"
import { readStaffUser } from "@/server/staffAuth"

export const dynamic = "force-dynamic"

export default async function OpsSettingsPage() {
  const staff = await readStaffUser(await headers())
  if (!staff) {
    redirect("/ops/login")
  }

  const data = await readOpsSettings()

  return (
    <OpsShell staff={staff}>
      <SettingsOpsView shop={data.shop} zones={data.zones} slots={data.slots} />
    </OpsShell>
  )
}
