"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import { formatRupees } from "@/lib/money"
import type { StoreCopy } from "@/server/catalogue"
import { cartSubtotalPaise, packingNoteKey } from "./cart-view"
import { type CartItem, useCart } from "./cart-context"
import { readSavedDeliveryArea } from "./pin-check"

type Slot = { id: number; name: string }
type ServedLocality = { locality: string; chargePaise: number; freeAbovePaise: number }
type PaymentMode = "ONLINE" | "COD"
type CheckoutLine =
  | { kind: "variant"; variantId: number; quantity: number }
  | { kind: "combo"; comboId: number; quantity: number }

type RazorpayCheckoutPayload = {
  keyId: string
  orderId: string
  amountPaise: number
}

type RazorpayOptions = {
  key: string
  amount: number
  currency: string
  name: string
  order_id: string
  prefill: { name: string; contact: string }
  handler: () => void
  modal: { ondismiss: () => void }
}

type RazorpayInstance = { open: () => void }
type RazorpayConstructor = new (options: RazorpayOptions) => RazorpayInstance

declare global {
  interface Window {
    Razorpay?: RazorpayConstructor
  }
}

function loadRazorpayCheckout(): Promise<RazorpayConstructor> {
  if (window.Razorpay) return Promise.resolve(window.Razorpay)
  return new Promise((resolve, reject) => {
    const src = "https://checkout.razorpay.com/v1/checkout.js"
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${src}"]`)
    const script = existing ?? document.createElement("script")
    const onLoad = () => {
      if (window.Razorpay) resolve(window.Razorpay)
      else {
        script.remove()
        reject(new Error("Razorpay Checkout failed to initialize."))
      }
    }
    const onError = () => {
      script.remove()
      reject(new Error("Could not load Razorpay Checkout."))
    }
    script.addEventListener("load", onLoad, { once: true })
    script.addEventListener("error", onError, { once: true })
    if (!existing) {
      script.src = src
      script.async = true
      document.body.appendChild(script)
    }
  })
}

