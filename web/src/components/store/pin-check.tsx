"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"

export function PinCheck({
  label,
  action,
  yes,
  no,
}: {
  label: string
  action: string
  yes: string
  no: string
}) {
  const [pin, setPin] = useState("")
  const [message, setMessage] = useState("")

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault()
    const response = await fetch(`/api/delivery/check?pin=${encodeURIComponent(pin)}`)
    const body = (await response.json()) as { localities: { locality: string }[] }
    setMessage(body.localities.length ? `${yes} ${body.localities.map((row) => row.locality).join(", ")}` : no)
  }

  return (
    <form onSubmit={onSubmit}>
      <FieldGroup className="sm:flex-row sm:items-end">
        <Field className="flex-1">
          <FieldLabel htmlFor="pin">{label}</FieldLabel>
          <Input
            id="pin"
            name="pin"
            inputMode="numeric"
            autoComplete="postal-code"
            maxLength={6}
            value={pin}
            onChange={(event) => setPin(event.target.value)}
            className="min-h-12 bg-card"
          />
        </Field>
        <Button type="submit" className="min-h-12">{action}</Button>
      </FieldGroup>
      {message ? <p className="text-sm text-muted-foreground">{message}</p> : null}
    </form>
  )
}
