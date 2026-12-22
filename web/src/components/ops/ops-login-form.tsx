"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { LockIcon } from "lucide-react"

export function OpsLoginForm({ showSetupHint }: { showSetupHint: boolean }) {
  const router = useRouter()
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setSubmitting(true)

    try {
      const res = await fetch("/api/users/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      })

      if (res.ok) {
        router.push("/ops")
        router.refresh()
        return
      }

      const data = (await res.json().catch(() => null)) as {
        message?: string
        errors?: Array<{ message?: string }>
      } | null
      const message =
        data?.errors?.[0]?.message ||
        data?.message ||
        "Sign in failed. Check your email and password."
      setError(message)
    } catch {
      setError("Could not reach the server. Please try again.")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border-2 border-border bg-card p-6 shadow-sm sm:p-8">
        <div className="mb-6 flex flex-col items-center text-center">
          <span
            className="mb-3 flex size-12 items-center justify-center rounded-full border-2 border-ink bg-secondary"
            aria-hidden="true"
          >
            <svg
              className="size-6 text-ink"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M2 12s4-6 11-6c4 0 7 3 9 6-2 3-5 6-9 6-7 0-11-6-11-6z" />
              <circle cx="16" cy="11" r="1.2" fill="currentColor" />
            </svg>
          </span>
          <span className="rounded-full border border-ink/20 bg-secondary px-2.5 py-0.5 text-[11px] font-bold tracking-wide text-ink uppercase">
            Kumari Ops
          </span>
          <h1 className="mt-3 font-heading text-2xl font-bold text-ink">
            Staff Sign-In
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Sign in with your staff or owner account to manage orders and dispatch.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error ? (
            <div
              role="alert"
              className="rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-sm font-medium text-destructive"
            >
              {error}
            </div>
          ) : null}

          <div className="space-y-1.5">
            <label htmlFor="ops-email" className="block text-xs font-bold text-ink">
              Email
            </label>
            <input
              id="ops-email"
              name="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="owner@kumarifish.in"
              className="min-h-11 w-full rounded-xl border border-input bg-background px-3.5 text-sm text-ink placeholder:text-muted-foreground focus-visible:border-ink focus-visible:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="ops-password" className="block text-xs font-bold text-ink">
              Password
            </label>
            <input
              id="ops-password"
              name="password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="••••••••"
              className="min-h-11 w-full rounded-xl border border-input bg-background px-3.5 text-sm text-ink placeholder:text-muted-foreground focus-visible:border-ink focus-visible:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-ink px-5 text-sm font-bold text-card transition-colors hover:bg-ink/90 disabled:opacity-50"
          >
            <LockIcon className="size-4" aria-hidden="true" />
            <span>{submitting ? "Signing in..." : "Sign in to Ops"}</span>
          </button>
        </form>

        {showSetupHint ? (
          <div className="mt-6 border-t border-border pt-4 text-center text-xs text-muted-foreground">
            <p>
              First time setting up? Create the owner account at{" "}
              <Link href="/admin" className="font-bold text-ink underline">
                /admin
              </Link>{" "}
              first.
            </p>
          </div>
        ) : null}
      </div>
    </div>
  )
}