export function CheckoutView({
  locale,
  copy,
  slots,
  freeAbovePaise = 0,
  deliveryChargePaise = null,
  onlinePaymentEnabled = false,
}: {
  locale: "en" | "ta"
  copy: StoreCopy
  slots: Slot[]
  freeAbovePaise?: number
  deliveryChargePaise?: number | null
  onlinePaymentEnabled?: boolean
}) {
  const cart = useCart()
  const router = useRouter()
  const [name, setName] = useState("")
  const [phone, setPhone] = useState("")
  const [pin, setPin] = useState("")
  const [localities, setLocalities] = useState<ServedLocality[]>([])
  const [loadingLocalities, setLoadingLocalities] = useState(false)
  const [localityStatus, setLocalityStatus] = useState("")
  const [locality, setLocality] = useState("")
  const [streetAddress, setStreetAddress] = useState("")
  const [landmark, setLandmark] = useState("")
  const [packingNote, setPackingNote] = useState("")
  const [slotId, setSlotId] = useState(String(slots[0]?.id ?? ""))
  const [paymentMode, setPaymentMode] = useState<PaymentMode>("COD")
  const [message, setMessage] = useState("")
  const [pendingPaymentUrl, setPendingPaymentUrl] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const pinEditedRef = useRef(false)
  const localityRequestIdRef = useRef(0)
  const lastCheckedPinRef = useRef("")
  const errorRef = useRef<HTMLParagraphElement | null>(null)

  useEffect(() => {
    setPackingNote(window.sessionStorage.getItem(packingNoteKey) ?? "")
  }, [])

  useEffect(() => {
    if (message) {
      errorRef.current?.scrollIntoView({ behavior: "smooth", block: "center" })
    }
  }, [message])

  useEffect(() => {
    const saved = readSavedDeliveryArea()
    if (!saved) return
    let active = true
    setPin(saved.pin)
    const requestId = ++localityRequestIdRef.current
    const savedDigits = saved.pin.replace(/\D/g, "")
    lastCheckedPinRef.current = savedDigits
    setLoadingLocalities(true)
    void (async () => {
      try {
        const response = await fetch(`/api/delivery/check?pin=${encodeURIComponent(saved.pin)}`)
        if (!response.ok) throw new Error("Could not check delivery PIN.")
        const body = (await response.json()) as { localities?: ServedLocality[] }
        if (!active || pinEditedRef.current || requestId !== localityRequestIdRef.current) return
        const served = body.localities ?? []
        setLocalities(served)
        if (served.length === 0 && savedDigits.length === 6) {
          setLocalityStatus("We don't deliver to this PIN yet.")
        }
        if (served.some((row) => row.locality === saved.locality)) {
          setLocality(saved.locality)
        }
      } catch {
        // Ignore prefill network errors; the customer can still enter and check their PIN.
      } finally {
        if (active && requestId === localityRequestIdRef.current) {
          setLoadingLocalities(false)
        }
      }
    })()
    return () => {
      active = false
    }
  }, [])

  if (!cart.hydrated) {
    return (
      <main className="mx-auto flex w-full max-w-7xl flex-col gap-5 px-4 py-5 md:px-6 md:py-8">
        <div className="min-h-48 rounded-2xl border border-border bg-card/60 p-8" aria-busy="true" />
      </main>
    )
  }

  const subtotal = cartSubtotalPaise(cart.items)
  const selectedLocality = localities.find((row) => row.locality === locality) ?? null
  const effectiveFreeAbovePaise = selectedLocality ? selectedLocality.freeAbovePaise : freeAbovePaise
  const effectiveDeliveryChargePaise = selectedLocality ? selectedLocality.chargePaise : deliveryChargePaise
  const delivery = deliveryAmountPaise(subtotal, effectiveFreeAbovePaise, effectiveDeliveryChargePaise)
  const estimate = subtotal + (delivery ?? 0)
  const selectedSlot = slots.find((slot) => String(slot.id) === slotId)
  const cannotPlace = pending || slots.length === 0 || locality === "" || !streetAddress.trim()
  const deliveryDetail = delivery == null
    ? "Delivery calculated at checkout"
    : delivery === 0
      ? "Free delivery"
      : `${formatRupees(delivery)} delivery`
  const barDetail = selectedSlot ? `${selectedSlot.name} · ${deliveryDetail}` : deliveryDetail

  async function loadLocalities(nextPin: string) {
    const digits = nextPin.replace(/\D/g, "")
    const requestId = ++localityRequestIdRef.current
    lastCheckedPinRef.current = digits
    setLocality("")
    setLocalityStatus("")
    setLoadingLocalities(true)
    try {
      const response = await fetch(`/api/delivery/check?pin=${encodeURIComponent(digits)}`)
      if (!response.ok) throw new Error("Could not check delivery PIN.")
      const body = (await response.json()) as { localities?: ServedLocality[] }
      if (requestId !== localityRequestIdRef.current) return
      const served = body.localities ?? []
      setLocalities(served)
      if (served.length === 0) {
        setLocalityStatus("We don't deliver to this PIN yet.")
      }
    } catch {
      if (requestId !== localityRequestIdRef.current) return
      setLocalities([])
      setLocalityStatus("Could not check localities for this PIN. Please try again.")
    } finally {
      if (requestId === localityRequestIdRef.current) {
        setLoadingLocalities(false)
      }
    }
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (cannotPlace) return
    setMessage("")
    setPendingPaymentUrl(null)
    const lines = cart.items.flatMap<CheckoutLine>((item) => {
      if (item.key.startsWith("variant-")) {
        return [{ kind: "variant", variantId: Number(item.key.slice("variant-".length)), quantity: item.quantity }]
      }
      if (item.key.startsWith("combo-")) {
        return [{ kind: "combo", comboId: Number(item.key.slice("combo-".length)), quantity: item.quantity }]
      }
      return []
    })
    setPending(true)
    try {
      const effectivePaymentMode: PaymentMode = onlinePaymentEnabled ? paymentMode : "COD"
      const response = await fetch("/api/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          lines,
          phone,
          customerName: name,
          locality,
          pin,
          streetAddress,
          landmark,
          packingNote,
          slotId: Number(slotId),
          paymentMode: effectivePaymentMode,
        }),
      })
      const body = (await response.json()) as {
        message?: string
        token?: string
        razorpay?: RazorpayCheckoutPayload
      }
      if (!response.ok || !body.token) {
        setMessage(body.message ?? "The order could not be placed.")
        return
      }
      const orderUrl = `/${locale}/orders/${body.token}`
      const finishToOrder = () => {
        cart.items.forEach((item) => cart.setQuantity(item.key, 0))
        window.sessionStorage.removeItem(packingNoteKey)
        router.push(orderUrl)
      }
      if (effectivePaymentMode === "ONLINE" && body.razorpay) {
        const razorpayPayload = body.razorpay
        try {
          const Razorpay = await loadRazorpayCheckout()
          await new Promise<void>((resolve) => {
            let settled = false
            const settle = () => {
              if (settled) return
              settled = true
              resolve()
            }
            // Browser return never confirms payment; the signed webhook confirms it on the server.
            new Razorpay({
              key: razorpayPayload.keyId,
              amount: razorpayPayload.amountPaise,
              currency: "INR",
              name: copy.brandName,
              order_id: razorpayPayload.orderId,
              prefill: { name, contact: phone },
              handler: () => {
                finishToOrder()
                settle()
              },
              modal: {
                ondismiss: () => {
                  setPendingPaymentUrl(orderUrl)
                  setMessage("Payment was not completed. Your order is awaiting payment.")
                  settle()
                },
              },
            }).open()
          })
        } catch {
          setPendingPaymentUrl(orderUrl)
          setMessage("Could not open Razorpay Checkout. Your order is awaiting payment.")
        }
        return
      }
      finishToOrder()
    } catch {
      setMessage("The order could not be placed.")
    } finally {
      setPending(false)
    }
  }

  return (
    <main className="mx-auto flex max-w-7xl flex-col gap-5 px-4 py-5 md:px-6 md:py-8">
      <Link href={`/${locale}/cart`} className="inline-flex min-h-11 items-center gap-1.5 text-xs font-bold text-ink">
        <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M15 18l-6-6 6-6" />
        </svg>
        Cart
      </Link>
      <h1 className="font-heading text-2xl font-bold text-ink lg:text-3xl">Checkout</h1>

      {cart.items.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-border bg-card p-8 text-center">
          <p className="text-sm font-medium text-muted-foreground">Your basket is empty.</p>
          <Link href={`/${locale}`} className="inline-flex min-h-11 items-center rounded-full bg-ink px-5 text-xs font-bold text-card">
            Browse the shop
          </Link>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="flex flex-col gap-6">
          <div className="grid items-start gap-6 lg:grid-cols-[1fr_380px] lg:gap-8">
            <div className="flex flex-col gap-4">
            <OrderSummary
              items={cart.items}
              packingNote={packingNote}
              onPackingNote={(value) => {
                setPackingNote(value)
                window.sessionStorage.setItem(packingNoteKey, value)
              }}
            />
            <ContactFields name={name} phone={phone} onName={setName} onPhone={setPhone} />
            <DeliverToFields
              pinLabel={copy.text["home.pinLabel"]}
              localityLabel={copy.text["home.pinChoose"]}
              pin={pin}
              locality={locality}
              localities={localities}
              loadingLocalities={loadingLocalities}
              localityStatus={localityStatus}
              streetAddress={streetAddress}
              landmark={landmark}
              onPin={(value) => {
                pinEditedRef.current = true
                setPin(value)
                setLocalities([])
                setLocality("")
                setLocalityStatus("")
                const digits = value.replace(/\D/g, "")
                if (digits.length === 6) {
                  void loadLocalities(digits)
                } else {
                  localityRequestIdRef.current += 1
                  lastCheckedPinRef.current = ""
                  setLoadingLocalities(false)
                }
              }}
              onPinBlur={() => {
                const digits = pin.replace(/\D/g, "")
                if (digits.length === 6 && digits !== lastCheckedPinRef.current && !loadingLocalities) {
                  void loadLocalities(digits)
                }
              }}
              onLocality={setLocality}
              onStreetAddress={setStreetAddress}
              onLandmark={setLandmark}
            />
            <SlotChips slots={slots} slotId={slotId} onSlot={setSlotId} />
            <PaymentChoice
              onlinePaymentEnabled={onlinePaymentEnabled}
              paymentMode={paymentMode}
              onPaymentMode={setPaymentMode}
            />
            {message ? (
              <p ref={errorRef} role="alert" className="rounded-xl bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {message}
                {pendingPaymentUrl ? (
                  <>
                    {" "}
                    <Link href={pendingPaymentUrl} className="font-bold underline">
                      View order status
                    </Link>
                  </>
                ) : null}
              </p>
            ) : null}
          </div>

          <aside aria-label="Bill estimate" className="flex flex-col gap-4 rounded-2xl border-2 border-border bg-card p-4 lg:sticky lg:top-20 lg:p-5">
            <BillEstimate
              subtotal={subtotal}
              freeAbovePaise={effectiveFreeAbovePaise}
              deliveryChargePaise={effectiveDeliveryChargePaise}
              delivery={delivery}
              estimate={estimate}
              slotName={selectedSlot?.name}
            />
            <PlaceOrderButton pending={pending} disabled={cannotPlace} className="hidden w-full lg:inline-flex" />
          </aside>
          </div>

          <PlaceOrderBar
            pending={pending}
            disabled={cannotPlace}
            estimate={estimate}
            detail={barDetail}
          />
        </form>
      )}
    </main>
  )
}

