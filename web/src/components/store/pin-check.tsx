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
}: {
  label: string
  action: string
  choose: string
  yes: string
  no: string
  localityNo: string
}) {
  const pinId = useId()
  const localityId = useId()
  const [pin, setPin] = useState("")
  const [localities, setLocalities] = useState<ServedLocality[]>([])
  const [choice, setChoice] = useState("")
  const [message, setMessage] = useState("")

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault()
    setChoice("")
    setMessage("")
    const response = await fetch(`/api/delivery/check?pin=${encodeURIComponent(pin)}`)
    const body = (await response.json()) as { localities: ServedLocality[] }
    const served = body.localities ?? []
    setLocalities(served)
    if (served.length === 0) setMessage(no)
  }

  async function onChoose(locality: string) {
    setChoice(locality)
    if (!locality) {
      setMessage("")
      return
    }
    const response = await fetch(
      `/api/delivery/check?pin=${encodeURIComponent(pin)}&locality=${encodeURIComponent(locality)}`,
    )
    const body = (await response.json()) as { covered?: boolean }
    setMessage(body.covered ? `${yes} ${locality}` : localityNo)
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3">
      <FieldGroup className="sm:flex-row sm:items-end">
        <Field className="flex-1">
          <FieldLabel htmlFor={pinId}>{label}</FieldLabel>
          <Input
            id={pinId}
            name="pin"
            inputMode="numeric"
            autoComplete="postal-code"
            maxLength={6}
            value={pin}
            onChange={(event) => {
              setPin(event.target.value)
              setLocalities([])
              setChoice("")
              setMessage("")
            }}
            className="min-h-12 bg-card"
          />
        </Field>
        <Button type="submit" className="min-h-12">{action}</Button>
      </FieldGroup>
      {localities.length > 0 ? (
        <Field>
          <FieldLabel htmlFor={localityId}>{choose}</FieldLabel>
          <select
            id={localityId}
            name="locality"
            value={choice}
            onChange={(event) => void onChoose(event.target.value)}
            className="min-h-12 w-full rounded-lg border border-input bg-card px-2.5 text-base"
          >
            <option value="">{choose}</option>
            {localities.map((row) => (
              <option key={row.locality} value={row.locality}>{row.locality}</option>
            ))}
          </select>
        </Field>
      ) : null}
      {message ? <p className="text-sm text-muted-foreground">{message}</p> : null}
    </form>
  )
}
