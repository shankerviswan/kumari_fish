import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowLeftIcon, ChevronDownIcon, MessageCircleIcon } from "lucide-react"
import { formatRupees } from "@/lib/money"
import { loadStore, type Locale } from "@/server/catalogue"
import { getPool } from "@/server/db"

const sections = [
  { id: "delivery", label: "Delivery Policy" },
  { id: "refund", label: "Freshness & Refunds" },
  { id: "faq", label: "FAQ" },
  { id: "contact", label: "Contact & Shop" },
  { id: "privacy", label: "Privacy Policy" },
  { id: "terms", label: "Terms of Service" },
] as const

export default async function PoliciesPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params
  if (locale !== "en" && locale !== "ta") notFound()

  const [copy, zoneResult, localitiesResult] = await Promise.all([
    loadStore(locale as Locale),
    getPool().query<{ charge_paise: number; free_above_paise: number }>(
      "SELECT charge_paise, free_above_paise FROM zones ORDER BY id LIMIT 1",
    ),
    getPool().query<{ locality: string }>(
      "SELECT DISTINCT locality FROM localities ORDER BY locality LIMIT 12",
    ),
  ])

  const chargePaise = zoneResult.rows[0]?.charge_paise ?? 0
  const freeAbovePaise = zoneResult.rows[0]?.free_above_paise ?? 0
  const servedLocalities = localitiesResult.rows.map((row) => row.locality)
  const whatsappDigits = copy.whatsappE164.replace(/\D/g, "")
  const whatsappHref = whatsappDigits
    ? `https://wa.me/${whatsappDigits}?text=${encodeURIComponent(`Hi ${copy.brandName}, I have a question about an order.`)}`
    : null

  const faqs = [
    {
      q: "How should I store dry fish (karuvadu) and fish oorugai?",
      a: "Keep unopened vacuum-sealed karuvadu packs in a cool, dry place or refrigerate for longer freshness. Once opened, store in an airtight container in the refrigerator. Keep fish oorugai jars tightly closed and use a clean, dry spoon.",
    },
    {
      q: "What is the shelf life?",
      a: "Check each product page for its exact shelf life. Properly sealed dry fish keeps well for weeks in the refrigerator, and small-batch gingelly-oil oorugai stays fresh when kept dry and tightly lidded.",
    },
    {
      q: "How is your karuvadu dried?",
      a: "Our karuvadu is sun-dried on elevated raised mesh racks rather than beach sand, keeping it clean, hygienic, and sand-free before vacuum sealing.",
    },
    {
      q: "Which areas do you deliver to?",
      a:
        servedLocalities.length > 0
          ? `We ship across India by courier to any valid 6-digit Indian PIN code. We also offer optional local direct delivery across selected Kanyakumari areas including ${servedLocalities.join(", ")}. Enter your 6-digit PIN in the header or at checkout to see your options.`
          : "We ship across India by courier to any valid 6-digit Indian PIN code, and also offer optional local direct delivery in configured Kanyakumari zones. Enter your 6-digit PIN in the header or at checkout to see your options.",
    },
    {
      q: "What payment methods are accepted?",
      a: "All-India Courier orders require prepaid online payment (UPI, cards, or netbanking via Razorpay). Optional Kanyakumari Local Direct Delivery orders support both online payment and Cash on Delivery (COD). Your final payable total is always confirmed by the server at checkout.",
    },
  ]

  return (
    <main className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-6 md:px-6 md:py-8">
      <div>
        <Link
          href={`/${locale}`}
          className="inline-flex min-h-11 items-center gap-1.5 text-sm font-bold text-ink transition-colors hover:text-ink/75"
        >
          <ArrowLeftIcon className="size-4" aria-hidden="true" />
          <span>Back to Home</span>
        </Link>
        <h1 className="mt-1 font-heading text-2xl font-bold leading-snug text-ink md:text-3xl">
          Policies &amp; Support
        </h1>
        <svg className="mt-1 h-2.5 w-36 text-turmeric" viewBox="0 0 140 10" fill="none" aria-hidden="true">
          <path d="M2 6 Q 18 1, 35 6 T 70 6 T 105 6 T 138 5" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        </svg>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Clear delivery, freshness, and support terms from {copy.brandName}.
        </p>
      </div>

      {/* Mobile quick-jump pills */}
      <nav aria-label="Policy sections" className="flex flex-wrap gap-2 lg:hidden">
        {sections.map((section) => (
          <a
            key={section.id}
            href={`#${section.id}`}
            className={
              section.id === "contact"
                ? "inline-flex min-h-11 items-center rounded-full border border-ink bg-secondary px-4 text-xs font-bold text-ink transition-colors"
                : "inline-flex min-h-11 items-center rounded-full border border-border bg-card px-4 text-xs font-bold text-ink transition-colors hover:border-ink"
            }
          >
            {section.label}
          </a>
        ))}
      </nav>

      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[240px_1fr]">
        {/* Desktop sticky quick-jump sidebar */}
        <aside className="hidden flex-col gap-4 lg:sticky lg:top-24 lg:flex">
          <nav aria-label="Policy sections" className="flex flex-col gap-1 rounded-2xl border border-border bg-card p-3.5">
            <span className="px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Jump To
            </span>
            {sections.map((section) => (
              <a
                key={section.id}
                href={`#${section.id}`}
                className={
                  section.id === "contact"
                    ? "mt-1 flex min-h-11 items-center rounded-xl border border-ink bg-secondary px-3 text-sm font-bold text-ink transition-colors"
                    : "flex min-h-11 items-center rounded-xl px-3 text-sm font-bold text-ink transition-colors hover:bg-background"
                }
              >
                {section.label}
              </a>
            ))}
          </nav>

          <div className="flex flex-col gap-1.5 rounded-2xl border-2 border-ink bg-card p-4 text-xs">
            <p className="font-heading text-base font-bold text-ink">Need quick help?</p>
            {copy.phoneDisplay ? <p className="font-bold text-ink tabular-nums">{copy.phoneDisplay}</p> : null}
            {copy.orderHours ? <p className="text-muted-foreground">{copy.orderHours}</p> : null}
            {copy.fssai ? (
              <p className="mt-1 border-t border-border pt-2 text-muted-foreground tabular-nums">{copy.fssai}</p>
            ) : null}
          </div>
        </aside>

        {/* Policy & support sections */}
        <div className="flex min-w-0 flex-col gap-5">
          <section
            id="delivery"
            className="scroll-mt-24 flex flex-col gap-3.5 rounded-2xl border-2 border-border bg-card p-5 shadow-sm md:p-6"
          >
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Dispatch &amp; Delivery
              </span>
              <h2 className="mt-0.5 font-heading text-xl font-bold text-ink">Delivery Policy</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Packed fresh to order at our Kanyakumari shop with All-India Courier delivery by default and optional local direct delivery in Kanyakumari.
              </p>
            </div>
            <ul className="flex flex-col gap-2.5 border-t border-border pt-3 text-sm leading-relaxed text-ink">
              <li className="flex items-start gap-2.5">
                <span className="mt-2 size-1.5 shrink-0 rounded-full bg-turmeric" aria-hidden="true" />
                <span>
                  <strong>All-India Courier (Default):</strong> Available for any valid 6-digit Indian PIN code (prepaid online payment only).{" "}
                  {copy.courierFreeAbovePaise > 0 ? (
                    <>
                      Free courier delivery on orders above{" "}
                      <strong className="tabular-nums">{formatRupees(copy.courierFreeAbovePaise)}</strong>
                      {copy.courierChargePaise > 0 ? (
                        <>
                          ; flat courier fee of{" "}
                          <strong className="tabular-nums">{formatRupees(copy.courierChargePaise)}</strong> below that amount.
                        </>
                      ) : (
                        "."
                      )}
                    </>
                  ) : copy.courierChargePaise > 0 ? (
                    <>
                      Flat courier fee of <strong className="tabular-nums">{formatRupees(copy.courierChargePaise)}</strong>.
                    </>
                  ) : (
                    "Free courier delivery."
                  )}
                  {copy.courierEtaText ? <> {copy.courierEtaText}.</> : null}
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="mt-2 size-1.5 shrink-0 rounded-full bg-turmeric" aria-hidden="true" />
                <span>
                  <strong>Optional Kanyakumari Local Direct Delivery:</strong> Available for configured Kanyakumari zones. Enter your 6-digit PIN, choose your served locality, and pick an open delivery slot at checkout. Both online payment and Cash on Delivery (COD) are supported.
                </span>
              </li>
              {freeAbovePaise > 0 ? (
                <li className="flex items-start gap-2.5">
                  <span className="mt-2 size-1.5 shrink-0 rounded-full bg-turmeric" aria-hidden="true" />
                  <span>
                    Local direct delivery is free on orders above{" "}
                    <strong className="tabular-nums">{formatRupees(freeAbovePaise)}</strong>
                    {chargePaise > 0 ? (
                      <>
                        ; standard zone fee of{" "}
                        <strong className="tabular-nums">{formatRupees(chargePaise)}</strong> below that amount.
                      </>
                    ) : (
                      "."
                    )}
                  </span>
                </li>
              ) : null}
              {servedLocalities.length > 0 ? (
                <li className="flex items-start gap-2.5">
                  <span className="mt-2 size-1.5 shrink-0 rounded-full bg-turmeric" aria-hidden="true" />
                  <span>Currently served local direct delivery areas include: {servedLocalities.join(", ")}.</span>
                </li>
              ) : null}
            </ul>
          </section>

          <section
            id="refund"
            className="scroll-mt-24 flex flex-col gap-3.5 rounded-2xl border-2 border-border bg-card p-5 shadow-sm md:p-6"
          >
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Quality &amp; Refunds
              </span>
              <h2 className="mt-0.5 font-heading text-xl font-bold text-ink">
                Freshness, Returns &amp; Refund Policy
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Hygienic double-vacuum sealed dry fish and leak-proof small-batch oorugai jars packed for both local runs and All-India courier transit.
              </p>
            </div>
            <ul className="flex flex-col gap-2.5 border-t border-border pt-3 text-sm leading-relaxed text-ink">
              <li className="flex items-start gap-2.5">
                <span className="mt-2 size-1.5 shrink-0 rounded-full bg-turmeric" aria-hidden="true" />
                <span>
                  All karuvadu packs are double-vacuum sealed and oorugai jars are cushioned and leak-sealed to lock in freshness and contain odour during courier and local transit.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="mt-2 size-1.5 shrink-0 rounded-full bg-turmeric" aria-hidden="true" />
                <span>
                  If any pouch or jar arrives damaged in transit, unsealed, or with the wrong item, message us on WhatsApp with a photo within 24 hours of delivery.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="mt-2 size-1.5 shrink-0 rounded-full bg-turmeric" aria-hidden="true" />
                <span>
                  Verified issues are resolved with a prompt replacement (via courier or our next local delivery run) or a full refund for the affected item.
                </span>
              </li>
            </ul>
          </section>

          <section
            id="faq"
            className="scroll-mt-24 flex flex-col gap-3.5 rounded-2xl border-2 border-border bg-card p-5 shadow-sm md:p-6"
          >
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Common Questions
              </span>
              <h2 className="mt-0.5 font-heading text-xl font-bold text-ink">Frequently Asked Questions</h2>
            </div>
            <div className="flex flex-col divide-y divide-border border-t border-border">
              {faqs.map((item) => (
                <details key={item.q} className="group py-3">
                  <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 text-sm font-bold text-ink">
                    <span>{item.q}</span>
                    <ChevronDownIcon
                      className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
                      aria-hidden="true"
                    />
                  </summary>
                  <p className="pt-2 pr-6 text-sm leading-relaxed text-muted-foreground">{item.a}</p>
                </details>
              ))}
            </div>
          </section>

          <section
            id="contact"
            className="scroll-mt-24 flex flex-col gap-4 rounded-2xl border-2 border-ink bg-secondary p-5 md:p-6"
          >
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Direct Help</span>
              <h2 className="mt-0.5 font-heading text-xl font-bold text-ink">Contact &amp; Shop Location</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Reach our packing desk for order updates, custom cleaning requests, or bulk family packs.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 rounded-xl border border-border bg-card p-4 text-sm sm:grid-cols-2">
              <div className="flex flex-col gap-1">
                <p className="font-bold text-ink">{copy.brandName}</p>
                {copy.address ? <p className="text-muted-foreground">{copy.address}</p> : null}
                {copy.orderHours ? <p className="text-muted-foreground">{copy.orderHours}</p> : null}
              </div>
              <div className="flex flex-col gap-1 sm:text-right">
                {copy.phoneDisplay ? (
                  <p className="font-bold text-ink tabular-nums">Phone / WhatsApp: {copy.phoneDisplay}</p>
                ) : null}
                {copy.fssai ? <p className="text-muted-foreground tabular-nums">{copy.fssai}</p> : null}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {whatsappHref ? (
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-ink px-6 text-sm font-bold text-card transition-colors hover:bg-ink/90"
                >
                  <MessageCircleIcon className="size-4" aria-hidden="true" />
                  <span>Message on WhatsApp</span>
                </a>
              ) : null}
              <Link
                href={`/${locale}`}
                className="inline-flex min-h-11 items-center justify-center rounded-full border border-ink bg-card px-5 text-sm font-bold text-ink transition-colors hover:bg-background"
              >
                Back to Market
              </Link>
            </div>
          </section>

          <section
            id="privacy"
            className="scroll-mt-24 flex flex-col gap-3.5 rounded-2xl border-2 border-border bg-card p-5 shadow-sm md:p-6"
          >
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Data &amp; Privacy</span>
              <h2 className="mt-0.5 font-heading text-xl font-bold text-ink">Privacy Policy</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                We only collect the details needed to pack and deliver your order.
              </p>
            </div>
            <ul className="flex flex-col gap-2.5 border-t border-border pt-3 text-sm leading-relaxed text-ink">
              <li className="flex items-start gap-2.5">
                <span className="mt-2 size-1.5 shrink-0 rounded-full bg-turmeric" aria-hidden="true" />
                <span>
                  Your name, phone number, and delivery address are used solely to fulfil your order. Our staff may
                  contact you by phone or WhatsApp about it.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="mt-2 size-1.5 shrink-0 rounded-full bg-turmeric" aria-hidden="true" />
                <span>We never sell, rent, or share customer contact details with third-party marketers.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="mt-2 size-1.5 shrink-0 rounded-full bg-turmeric" aria-hidden="true" />
                <span>
                  Online payments are handled by our payment gateway; we never store your card details or UPI PIN.
                </span>
              </li>
            </ul>
          </section>

          <section
            id="terms"
            className="scroll-mt-24 flex flex-col gap-3.5 rounded-2xl border-2 border-border bg-card p-5 shadow-sm md:p-6"
          >
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Order Terms</span>
              <h2 className="mt-0.5 font-heading text-xl font-bold text-ink">Terms of Service</h2>
            </div>
            <ul className="flex flex-col gap-2.5 border-t border-border pt-3 text-sm leading-relaxed text-ink">
              <li className="flex items-start gap-2.5">
                <span className="mt-2 size-1.5 shrink-0 rounded-full bg-turmeric" aria-hidden="true" />
                <span>
                  All-India Courier orders require a valid 6-digit Indian PIN and prepaid online payment. Local direct
                  delivery is available only to served localities confirmed by PIN and locality selection at checkout.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="mt-2 size-1.5 shrink-0 rounded-full bg-turmeric" aria-hidden="true" />
                <span>
                  Item prices, stock availability, delivery charges, and final payable totals are always calculated and
                  confirmed by our server when you place an order.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="mt-2 size-1.5 shrink-0 rounded-full bg-turmeric" aria-hidden="true" />
                <span>
                  Delivery slots are subject to cutoff times and capacity; if a slot fills or closes, please pick the
                  next available slot.
                </span>
              </li>
            </ul>
          </section>
        </div>
      </div>
    </main>
  )
}