function OrderSummary({
  items,
  packingNote,
  onPackingNote,
}: {
  items: CartItem[]
  packingNote: string
  onPackingNote: (value: string) => void
}) {
  return (
    <section className="flex flex-col gap-2 rounded-2xl border border-border bg-card p-4">
      <h2 className="font-heading text-base font-bold text-ink">Order summary</h2>
      <ul className="flex flex-col gap-2 text-xs">
        {items.map((item) => (
          <li key={item.key} className="flex justify-between gap-3 text-muted-foreground">
            <span>
              {item.quantity}× {item.name}
              {item.sizeLabel ? ` (${item.sizeLabel})` : ""}
            </span>
            <span className="font-bold text-ink tabular-nums">{formatRupees(item.pricePaise * item.quantity)}</span>
          </li>
        ))}
      </ul>
      <div className="mt-1 border-t border-border pt-3">
        <label htmlFor="checkout-packing-note" className="mb-1.5 block text-xs font-bold text-ink">
          Packing note (optional)
        </label>
        <input
          id="checkout-packing-note"
          type="text"
          maxLength={300}
          value={packingNote}
          onChange={(event) => onPackingNote(event.target.value)}
          placeholder="e.g. Pack nethili in two pouches"
          className="min-h-11 w-full rounded-xl border border-border bg-background px-3.5 py-2 text-xs text-ink placeholder:text-muted-foreground"
        />
      </div>
    </section>
  )
}

