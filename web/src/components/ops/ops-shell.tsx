"use client"

import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { useState } from "react"
import { ExternalLinkIcon, LogOutIcon } from "lucide-react"
import type { StaffUser } from "@/server/staffAuth"

const navLinks = [
  { href: "/ops", label: "Overview", exact: true, external: false },
  { href: "/ops/orders", label: "Orders & Dispatch", exact: false, external: false },
  { href: "/ops/products", label: "Products & Stock", exact: false, external: false },
  { href: "/ops/settings", label: "Zones & Settings", exact: false, external: false },
  { href: "/en", label: "Storefront", exact: false, external: true },
  { href: "/admin", label: "CMS Users", exact: false, external: true },
] as const

export function OpsShell({
  staff,
  children,
}: {
  staff: StaffUser
  children: React.ReactNode
}) {
  const pathname = usePathname()
  const router = useRouter()
  const [signingOut, setSigningOut] = useState(false)
  const visibleNavLinks = navLinks.filter(
    (item) => item.href !== "/admin" || staff.role === "owner",
  )

  async function handleSignOut() {
    if (signingOut) return
    setSigningOut(true)
    try {
      await fetch("/api/users/logout", { method: "POST" })
    } finally {
      router.push("/ops/login")
      router.refresh()
    }
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-40 border-b border-border bg-background">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 md:px-6">
          <div className="flex items-center gap-3">
            <Link href="/ops" className="flex min-h-10 items-center gap-2.5">
              <span
                className="flex size-9 shrink-0 items-center justify-center rounded-full border-2 border-ink bg-secondary"
                aria-hidden="true"
              >
                <svg
                  className="size-4 text-ink"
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
              <span className="font-heading text-base font-bold text-ink sm:text-lg">
                Kumari Fish Market
              </span>
            </Link>
            <span className="rounded-full border border-ink/20 bg-secondary px-2.5 py-0.5 text-[11px] font-bold tracking-wide text-ink uppercase">
              Kumari Ops
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-xs font-semibold text-ink">{staff.email}</p>
              <p className="text-[11px] text-muted-foreground capitalize">{staff.role}</p>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              disabled={signingOut}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-border bg-card px-3.5 text-xs font-bold text-ink transition-colors hover:border-ink disabled:opacity-50"
            >
              <LogOutIcon className="size-3.5" aria-hidden="true" />
              <span>{signingOut ? "Signing out..." : "Sign out"}</span>
            </button>
          </div>
        </div>

        <nav
          aria-label="Ops navigation"
          className="border-t border-border/70 bg-card/60"
        >
          <div className="no-scrollbar mx-auto flex max-w-7xl items-center gap-1.5 overflow-x-auto px-4 py-2 md:px-6">
            {visibleNavLinks.map((item) => {
              const active = item.exact
                ? pathname === item.href
                : !item.external && pathname.startsWith(item.href)
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={
                    active
                      ? "inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full bg-ink px-3.5 text-xs font-bold text-card"
                      : "inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border border-transparent px-3.5 text-xs font-semibold text-ink transition-colors hover:border-border hover:bg-card"
                  }
                >
                  <span>{item.label}</span>
                  {item.external ? (
                    <ExternalLinkIcon className="size-3 opacity-60" aria-hidden="true" />
                  ) : null}
                </Link>
              )
            })}
          </div>
        </nav>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 md:px-6 md:py-8">{children}</main>
    </div>
  )
}
