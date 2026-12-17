"use client"

import { useId, useState } from "react"
import { Button } from "@/components/ui/button"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"

type ServedLocality = { locality: string }

export function PinCheck({
  label,
  action,
  choose,
  yes,
  no,
  localityNo,
  tone = "card",
  freeDeliveryLabel,
}: {
  label: string
  action: string
  choose: string
  yes: string
  no: string
  localityNo: string
  tone?: "card" | "strip"
  freeDeliveryLabel?: string
}) {
  const pinId = useId()
  const localityId = useId()
  const [pin, setPin] = useState("")
  const [localities, setLocalities] = useState<ServedLocality[]>([])
  const [choice, setChoice] = useState("")
  const [message, setMessage] = useState("")
  const [confirmed, setConfirmed] = useState(false)
  const [editing, setEditing] = useState(true)

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault()
    setChoice("")
    setMessage("")
    setConfirmed(false)
    const response = await fetch(`/api/delivery/check?pin=${encodeURIComponent(pin)}`)
    const body = (await response.json()) as { localities: ServedLocality[] }
    const served = body.localities ?? []
    setLocalities(served)
    if (served.length === 0) setMessage(no)
  }

  // A PIN can cover places we do not serve, so delivery is confirmed only for the chosen locality.
  async function onChoose(locality: string) {
    setChoice(locality)
    if (!locality) {
      setMessage("")
      setConfirmed(false)
      return
    }
    const response = await fetch(
      `/api/delivery/check?pin=${encodeURIComponent(pin)}&locality=${encodeURIComponent(locality)}`,
    )
    const body = (await response.json()) as { covered?: boolean }
    const covered = Boolean(body.covered)
    setConfirmed(covered)
    setEditing(!covered)
    setMessage(covered ? `${yes} ${locality}` : localityNo)
  }

  const strip = tone === "strip"

  function onPinChange(value: string) {
    setPin(value)
    setLocalities([])
    setChoice("")
    setMessage("")
    setConfirmed(false)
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
      <form onSubmit={onSubmit} className="flex flex-col gap-2">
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
        {localities.length > 0 ? (
          <Field>
            <FieldLabel htmlFor={localityId} className="text-card">{choose}</FieldLabel>
            <select
              id={localityId}
              name="locality"
              value={choice}
              onChange={(event) => void onChoose(event.target.value)}
              className="min-h-11 w-full rounded-xl border border-input bg-card px-2.5 text-base text-ink"
            >
              <option value="">{choose}</option>
              {localities.map((row) => (
                <option key={row.locality} value={row.locality}>{row.locality}</option>
              ))}
            </select>
          </Field>
        ) : null}
        {message ? <p role="status" className="rounded-xl bg-card px-3 py-2 text-sm leading-normal text-ink">{message}</p> : null}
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
      {localities.length > 0 ? (
        <Field>
          <FieldLabel htmlFor={localityId}>{choose}</FieldLabel>
          <select
            id={localityId}
            name="locality"
            value={choice}
            onChange={(event) => void onChoose(event.target.value)}
            className="min-h-11 w-full rounded-xl border border-input bg-card px-2.5 text-base text-ink"
          >
            <option value="">{choose}</option>
            {localities.map((row) => (
              <option key={row.locality} value={row.locality}>{row.locality}</option>
            ))}
          </select>
        </Field>
      ) : null}
      {message ? <p role="status" className="text-sm leading-normal text-foreground">{message}</p> : null}
    </form>
  )
}

function PinIcon() {
  return (
    <svg className="size-4 shrink-0 text-turmeric" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M12 21s-6-5.5-6-10a6 6 0 1 1 12 0c0 4.5-6 10-6 10z" />
      <circle cx="12" cy="11" r="2" />
    </svg>
  )
}