function ContactFields({
  name,
  phone,
  onName,
  onPhone,
}: {
  name: string
  phone: string
  onName: (value: string) => void
  onPhone: (value: string) => void
}) {
  return (
    <section className="flex flex-col gap-3 rounded-2xl border-2 border-border bg-card p-4">
      <h2 className="font-heading text-base font-bold text-ink">1. Contact</h2>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-xs font-bold text-ink" htmlFor="checkout-name">
          Full name
          <input
            id="checkout-name"
            required
            autoComplete="name"
            value={name}
            onChange={(event) => onName(event.target.value)}
            className="min-h-11 rounded-xl border border-border bg-background px-3.5 text-sm font-medium text-ink"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs font-bold text-ink" htmlFor="checkout-phone">
          WhatsApp / mobile
          <input
            id="checkout-phone"
            required
            inputMode="tel"
            autoComplete="tel"
            value={phone}
            onChange={(event) => onPhone(event.target.value)}
            className="min-h-11 rounded-xl border border-border bg-background px-3.5 text-sm font-medium text-ink tabular-nums"
          />
        </label>
      </div>
    </section>
  )
}

function DeliverToFields({
  pinLabel,
  localityLabel,
  pin,
  locality,
  localities,
  loadingLocalities,
  localityStatus,
  streetAddress,
  landmark,
  onPin,
  onPinBlur,
  onLocality,
  onStreetAddress,
  onLandmark,
}: {
  pinLabel: string
  localityLabel: string
  pin: string
  locality: string
  localities: ServedLocality[]
  loadingLocalities: boolean
  localityStatus: string
  streetAddress: string
  landmark: string
  onPin: (value: string) => void
  onPinBlur: () => void
  onLocality: (value: string) => void
  onStreetAddress: (value: string) => void
  onLandmark: (value: string) => void
}) {
  return (
    <section className="flex flex-col gap-3 rounded-2xl border-2 border-border bg-card p-4">
      <h2 className="font-heading text-base font-bold text-ink">2. Deliver to</h2>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[140px_1fr]">
        <label className="flex flex-col gap-1 text-xs font-bold text-ink" htmlFor="checkout-pin">
          {pinLabel}
          <input
            id="checkout-pin"
            required
            inputMode="numeric"
            autoComplete="postal-code"
            maxLength={6}
            value={pin}
            onChange={(event) => onPin(event.target.value)}
            onBlur={onPinBlur}
            className="min-h-11 rounded-xl border border-border bg-background px-3.5 text-sm font-bold text-ink tabular-nums"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs font-bold text-ink" htmlFor="checkout-locality">
          {localityLabel}
          <select
            id="checkout-locality"
            required
            disabled={loadingLocalities}
            value={locality}
            onChange={(event) => onLocality(event.target.value)}
            className="min-h-11 rounded-xl border border-border bg-background px-3 text-sm font-medium text-ink disabled:opacity-60"
          >
            <option value="">{loadingLocalities ? "Checking localities…" : localityLabel}</option>
            {localities.map((row) => <option key={row.locality} value={row.locality}>{row.locality}</option>)}
          </select>
        </label>
      </div>
      {loadingLocalities ? (
        <p role="status" className="text-xs font-medium text-muted-foreground">
          Checking served localities for this PIN…
        </p>
      ) : localityStatus ? (
        <p role="status" className="rounded-xl bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive">
          {localityStatus}
        </p>
      ) : null}
      <div className="grid grid-cols-1 gap-3">
        <label className="flex flex-col gap-1 text-xs font-bold text-ink" htmlFor="checkout-street">
          Street address
          <input
            id="checkout-street"
            required
            autoComplete="street-address"
            placeholder="House / flat no., street name"
            value={streetAddress}
            onChange={(event) => onStreetAddress(event.target.value)}
            className="min-h-11 rounded-xl border border-border bg-background px-3.5 text-sm font-medium text-ink"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs font-bold text-ink" htmlFor="checkout-landmark">
          Landmark (optional)
          <input
            id="checkout-landmark"
            placeholder="Near temple, school, or junction"
            value={landmark}
            onChange={(event) => onLandmark(event.target.value)}
            className="min-h-11 rounded-xl border border-border bg-background px-3.5 text-sm font-medium text-ink"
          />
        </label>
      </div>
      <p className="text-[11px] text-muted-foreground">Delivery is confirmed only after you choose a served locality for this PIN.</p>
    </section>
  )
}

