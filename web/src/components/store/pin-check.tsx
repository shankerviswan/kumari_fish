"use client"

import { useEffect, useId, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { courierFeeIsFree } from "@/lib/deliveryAmount"
import { formatRupees } from "@/lib/money"
import { buildWhatsappHref } from "@/lib/whatsapp"
import type { StoreCopy } from "@/server/catalogue"

const INDIAN_PIN_RE = /^[1-9][0-9]{5}$/

type ServedLocality = { locality: string; chargePaise?: number; freeAbovePaise?: number }
type CourierOption = {
  courierChargePaise: number
  courierFreeAbovePaise: number
  courierEtaText: string
}
export type DeliveryMode = "courier" | "local"
export type DeliveryArea = {
  pin: string
  locality: string
  mode: DeliveryMode
  chargePaise?: number
  freeAbovePaise?: number
}
export type UnservedHelp = {
  address: string
  hours?: string
  directionsLabel: string
  whatsappHref?: string
  whatsappLabel?: string
  title: string
}

export function buildUnservedHelp(copy: StoreCopy): UnservedHelp {
  const rawTitle = copy.text["home.outOfZoneTitle"]?.trim()
  const rawWhatsapp = copy.text["home.whatsapp"]?.trim()
  const hours = copy.orderHours.trim()

  return {
    title: rawTitle && rawTitle !== "home.outOfZoneTitle" ? rawTitle : "Outside our delivery zones",
    address: copy.address.trim(),
    hours: hours || undefined,
    directionsLabel: "Get directions",
    whatsappHref: buildWhatsappHref(copy.whatsappE164) ?? undefined,
    whatsappLabel: rawWhatsapp && rawWhatsapp !== "home.whatsapp" ? rawWhatsapp : "Ask on WhatsApp",
  }
}

function formatCourierSummary(option: CourierOption): string {
  const fee =
    courierFeeIsFree(option.courierChargePaise, option.courierFreeAbovePaise)
      ? "Free"
      : option.courierFreeAbovePaise > 0
        ? `${formatRupees(option.courierChargePaise)} (Free above ${formatRupees(option.courierFreeAbovePaise)})`
        : formatRupees(option.courierChargePaise)
  const eta = option.courierEtaText.trim()
  return eta ? `All-India Courier · ${fee} · ${eta}` : `All-India Courier · ${fee}`
}

const DELIVERY_AREA_KEY = "kumari.deliveryArea"
export const DELIVERY_AREA_EVENT = "kumari:delivery-area-changed"

export function readSavedDeliveryArea(): DeliveryArea | null {
  if (typeof window === "undefined") return null
  try {
    const raw = window.sessionStorage.getItem(DELIVERY_AREA_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<DeliveryArea> | null
    if (!parsed || typeof parsed.pin !== "string" || !parsed.pin.trim()) return null
    const pin = parsed.pin.trim()
    if (parsed.mode === "courier") {
      return { pin, locality: "", mode: "courier" }
    }
    // Backwards compatibility: treat saved values without `mode` as "local" when locality is present.
    if (typeof parsed.locality === "string" && parsed.locality.trim()) {
      return {
        pin,
        locality: parsed.locality.trim(),
        mode: "local",
        ...(typeof parsed.chargePaise === "number" ? { chargePaise: parsed.chargePaise } : {}),
        ...(typeof parsed.freeAbovePaise === "number"
          ? { freeAbovePaise: parsed.freeAbovePaise }
          : {}),
      }
    }
    return null
  } catch {
    return null
  }
}

export function saveDeliveryArea(area: DeliveryArea) {
  if (typeof window === "undefined") return
  try {
    window.sessionStorage.setItem(DELIVERY_AREA_KEY, JSON.stringify(area))
  } catch {
    // Ignore storage errors (e.g. restricted browsing contexts).
  }
  window.dispatchEvent(new CustomEvent<DeliveryArea | null>(DELIVERY_AREA_EVENT, { detail: area }))
}

export function clearSavedDeliveryArea() {
  if (typeof window === "undefined") return
  try {
    window.sessionStorage.removeItem(DELIVERY_AREA_KEY)
  } catch {
    // Ignore storage errors.
  }
  window.dispatchEvent(new CustomEvent<DeliveryArea | null>(DELIVERY_AREA_EVENT, { detail: null }))
}

export function PinCheck({
  label,
  action,
  choose,
  yes,
  no,
  localityNo,
  tone = "card",
  freeDeliveryLabel,
  onConfirmed,
  unservedHelp,
}: {
  label: string
  action: string
  choose: string
  yes: string
  no: string
  localityNo: string
  tone?: "card" | "strip" | "header"
  freeDeliveryLabel?: string
  onConfirmed?: (info: DeliveryArea | null) => void
  unservedHelp?: UnservedHelp
}) {
  const pinId = useId()
  const localityId = useId()
  const [pin, setPin] = useState("")
  const [localities, setLocalities] = useState<ServedLocality[]>([])
  const [courierOption, setCourierOption] = useState<CourierOption | null>(null)
  const [choice, setChoice] = useState("")
  const [message, setMessage] = useState("")
  const [confirmed, setConfirmed] = useState(false)
  const [unserved, setUnserved] = useState(false)
  const [editing, setEditing] = useState(true)
  const onConfirmedRef = useRef(onConfirmed)
  onConfirmedRef.current = onConfirmed
  const yesRef = useRef(yes)
  yesRef.current = yes
  const ignoreNextEventRef = useRef(false)

  function persistArea(area: DeliveryArea | null) {
    ignoreNextEventRef.current = true
    try {
      if (area) {
        saveDeliveryArea(area)
      } else {
        clearSavedDeliveryArea()
      }
    } finally {
      ignoreNextEventRef.current = false
    }
  }

  useEffect(() => {
    const saved = readSavedDeliveryArea()
    if (saved) {
      setPin(saved.pin)
      setChoice(saved.locality)
      setConfirmed(true)
      setEditing(false)
      setMessage(
        saved.mode === "courier" ? "All-India Courier" : `${yesRef.current} ${saved.locality}`,
      )
      onConfirmedRef.current?.(saved)
    }

    const onAreaChanged = (event: Event) => {
      if (ignoreNextEventRef.current) return
      const next = (event as CustomEvent<DeliveryArea | null>).detail ?? null
      if (next) {
        setPin(next.pin)
        setChoice(next.locality)
        setLocalities([])
        setCourierOption(null)
        setConfirmed(true)
        setUnserved(false)
        setEditing(false)
        setMessage(
          next.mode === "courier" ? "All-India Courier" : `${yesRef.current} ${next.locality}`,
        )
      } else {
        setPin("")
        setChoice("")
        setLocalities([])
        setCourierOption(null)
        setConfirmed(false)
        setUnserved(false)
        setEditing(true)
        setMessage("")
      }
    }
    window.addEventListener(DELIVERY_AREA_EVENT, onAreaChanged)
    return () => window.removeEventListener(DELIVERY_AREA_EVENT, onAreaChanged)
  }, [])

  function confirmCourier(trimmedPin: string, option: CourierOption) {
    const area: DeliveryArea = { pin: trimmedPin, locality: "", mode: "courier" }
    setLocalities([])
    setCourierOption(null)
    setChoice("")
    setConfirmed(true)
    setUnserved(false)
    setEditing(false)
    setMessage(formatCourierSummary(option))
    persistArea(area)
    onConfirmed?.(area)
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault()
    const trimmed = pin.trim()
    setChoice("")
    setMessage("")
    setConfirmed(false)
    setUnserved(false)
    setLocalities([])
    setCourierOption(null)

    if (!INDIAN_PIN_RE.test(trimmed)) {
      setMessage("Enter a valid 6-digit Indian PIN code (cannot start with 0).")
      return
    }

    const response = await fetch(`/api/delivery/check?pin=${encodeURIComponent(trimmed)}`)
    const body = (await response.json()) as {
      localities?: ServedLocality[]
      courierAvailable?: boolean
      courierChargePaise?: number
      courierFreeAbovePaise?: number
      courierEtaText?: string
    }
    const served = body.localities ?? []
    const courierAvailable = Boolean(body.courierAvailable)
    const option: CourierOption = {
      courierChargePaise: body.courierChargePaise ?? 0,
      courierFreeAbovePaise: body.courierFreeAbovePaise ?? 0,
      courierEtaText: body.courierEtaText ?? "",
    }

    if (courierAvailable && served.length === 0) {
      confirmCourier(trimmed, option)
      return
    }

    if (courierAvailable && served.length > 0) {
      setCourierOption(option)
      setLocalities(served)
      setUnserved(false)
      return
    }

    setLocalities(served)
    if (served.length === 0) {
      setMessage(no)
      setUnserved(true)
    } else {
      setUnserved(false)
    }
  }

  // For direct local delivery, a PIN can cover places we do not serve, so delivery is confirmed only for the chosen locality.
  async function onChoose(locality: string) {
    setChoice(locality)
    if (!locality) {
      setMessage("")
      setConfirmed(false)
      persistArea(null)
      onConfirmed?.(null)
      return
    }
    const trimmed = pin.trim()
    const response = await fetch(
      `/api/delivery/check?pin=${encodeURIComponent(trimmed)}&locality=${encodeURIComponent(locality)}`,
    )
    const body = (await response.json()) as { covered?: boolean }
    const covered = Boolean(body.covered)
    setConfirmed(covered)
    setEditing(!covered)
    if (covered) {
      const matched = localities.find((row) => row.locality === locality)
      const area: DeliveryArea = {
        pin: trimmed,
        locality,
        mode: "local",
        ...(typeof matched?.chargePaise === "number" ? { chargePaise: matched.chargePaise } : {}),
        ...(typeof matched?.freeAbovePaise === "number"
          ? { freeAbovePaise: matched.freeAbovePaise }
          : {}),
      }
      setCourierOption(null)
      persistArea(area)
      onConfirmed?.(area)
    } else {
      persistArea(null)
      onConfirmed?.(null)
    }
    setMessage(covered ? `${yes} ${locality}` : localityNo)
  }

  const strip = tone === "strip"
  const header = tone === "header"

  function onPinChange(value: string) {
    setPin(value)
    setLocalities([])
    setCourierOption(null)
    setChoice("")
    setMessage("")
    setConfirmed(false)
    setUnserved(false)
    persistArea(null)
    onConfirmed?.(null)
  }

  if (header && confirmed && !editing) {
    return (
      <div className="flex items-center justify-between gap-2">
        <p role="status" className="min-w-0 text-xs leading-snug text-ink">
          <span className="font-semibold">
            Delivering to <span className="font-bold tabular-nums">{pin}</span>
          </span>
          {freeDeliveryLabel ? <span className="text-muted-foreground"> · {freeDeliveryLabel}</span> : null}
          <span className="mt-0.5 block text-[11px] font-semibold text-ink">{message}</span>
        </p>
        <button
          type="button"
          className="min-h-11 shrink-0 rounded-full border border-border bg-card px-3 text-xs font-bold text-ink transition-colors hover:border-ink"
          onClick={() => setEditing(true)}
        >
          Change
        </button>
      </div>
    )
  }

  if (header) {
    return (
      <form onSubmit={onSubmit} className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor={pinId} className="flex shrink-0 items-center gap-1.5 text-xs font-semibold text-ink">
            <PinIcon className="text-ink" />
            <span>{label}</span>
          </label>
          <div className="flex items-center gap-1.5">
            <Input
              id={pinId}
              name="pin"
              inputMode="numeric"
              autoComplete="postal-code"
              maxLength={6}
              value={pin}
              onChange={(event) => onPinChange(event.target.value)}
              className="h-11 w-28 min-h-11 rounded-full border-border bg-card px-3 text-xs font-bold text-ink tabular-nums"
            />
            <Button
              type="submit"
              className="h-11 min-h-11 shrink-0 rounded-full border border-ink bg-turmeric px-4 text-xs font-bold text-ink hover:bg-turmeric/90"
            >
              {action}
            </Button>
          </div>
        </div>
        <DeliveryChoicePicker
          localityId={localityId}
          choose={choose}
          localities={localities}
          choice={choice}
          courierOption={courierOption}
          onConfirmCourier={() => courierOption && confirmCourier(pin.trim(), courierOption)}
          onChoose={(value) => void onChoose(value)}
        />
        {message ? (
          <p role="status" className="rounded-xl border border-border bg-card px-3 py-2 text-xs leading-normal font-medium text-ink">
            {message}
          </p>
        ) : null}
        {unserved && unservedHelp ? <UnservedHelpPanel help={unservedHelp} pin={pin} /> : null}
      </form>
    )
  }

  if (strip && confirmed && !editing) {
    return (
      <div className="flex items-center justify-between gap-3">
        <p role="status" className="text-sm leading-snug text-card">
          Delivering to <span className="font-bold text-turmeric tabular-nums">{pin}</span>
          {freeDeliveryLabel ? <span className="text-card/90"> · {freeDeliveryLabel}</span> : null}
          <span className="mt-0.5 block text-xs text-turmeric">{message}</span>
        </p>
        <button
          type="button"
          className="min-h-11 shrink-0 rounded-full border border-card/30 px-4 text-xs font-bold text-card"
          onClick={() => setEditing(true)}
        >
          Change
        </button>
      </div>
    )
  }

  if (strip) {
    return (
      <form onSubmit={onSubmit} className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor={pinId} className="flex items-center gap-1.5 text-xs font-semibold text-card">
            <PinIcon />
            <span>{label}</span>
          </label>
          <div className="flex items-center gap-1.5">
            <Input
              id={pinId}
              name="pin"
              inputMode="numeric"
              autoComplete="postal-code"
              maxLength={6}
              value={pin}
              onChange={(event) => onPinChange(event.target.value)}
              className="h-11 w-28 min-h-11 border-0 bg-card px-3 text-xs font-bold text-ink tabular-nums"
            />
            <Button type="submit" className="h-11 min-h-11 shrink-0 bg-turmeric px-3.5 text-xs font-bold text-ink hover:bg-turmeric/90">
              {action}
            </Button>
          </div>
        </div>
        <DeliveryChoicePicker
          localityId={localityId}
          choose={choose}
          localities={localities}
          choice={choice}
          courierOption={courierOption}
          onConfirmCourier={() => courierOption && confirmCourier(pin.trim(), courierOption)}
          onChoose={(value) => void onChoose(value)}
          darkSurface
        />
        {message ? <p role="status" className="rounded-xl bg-card px-3 py-2 text-sm leading-normal text-ink">{message}</p> : null}
        {unserved && unservedHelp ? <UnservedHelpPanel help={unservedHelp} pin={pin} /> : null}
      </form>
    )
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3">
      <FieldGroup className="sm:flex-row sm:items-end">
        <Field className="min-w-0 flex-1">
          <FieldLabel htmlFor={pinId}>{label}</FieldLabel>
          <Input
            id={pinId}
            name="pin"
            inputMode="numeric"
            autoComplete="postal-code"
            maxLength={6}
            value={pin}
            onChange={(event) => onPinChange(event.target.value)}
            className="min-h-11 bg-card text-ink"
          />
        </Field>
        <Button type="submit" className="h-auto min-h-12 w-full whitespace-normal sm:w-auto">{action}</Button>
      </FieldGroup>
      <DeliveryChoicePicker
        localityId={localityId}
        choose={choose}
        localities={localities}
        choice={choice}
        courierOption={courierOption}
        onConfirmCourier={() => courierOption && confirmCourier(pin.trim(), courierOption)}
        onChoose={(value) => void onChoose(value)}
      />
      {message ? <p role="status" className="text-sm leading-normal text-foreground">{message}</p> : null}
      {unserved && unservedHelp ? <UnservedHelpPanel help={unservedHelp} pin={pin} /> : null}
    </form>
  )
}

function DeliveryChoicePicker({
  localityId,
  choose,
  localities,
  choice,
  courierOption,
  onConfirmCourier,
  onChoose,
  darkSurface = false,
}: {
  localityId: string
  choose: string
  localities: ServedLocality[]
  choice: string
  courierOption: CourierOption | null
  onConfirmCourier: () => void
  onChoose: (locality: string) => void
  darkSurface?: boolean
}) {
  if (localities.length === 0) return null

  if (!courierOption) {
    return (
      <Field>
        <FieldLabel htmlFor={localityId} className={darkSurface ? "text-card" : "text-xs font-semibold text-ink"}>
          {choose}
        </FieldLabel>
        <select
          id={localityId}
          name="locality"
          value={choice}
          onChange={(event) => onChoose(event.target.value)}
          className="min-h-11 w-full rounded-xl border border-border bg-card px-2.5 text-base text-ink"
        >
          <option value="">{choose}</option>
          {localities.map((row) => (
            <option key={row.locality} value={row.locality}>{row.locality}</option>
          ))}
        </select>
      </Field>
    )
  }

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-col gap-2 rounded-xl border border-ink bg-secondary p-3 text-xs text-ink">
        <div>
          <p className="font-bold text-ink">All-India Courier (Default)</p>
          <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
            {formatCourierSummary(courierOption)}
          </p>
        </div>
        <button
          type="button"
          onClick={onConfirmCourier}
          className="inline-flex min-h-10 items-center justify-center rounded-full bg-turmeric px-4 text-xs font-bold text-ink hover:bg-turmeric/90"
        >
          Use All-India Courier
        </button>
      </div>

      <div className="flex flex-col gap-1.5 rounded-xl border border-border bg-card p-3 text-xs text-ink">
        <label htmlFor={localityId} className="font-bold text-ink">
          Local Direct Delivery (Optional)
        </label>
        <select
          id={localityId}
          name="locality"
          value={choice}
          onChange={(event) => onChoose(event.target.value)}
          className="min-h-11 w-full rounded-xl border border-border bg-background px-2.5 text-sm text-ink"
        >
          <option value="">{choose}</option>
          {localities.map((row) => (
            <option key={row.locality} value={row.locality}>{row.locality}</option>
          ))}
        </select>
      </div>
    </div>
  )
}

function UnservedHelpPanel({ help, pin }: { help: UnservedHelp; pin: string }) {
  const address = help.address.trim()
  const hours = help.hours?.trim()
  const baseWhatsapp = help.whatsappHref?.trim()
  // Pre-fill the PIN so the shop sees where the enquiry is from. This is an enquiry, not an order.
  const whatsappHref = baseWhatsapp && pin
    ? `${baseWhatsapp}?text=${encodeURIComponent(`Hi, I'm at PIN ${pin}. Is delivery possible to my area?`)}`
    : baseWhatsapp

  return (
    <div className="flex flex-col gap-2 rounded-xl border border-border bg-card p-3 text-xs text-ink">
      <p className="font-bold text-ink">{help.title}</p>
      {address ? <p className="leading-relaxed text-muted-foreground">{address}</p> : null}
      {hours ? <p className="text-muted-foreground">{hours}</p> : null}
      {address || whatsappHref ? (
        <div className="flex flex-wrap items-center gap-3 pt-1">
          {address ? (
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-11 items-center font-bold text-ink underline"
            >
              {help.directionsLabel}
            </a>
          ) : null}
          {whatsappHref ? (
            <a
              href={whatsappHref}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-11 items-center justify-center rounded-xl bg-whatsapp px-4 text-sm font-bold text-ink"
            >
              {help.whatsappLabel || "Ask on WhatsApp"}
            </a>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

function PinIcon({ className = "text-turmeric" }: { className?: string }) {
  return (
    <svg className={`size-4 shrink-0 ${className}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M12 21s-6-5.5-6-10a6 6 0 1 1 12 0c0 4.5-6 10-6 10z" />
      <circle cx="12" cy="11" r="2" />
    </svg>
  )
}
