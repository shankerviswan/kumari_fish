import { OpsLoginForm } from "@/components/ops/ops-login-form"
import { getPool } from "@/server/db"

export const dynamic = "force-dynamic"

async function shouldShowSetupHint(): Promise<boolean> {
  try {
    const result = await getPool().query<{ count: number }>(
      "SELECT COUNT(*)::int AS count FROM users",
    )
    return (result.rows[0]?.count ?? 0) === 0
  } catch {
    return false
  }
}

export default async function OpsLoginPage() {
  const showSetupHint = await shouldShowSetupHint()
  return <OpsLoginForm showSetupHint={showSetupHint} />
}