function SlotChips({
  slots,
  slotId,
  onSlot,
}: {
  slots: Slot[]
  slotId: string
  onSlot: (slotId: string) => void
}) {
  return (
    <section className="flex flex-col gap-3 rounded-2xl border-2 border-border bg-card p-4">
      <h2 className="font-heading text-base font-bold text-ink">3. Delivery slot</h2>
      {slots.length === 0 ? (
        <p className="text-sm text-muted-foreground">No open slot right now.</p>
      ) : (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2" role="group" aria-label="Delivery slot">
          {slots.map((slot) => {
            const pressed = slotId === String(slot.id)
            return (
              <button
                key={slot.id}
                type="button"
                aria-pressed={pressed}
                onClick={() => onSlot(String(slot.id))}
                className={
                  pressed
                    ? "min-h-11 rounded-xl border-2 border-ink bg-turmeric px-3 py-3 text-left text-xs font-bold text-ink"
                    : "min-h-11 rounded-xl border-2 border-border bg-card px-3 py-3 text-left text-xs font-bold text-ink hover:border-ink"
                }
              >
                {slot.name}
              </button>
            )
          })}
        </div>
      )}
    </section>
  )
}

function PaymentChoice({
  onlinePaymentEnabled,
  paymentMode,
  onPaymentMode,
}: {
  onlinePaymentEnabled: boolean
  paymentMode: PaymentMode
  onPaymentMode: (mode: PaymentMode) => void
}) {
  if (!onlinePaymentEnabled) {
    return (
      <section className="flex flex-col gap-3 rounded-2xl border-2 border-border bg-card p-4">
        <h2 className="font-heading text-base font-bold text-ink">4. Payment</h2>
        <div role="radiogroup" aria-label="Payment method">
          <div
            role="radio"
            aria-checked="true"
            className="flex min-h-11 items-center justify-between gap-3 rounded-xl border-2 border-ink bg-secondary p-3.5"
          >
            <span>
              <span className="block text-xs font-bold text-ink">Cash on delivery</span>
              <span className="mt-0.5 block text-[11px] text-muted-foreground">Pay when the order arrives</span>
            </span>
            <span className="flex size-5 shrink-0 items-center justify-center rounded-full border-2 border-ink" aria-hidden="true">
              <span className="size-2.5 rounded-full bg-ink" />
            </span>
          </div>
        </div>
      </section>
    )
  }

  const options: { value: PaymentMode; title: string; subtitle: string }[] = [
    {
      value: "ONLINE",
      title: "UPI / Cards / Netbanking (Razorpay)",
      subtitle: "Pay securely online before delivery",
    },
    {
      value: "COD",
      title: "Cash on Delivery",
      subtitle: "Pay when the order arrives",
    },
  ]

  return (
    <section className="flex flex-col gap-3 rounded-2xl border-2 border-border bg-card p-4">
      <h2 className="font-heading text-base font-bold text-ink">4. Payment</h2>
      <div role="radiogroup" aria-label="Payment method" className="flex flex-col gap-2.5">
        {options.map((option) => {
          const checked = paymentMode === option.value
          return (
            <label
              key={option.value}
              className={`flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-xl border-2 p-3.5 focus-within:ring-2 focus-within:ring-ink/30 ${
                checked ? "border-ink bg-secondary" : "border-border bg-card hover:border-ink"
              }`}
            >
              <input
                type="radio"
                name="paymentMode"
                value={option.value}
                checked={checked}
                onChange={() => onPaymentMode(option.value)}
                className="sr-only"
              />
              <span>
                <span className="block text-xs font-bold text-ink">{option.title}</span>
                <span className="mt-0.5 block text-[11px] text-muted-foreground">{option.subtitle}</span>
              </span>
              <span
                className={`flex size-5 shrink-0 items-center justify-center rounded-full border-2 ${
                  checked ? "border-ink" : "border-border"
                }`}
                aria-hidden="true"
              >
                {checked ? <span className="size-2.5 rounded-full bg-ink" /> : null}
              </span>
            </label>
          )
        })}
      </div>
    </section>
  )
}

function BillEstimate({
  subtotal,
  freeAbovePaise,
  deliveryChargePaise,
  delivery,
  estimate,
  slotName,
}: {
  subtotal: number
  freeAbovePaise: number
  deliveryChargePaise: number | null
  delivery: number | null
  estimate: number
  slotName?: string
}) {
  return (
    <div className="flex flex-col gap-2 text-xs">
      <h2 className="font-heading text-base font-bold text-ink">Bill estimate</h2>
      {slotName ? (
        <div className="flex justify-between gap-3 text-muted-foreground">
          <span>Delivery slot</span>
          <span className="font-semibold text-ink">{slotName}</span>
        </div>
      ) : null}
      <div className="flex justify-between text-muted-foreground">
        <span>Item total</span>
        <span className="font-bold text-ink tabular-nums">{formatRupees(subtotal)}</span>
      </div>
      <div className="flex items-baseline justify-between text-muted-foreground">
        <span>Delivery</span>
        <span className="text-right">
          {delivery == null ? (
            <span className="font-bold text-ink">Calculated at checkout</span>
          ) : freeAbovePaise > 0 && subtotal > 0 && subtotal >= freeAbovePaise ? (
            <span className="font-bold text-ink">Free</span>
          ) : (
            <>
              <span className="font-bold text-ink tabular-nums">{formatRupees(delivery)}</span>
              {freeAbovePaise > 0 ? (
                <span className="block text-[10px] text-muted-foreground">Free at {formatRupees(freeAbovePaise)}+</span>
              ) : null}
            </>
          )}
        </span>
      </div>
      <div className="mt-1 flex justify-between border-t border-border pt-2.5 text-sm font-bold text-ink">
        <span>Total estimate</span>
        <span className="tabular-nums">{formatRupees(estimate)}</span>
      </div>
      <p className="text-[11px] text-muted-foreground">
        {deliveryChargePaise == null
          ? "Checkout adds the delivery charge for your locality. The shop confirms the payable total."
          : "The shop confirms the payable total."}
      </p>
    </div>
  )
}

function PlaceOrderBar({
  pending,
  disabled,
  estimate,
  detail,
}: {
  pending: boolean
  disabled: boolean
  estimate: number
  detail: string
}) {
  return (
    <div id="cart-bar" data-surface="ink" className="fixed inset-x-0 bottom-0 z-40 border-t-2 border-turmeric bg-ink pb-[env(safe-area-inset-bottom)] text-card lg:hidden">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-2.5">
        <div className="min-w-0">
          <p className="text-sm font-bold tabular-nums">{formatRupees(estimate)}</p>
          <p className="truncate text-[11px] text-turmeric">{detail}</p>
        </div>
        <PlaceOrderButton pending={pending} disabled={disabled} className="inline-flex shrink-0" />
      </div>
    </div>
  )
}

function PlaceOrderButton({
  pending,
  disabled,
  className = "",
}: {
  pending: boolean
  disabled: boolean
  className?: string
}) {
  return (
    <button
      type="submit"
      disabled={disabled}
      className={`min-h-11 items-center justify-center rounded-full bg-turmeric px-5 text-xs font-bold text-ink hover:bg-turmeric/90 disabled:opacity-50 ${className}`}
    >
      {pending ? "Placing order…" : "Place order"}
    </button>
  )
}

function deliveryAmountPaise(subtotal: number, freeAbovePaise: number, deliveryChargePaise: number | null) {
  if (deliveryChargePaise == null) return null
  if (freeAbovePaise > 0 && subtotal > 0 && subtotal >= freeAbovePaise) return 0
  return deliveryChargePaise
}
