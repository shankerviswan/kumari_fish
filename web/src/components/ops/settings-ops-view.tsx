"use client"

import { useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import {
  AlertCircleIcon,
  CalendarClockIcon,
  CheckCircle2Icon,
  ChevronDownIcon,
  ChevronUpIcon,
  MapPinIcon,
  PlusIcon,
  SaveIcon,
  StoreIcon,
  XIcon,
} from "lucide-react"
import { formatRupees } from "@/lib/money"
import type { OpsShopSettings, OpsSlot, OpsZone } from "@/server/opsSettings"

type Banner = {
  tone: "success" | "error"
  message: string
} | null

type SettingsTab = "slots" | "zones" | "shop"

function formatSlotCutoff(iso: string): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso))
}

function isoToIstDatetimeLocal(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ""
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date)
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? ""
  const hour = get("hour") === "24" ? "00" : get("hour")
  return `${get("year")}-${get("month")}-${get("day")}T${hour}:${get("minute")}`
}

function paiseToRupeesInput(paise: number): string {
  const rupees = paise / 100
  return Number.isInteger(rupees) ? String(rupees) : rupees.toFixed(2)
}

const RUPEE_PATTERN = /^\d+(?:\.\d{1,2})?$/

function rupeesInputToPaise(raw: string): number | null {
  const trimmed = raw.trim()
  if (trimmed === "" || !RUPEE_PATTERN.test(trimmed)) return null
  const num = Number(trimmed)
  if (!Number.isFinite(num) || num < 0) return null
  return Math.round(num * 100)
}

function parseWholeNumber(raw: string): number | null {
  const trimmed = raw.trim()
  if (trimmed === "" || !/^\d+$/.test(trimmed)) return null
  const num = Number(trimmed)
  if (!Number.isSafeInteger(num) || num < 0) return null
  return num
}

function defaultTomorrowDateIst(): string {
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000)
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(tomorrow)
  const year = parts.find((p) => p.type === "year")?.value ?? "2026"
  const month = parts.find((p) => p.type === "month")?.value ?? "01"
  const day = parts.find((p) => p.type === "day")?.value ?? "01"
  return `${year}-${month}-${day}`
}

async function postSettingsAction(
  payload: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const response = await fetch("/api/ops/settings", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  })
  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>
  if (!response.ok) {
    throw new Error(typeof data.error === "string" ? data.error : "Could not save changes.")
  }
  return data
}

function SectionFeedback({
  banner,
  onDismiss,
}: {
  banner: Banner
  onDismiss: () => void
}) {
  if (!banner) return null
  return (
    <div
      role={banner.tone === "error" ? "alert" : "status"}
      className={
        banner.tone === "error"
          ? "flex items-start justify-between gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs font-semibold text-destructive"
          : "flex items-start justify-between gap-2.5 rounded-xl border border-whatsapp/40 bg-whatsapp/15 px-3.5 py-2.5 text-xs font-semibold text-ink"
      }
    >
      <div className="flex items-start gap-2">
        {banner.tone === "error" ? (
          <AlertCircleIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        ) : (
          <CheckCircle2Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        )}
        <span>{banner.message}</span>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss message"
        className="-m-1 inline-flex min-h-8 min-w-8 shrink-0 items-center justify-center rounded-full opacity-70 hover:opacity-100"
      >
        <XIcon className="size-3.5" aria-hidden="true" />
      </button>
    </div>
  )
}

function ZoneRowCard({
  zone,
  onRefresh,
}: {
  zone: OpsZone
  onRefresh: () => void
}) {
  const [name, setName] = useState(zone.name)
  const [chargeRupees, setChargeRupees] = useState(() => paiseToRupeesInput(zone.chargePaise))
  const [freeAboveRupees, setFreeAboveRupees] = useState(() =>
    paiseToRupeesInput(zone.freeAbovePaise),
  )
  const [savingZone, setSavingZone] = useState(false)
  const [feedback, setFeedback] = useState<Banner>(null)

  const [newPin, setNewPin] = useState("")
  const [newLocality, setNewLocality] = useState("")
  const [addingLocality, setAddingLocality] = useState(false)
  const [removingId, setRemovingId] = useState<number | null>(null)

  useEffect(() => {
    setName(zone.name)
    setChargeRupees(paiseToRupeesInput(zone.chargePaise))
    setFreeAboveRupees(paiseToRupeesInput(zone.freeAbovePaise))
  }, [zone.name, zone.chargePaise, zone.freeAbovePaise])

  async function handleSaveZone(event: React.FormEvent) {
    event.preventDefault()
    const chargePaise = rupeesInputToPaise(chargeRupees)
    const freeAbovePaise = rupeesInputToPaise(freeAboveRupees)
    if (chargePaise === null || freeAbovePaise === null) {
      setFeedback({
        tone: "error",
        message:
          "Enter valid non-negative rupee amounts for delivery charge and free-delivery threshold.",
      })
      return
    }
    setSavingZone(true)
    try {
      await postSettingsAction({
        action: "updateZone",
        zoneId: zone.id,
        name,
        chargePaise,
        freeAbovePaise,
      })
      setFeedback({ tone: "success", message: `Saved delivery zone "${name.trim()}".` })
      onRefresh()
    } catch (error) {
      setFeedback({
        tone: "error",
        message: error instanceof Error ? error.message : "Could not update zone.",
      })
    } finally {
      setSavingZone(false)
    }
  }

  async function handleAddLocality(event: React.FormEvent) {
    event.preventDefault()
    setAddingLocality(true)
    try {
      const result = await postSettingsAction({
        action: "addLocality",
        zoneId: zone.id,
        pin: newPin,
        locality: newLocality,
      })
      if (result.added === false) {
        setFeedback({
          tone: "success",
          message: `${newPin.trim()} · ${newLocality.trim()} is already listed.`,
        })
      } else {
        setFeedback({
          tone: "success",
          message: `Added ${newPin.trim()} · ${newLocality.trim()} to ${zone.name}.`,
        })
      }
      setNewPin("")
      setNewLocality("")
      onRefresh()
    } catch (error) {
      setFeedback({
        tone: "error",
        message: error instanceof Error ? error.message : "Could not add locality.",
      })
    } finally {
      setAddingLocality(false)
    }
  }

  async function handleDeleteLocality(localityId: number, label: string) {
    if (!window.confirm(`Remove ${label} from ${zone.name}?`)) {
      return
    }
    setRemovingId(localityId)
    try {
      await postSettingsAction({
        action: "deleteLocality",
        localityId,
      })
      setFeedback({ tone: "success", message: `Removed ${label}.` })
      onRefresh()
    } catch (error) {
      setFeedback({
        tone: "error",
        message: error instanceof Error ? error.message : "Could not remove locality.",
      })
    } finally {
      setRemovingId(null)
    }
  }

  return (
    <div className="rounded-xl border border-border bg-background/60 p-4">
      <form
        onSubmit={handleSaveZone}
        className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12 lg:items-end"
      >
        <label className="block lg:col-span-4">
          <span className="text-xs font-bold text-ink">Zone name</span>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mt-1 w-full rounded-xl border border-border bg-card px-3 py-2 text-sm text-ink outline-none focus:border-ink"
          />
        </label>

        <label className="block lg:col-span-3">
          <span className="text-xs font-bold text-ink">Delivery charge (₹)</span>
          <input
            type="number"
            min={0}
            step="0.01"
            inputMode="decimal"
            required
            value={chargeRupees}
            onChange={(e) => setChargeRupees(e.target.value)}
            className="mt-1 w-full rounded-xl border border-border bg-card px-3 py-2 text-sm text-ink tabular-nums outline-none focus:border-ink"
          />
        </label>

        <label className="block lg:col-span-3">
          <span className="text-xs font-bold text-ink">Free delivery above (₹)</span>
          <input
            type="number"
            min={0}
            step="0.01"
            inputMode="decimal"
            required
            value={freeAboveRupees}
            onChange={(e) => setFreeAboveRupees(e.target.value)}
            className="mt-1 w-full rounded-xl border border-border bg-card px-3 py-2 text-sm text-ink tabular-nums outline-none focus:border-ink"
          />
        </label>

        <div className="lg:col-span-2">
          <button
            type="submit"
            disabled={savingZone}
            className="inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-full bg-ink px-4 text-xs font-bold text-card transition-colors hover:bg-ink/90 disabled:opacity-50"
          >
            <SaveIcon className="size-3.5" aria-hidden="true" />
            <span>{savingZone ? "Saving..." : "Save zone"}</span>
          </button>
        </div>
      </form>

      <div className="mt-4 border-t border-border/70 pt-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-bold tracking-wide text-muted-foreground uppercase">
            Served Localities ({zone.localities.length})
          </p>
          <p className="text-xs text-muted-foreground">
            Current fee: {formatRupees(zone.chargePaise)} &middot; Free above{" "}
            {formatRupees(zone.freeAbovePaise)}
          </p>
        </div>

        {zone.localities.length === 0 ? (
          <p className="mt-2 text-xs text-muted-foreground">
            No localities assigned to this zone yet.
          </p>
        ) : (
          <div className="mt-2.5 flex flex-wrap gap-2">
            {zone.localities.map((loc) => {
              const label = `${loc.pin} · ${loc.locality}`
              const isRemoving = removingId === loc.id
              return (
                <span
                  key={loc.id}
                  className="inline-flex items-center gap-1 rounded-full border border-border bg-card py-0.5 pr-1 pl-3 text-xs font-semibold text-ink"
                >
                  <span className="tabular-nums">{loc.pin}</span>
                  <span className="text-muted-foreground">&middot;</span>
                  <span>{loc.locality}</span>
                  <button
                    type="button"
                    onClick={() => handleDeleteLocality(loc.id, label)}
                    disabled={isRemoving}
                    aria-label={`Remove ${label}`}
                    className="inline-flex min-h-8 min-w-8 items-center justify-center rounded-full p-1.5 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive disabled:opacity-50"
                  >
                    <XIcon className="size-3.5" aria-hidden="true" />
                  </button>
                </span>
              )
            })}
          </div>
        )}

        <form
          onSubmit={handleAddLocality}
          className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center"
        >
          <input
            type="text"
            inputMode="numeric"
            pattern="\d{6}"
            maxLength={6}
            required
            placeholder="6-digit PIN"
            aria-label={`PIN for ${zone.name}`}
            value={newPin}
            onChange={(e) => setNewPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
            className="w-full rounded-xl border border-border bg-card px-3 py-2 text-xs text-ink tabular-nums outline-none focus:border-ink sm:w-36"
          />
          <input
            type="text"
            required
            placeholder="Locality name (e.g. Vadasery)"
            aria-label={`Locality name for ${zone.name}`}
            value={newLocality}
            onChange={(e) => setNewLocality(e.target.value)}
            className="w-full flex-1 rounded-xl border border-border bg-card px-3 py-2 text-xs text-ink outline-none focus:border-ink"
          />
          <button
            type="submit"
            disabled={addingLocality}
            className="inline-flex min-h-9 shrink-0 items-center justify-center gap-1.5 rounded-full border border-ink bg-card px-3.5 text-xs font-bold text-ink transition-colors hover:bg-secondary disabled:opacity-50"
          >
            <PlusIcon className="size-3.5" aria-hidden="true" />
            <span>{addingLocality ? "Adding..." : "Add locality"}</span>
          </button>
        </form>
      </div>

      {feedback ? (
        <div className="mt-3">
          <SectionFeedback banner={feedback} onDismiss={() => setFeedback(null)} />
        </div>
      ) : null}
    </div>
  )
}

function SlotRow({
  slot,
  onRefresh,
}: {
  slot: OpsSlot
  onRefresh: () => void
}) {
  const initialCutoffLocal = useMemo(() => isoToIstDatetimeLocal(slot.cutoffAt), [slot.cutoffAt])
  const [capacityInput, setCapacityInput] = useState(String(slot.capacity))
  const [cutoffInput, setCutoffInput] = useState(initialCutoffLocal)
  const [savingSlot, setSavingSlot] = useState(false)
  const [toggling, setToggling] = useState(false)
  const [feedback, setFeedback] = useState<Banner>(null)

  useEffect(() => {
    setCapacityInput(String(slot.capacity))
    setCutoffInput(isoToIstDatetimeLocal(slot.cutoffAt))
  }, [slot.capacity, slot.cutoffAt])

  const parsedCapacity = parseWholeNumber(capacityInput)
  const cutoffChanged = cutoffInput !== initialCutoffLocal
  const isDirty = parsedCapacity !== slot.capacity || cutoffChanged

  async function handleSaveSlot(event: React.FormEvent) {
    event.preventDefault()
    const parsed = parseWholeNumber(capacityInput)
    if (parsed === null) {
      setFeedback({ tone: "error", message: "Capacity must be a non-negative whole number." })
      return
    }
    if (!cutoffInput.trim()) {
      setFeedback({ tone: "error", message: "Cutoff date and time are required." })
      return
    }

    setSavingSlot(true)
    try {
      const payload: Record<string, unknown> = {
        action: "updateSlot",
        slotId: slot.id,
        capacity: parsed,
      }
      if (cutoffChanged) {
        payload.cutoffAt = cutoffInput
      }
      const result = (await postSettingsAction(payload)) as { slot?: OpsSlot }
      const reopened = !slot.active && Boolean(result.slot?.active)
      setFeedback({
        tone: "success",
        message: reopened
          ? `Reopened "${slot.name}" with cutoff ${formatSlotCutoff(result.slot!.cutoffAt)} and capacity ${parsed}.`
          : `Saved "${slot.name}" (capacity ${parsed}${cutoffChanged ? `, cutoff updated` : ""}).`,
      })
      onRefresh()
    } catch (error) {
      setFeedback({
        tone: "error",
        message: error instanceof Error ? error.message : "Could not update delivery slot.",
      })
    } finally {
      setSavingSlot(false)
    }
  }

  async function handleToggleActive() {
    setToggling(true)
    try {
      const nextActive = !slot.active
      const payload: Record<string, unknown> = {
        action: "updateSlot",
        slotId: slot.id,
      }

      if (nextActive) {
        // If staff already picked a future cutoff time in the input, honor it when reopening.
        const chosenDate = cutoffInput ? new Date(`${cutoffInput}:00+05:30`) : null
        if (chosenDate && !Number.isNaN(chosenDate.getTime()) && chosenDate.getTime() > Date.now()) {
          payload.cutoffAt = cutoffInput
        } else {
          payload.active = true
        }
      } else {
        payload.active = false
      }

      const result = (await postSettingsAction(payload)) as { slot?: OpsSlot }
      setFeedback({
        tone: "success",
        message: nextActive
          ? result.slot
            ? `Reopened "${slot.name}" until ${formatSlotCutoff(result.slot.cutoffAt)}.`
            : `Reopened "${slot.name}".`
          : `Closed "${slot.name}" to new orders.`,
      })
      onRefresh()
    } catch (error) {
      setFeedback({
        tone: "error",
        message: error instanceof Error ? error.message : "Could not update slot status.",
      })
    } finally {
      setToggling(false)
    }
  }

  return (
    <li className="space-y-2.5 py-3.5">
      <div className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-bold text-ink">{slot.name}</span>
            <span
              className={
                slot.active
                  ? "rounded-full border border-whatsapp/40 bg-whatsapp/15 px-2.5 py-0.5 text-[11px] font-bold text-ink"
                  : "rounded-full border border-border bg-muted px-2.5 py-0.5 text-[11px] font-bold text-muted-foreground"
              }
            >
              {slot.active ? "Open" : "Closed"}
            </span>
          </div>
          <p className="text-xs text-muted-foreground">
            Cutoff:{" "}
            <span className="font-semibold text-ink">{formatSlotCutoff(slot.cutoffAt)}</span>{" "}
            &middot;{" "}
            <span className="tabular-nums">
              {slot.booked} / {slot.capacity} booked
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-2">
          <form onSubmit={handleSaveSlot} className="flex flex-wrap items-end gap-2">
            <label className="block space-y-1" htmlFor={`slot-cutoff-${slot.id}`}>
              <span className="block text-[10px] font-bold tracking-wide text-muted-foreground uppercase">
                Cutoff (IST)
              </span>
              <input
                id={`slot-cutoff-${slot.id}`}
                type="datetime-local"
                required
                value={cutoffInput}
                onChange={(e) => {
                  setCutoffInput(e.target.value)
                  setFeedback(null)
                }}
                className="min-h-9 rounded-xl border border-border bg-background px-2.5 py-1 text-xs font-semibold text-ink tabular-nums outline-none focus:border-ink"
              />
            </label>

            <label className="block space-y-1" htmlFor={`slot-cap-${slot.id}`}>
              <span className="block text-[10px] font-bold tracking-wide text-muted-foreground uppercase">
                Capacity
              </span>
              <input
                id={`slot-cap-${slot.id}`}
                type="number"
                min={slot.booked}
                step={1}
                value={capacityInput}
                onChange={(e) => {
                  setCapacityInput(e.target.value)
                  setFeedback(null)
                }}
                className="min-h-9 w-20 rounded-xl border border-border bg-background px-2.5 py-1 text-xs font-semibold text-ink tabular-nums outline-none focus:border-ink"
              />
            </label>

            <button
              type="submit"
              disabled={savingSlot || !isDirty}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-ink px-3.5 text-xs font-bold text-card transition-colors hover:bg-ink/90 disabled:opacity-40"
            >
              <SaveIcon className="size-3.5" aria-hidden="true" />
              <span>{savingSlot ? "Saving..." : "Save"}</span>
            </button>
          </form>

          <button
            type="button"
            onClick={handleToggleActive}
            disabled={toggling}
            className={
              slot.active
                ? "inline-flex min-h-9 items-center rounded-full border border-destructive/30 bg-destructive/10 px-3 text-xs font-bold text-destructive transition-colors hover:bg-destructive/15 disabled:opacity-50"
                : "inline-flex min-h-9 items-center rounded-full border border-ink/25 bg-secondary px-3 text-xs font-bold text-ink transition-colors hover:border-ink disabled:opacity-50"
            }
          >
            {toggling
              ? "Updating..."
              : slot.active
                ? "Close slot"
                : cutoffChanged
                  ? "Reopen"
                  : "Reopen (+4h)"}
          </button>
        </div>
      </div>

      <SectionFeedback banner={feedback} onDismiss={() => setFeedback(null)} />
    </li>
  )
}

export function SettingsOpsView({
  shop,
  zones,
  slots,
}: {
  shop: OpsShopSettings
  zones: OpsZone[]
  slots: OpsSlot[]
}) {
  const router = useRouter()
  const [activeTab, setActiveTab] = useState<SettingsTab>("slots")
  const [showPastSlots, setShowPastSlots] = useState(false)

  const [shopBanner, setShopBanner] = useState<Banner>(null)
  const [addSlotBanner, setAddSlotBanner] = useState<Banner>(null)
  const [addZoneBanner, setAddZoneBanner] = useState<Banner>(null)

  const [brandName, setBrandName] = useState(shop.brandName)
  const [address, setAddress] = useState(shop.address)
  const [orderHours, setOrderHours] = useState(shop.orderHours)
  const [phoneDisplay, setPhoneDisplay] = useState(shop.phoneDisplay)
  const [whatsappE164, setWhatsappE164] = useState(shop.whatsappE164)
  const [fssai, setFssai] = useState(shop.fssai)
  const [onlinePaymentsEnabled, setOnlinePaymentsEnabled] = useState(shop.onlinePaymentsEnabled)
  const [courierEnabled, setCourierEnabled] = useState(shop.courierEnabled)
  const [courierChargeRupees, setCourierChargeRupees] = useState(() =>
    paiseToRupeesInput(shop.courierChargePaise),
  )
  const [courierFreeAboveRupees, setCourierFreeAboveRupees] = useState(() =>
    paiseToRupeesInput(shop.courierFreeAbovePaise),
  )
  const [courierEtaText, setCourierEtaText] = useState(shop.courierEtaText)
  const [savingShop, setSavingShop] = useState(false)

  const [slotName, setSlotName] = useState("")
  const [deliveryDate, setDeliveryDate] = useState(() => defaultTomorrowDateIst())
  const [cutoffAt, setCutoffAt] = useState(() => `${defaultTomorrowDateIst()}T14:00`)
  const [slotCapacity, setSlotCapacity] = useState("25")
  const [creatingSlot, setCreatingSlot] = useState(false)

  const [newZoneName, setNewZoneName] = useState("")
  const [newZoneCharge, setNewZoneCharge] = useState("40")
  const [newZoneFreeAbove, setNewZoneFreeAbove] = useState("500")
  const [creatingZone, setCreatingZone] = useState(false)

  useEffect(() => {
    setBrandName(shop.brandName)
    setAddress(shop.address)
    setOrderHours(shop.orderHours)
    setPhoneDisplay(shop.phoneDisplay)
    setWhatsappE164(shop.whatsappE164)
    setFssai(shop.fssai)
    setOnlinePaymentsEnabled(shop.onlinePaymentsEnabled)
    setCourierEnabled(shop.courierEnabled)
    setCourierChargeRupees(paiseToRupeesInput(shop.courierChargePaise))
    setCourierFreeAboveRupees(paiseToRupeesInput(shop.courierFreeAbovePaise))
    setCourierEtaText(shop.courierEtaText)
  }, [shop])

  const openSlots = useMemo(() => slots.filter((slot) => slot.active), [slots])
  const pastSlots = useMemo(() => slots.filter((slot) => !slot.active), [slots])

  function handleRefresh() {
    router.refresh()
  }

  async function handleSaveShop(event: React.FormEvent) {
    event.preventDefault()
    const courierChargePaise = rupeesInputToPaise(courierChargeRupees)
    const courierFreeAbovePaise = rupeesInputToPaise(courierFreeAboveRupees)
    if (courierChargePaise === null || courierFreeAbovePaise === null) {
      setShopBanner({
        tone: "error",
        message:
          "Enter valid non-negative rupee amounts for courier charge and free-delivery threshold.",
      })
      return
    }
    setSavingShop(true)
    try {
      await postSettingsAction({
        action: "updateShop",
        brandName,
        address,
        orderHours,
        phoneDisplay,
        whatsappE164,
        fssai,
        onlinePaymentsEnabled,
        courierEnabled,
        courierChargePaise,
        courierFreeAbovePaise,
        courierEtaText,
      })
      setShopBanner({
        tone: "success",
        message: "Saved shop details. Storefront headers, footer, courier rates, and WhatsApp links are updated.",
      })
      handleRefresh()
    } catch (error) {
      setShopBanner({
        tone: "error",
        message: error instanceof Error ? error.message : "Could not save shop details.",
      })
    } finally {
      setSavingShop(false)
    }
  }

  async function handleCreateSlot(event: React.FormEvent) {
    event.preventDefault()
    const capacity = parseWholeNumber(slotCapacity)
    if (capacity === null) {
      setAddSlotBanner({
        tone: "error",
        message: "Slot capacity must be a non-negative whole number.",
      })
      return
    }
    setCreatingSlot(true)
    try {
      await postSettingsAction({
        action: "createSlot",
        name: slotName,
        deliveryDate,
        cutoffAt,
        capacity,
      })
      setSlotName("")
      setAddSlotBanner({ tone: "success", message: "Added new delivery slot." })
      handleRefresh()
    } catch (error) {
      setAddSlotBanner({
        tone: "error",
        message: error instanceof Error ? error.message : "Could not add delivery slot.",
      })
    } finally {
      setCreatingSlot(false)
    }
  }

  async function handleCreateZone(event: React.FormEvent) {
    event.preventDefault()
    const chargePaise = rupeesInputToPaise(newZoneCharge)
    const freeAbovePaise = rupeesInputToPaise(newZoneFreeAbove)
    if (chargePaise === null || freeAbovePaise === null) {
      setAddZoneBanner({
        tone: "error",
        message:
          "Enter valid non-negative rupee amounts for delivery charge and free-delivery threshold.",
      })
      return
    }
    setCreatingZone(true)
    try {
      const trimmedName = newZoneName.trim()
      await postSettingsAction({
        action: "createZone",
        name: trimmedName,
        chargePaise,
        freeAbovePaise,
      })
      setNewZoneName("")
      setNewZoneCharge("40")
      setNewZoneFreeAbove("500")
      setAddZoneBanner({
        tone: "success",
        message: `Added delivery zone "${trimmedName}". You can now assign served PIN localities below.`,
      })
      handleRefresh()
    } catch (error) {
      setAddZoneBanner({
        tone: "error",
        message: error instanceof Error ? error.message : "Could not create delivery zone.",
      })
    } finally {
      setCreatingZone(false)
    }
  }

  const tabs: Array<{ id: SettingsTab; label: string; count?: number; icon: typeof CalendarClockIcon }> = [
    { id: "slots", label: "Delivery Slots", count: openSlots.length, icon: CalendarClockIcon },
    { id: "zones", label: "Zones & PINs", count: zones.length, icon: MapPinIcon },
    { id: "shop", label: "Shop Details", icon: StoreIcon },
  ]

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-bold tracking-wide text-muted-foreground uppercase">
          Harbour Morning Operations
        </p>
        <h1 className="mt-1 font-heading text-2xl font-bold text-ink sm:text-3xl">
          Delivery Slots, Zones &amp; Shop Settings
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Manage daily delivery runs, local named zones and served PIN localities, and storefront
          identity.
        </p>
      </div>

      {/* Harbour Morning Tab Bar */}
      <div
        role="tablist"
        aria-label="Settings sections"
        className="flex flex-wrap items-center gap-2 border-b border-border pb-3"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon
          const selected = activeTab === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setActiveTab(tab.id)}
              className={
                selected
                  ? "inline-flex min-h-10 items-center gap-2 rounded-full bg-ink px-4 text-xs font-bold text-card transition-colors"
                  : "inline-flex min-h-10 items-center gap-2 rounded-full border border-border bg-card px-4 text-xs font-bold text-ink transition-colors hover:border-ink"
              }
            >
              <Icon className="size-3.5" aria-hidden="true" />
              <span>{tab.label}</span>
              {tab.count !== undefined ? (
                <span
                  className={
                    selected
                      ? "rounded-full bg-card/20 px-2 py-0.5 text-[11px] font-bold tabular-nums"
                      : "rounded-full bg-secondary px-2 py-0.5 text-[11px] font-bold text-ink tabular-nums"
                  }
                >
                  {tab.count}
                </span>
              ) : null}
            </button>
          )
        })}
      </div>

      {/* Tab 1: Delivery Slots */}
      {activeTab === "slots" ? (
        <section role="tabpanel" aria-label="Delivery Slots" className="rounded-2xl border border-border bg-card p-5">
          <div className="flex items-start gap-3 border-b border-border pb-4">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-border bg-secondary text-ink">
              <CalendarClockIcon className="size-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-heading text-lg font-bold text-ink">Delivery Slots</h2>
              <p className="text-xs text-muted-foreground">
                Open morning or evening runs for checkout. Slots stay selectable while their cutoff
                is in the future and bookings are below capacity.
              </p>
            </div>
          </div>

          <form
            onSubmit={handleCreateSlot}
            className="mt-4 space-y-3 rounded-xl border border-border bg-background/60 p-4"
          >
            <p className="text-xs font-bold tracking-wide text-ink uppercase">Add delivery slot</p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12 lg:items-end">
              <label className="block lg:col-span-3">
                <span className="text-xs font-bold text-ink">Name</span>
                <input
                  type="text"
                  required
                  placeholder="e.g. Morning run"
                  value={slotName}
                  onChange={(e) => setSlotName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-border bg-card px-3 py-2 text-sm text-ink outline-none focus:border-ink"
                />
              </label>

              <label className="block lg:col-span-2">
                <span className="text-xs font-bold text-ink">Delivery date</span>
                <input
                  type="date"
                  value={deliveryDate}
                  onChange={(e) => {
                    const nextDate = e.target.value
                    setDeliveryDate(nextDate)
                    if (nextDate && cutoffAt.includes("T")) {
                      setCutoffAt(`${nextDate}T${cutoffAt.split("T")[1]}`)
                    }
                  }}
                  className="mt-1 w-full rounded-xl border border-border bg-card px-3 py-2 text-sm text-ink tabular-nums outline-none focus:border-ink"
                />
              </label>

              <label className="block lg:col-span-3">
                <span className="text-xs font-bold text-ink">Cutoff date/time (IST)</span>
                <input
                  type="datetime-local"
                  required
                  value={cutoffAt}
                  onChange={(e) => setCutoffAt(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-border bg-card px-3 py-2 text-sm text-ink tabular-nums outline-none focus:border-ink"
                />
              </label>

              <label className="block lg:col-span-2">
                <span className="text-xs font-bold text-ink">Capacity</span>
                <input
                  type="number"
                  min={0}
                  step={1}
                  required
                  value={slotCapacity}
                  onChange={(e) => setSlotCapacity(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-border bg-card px-3 py-2 text-sm text-ink tabular-nums outline-none focus:border-ink"
                />
              </label>

              <div className="lg:col-span-2">
                <button
                  type="submit"
                  disabled={creatingSlot}
                  className="inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-full bg-ink px-4 text-xs font-bold text-card transition-colors hover:bg-ink/90 disabled:opacity-50"
                >
                  <PlusIcon className="size-3.5" aria-hidden="true" />
                  <span>{creatingSlot ? "Adding..." : "Add slot"}</span>
                </button>
              </div>
            </div>

            <SectionFeedback banner={addSlotBanner} onDismiss={() => setAddSlotBanner(null)} />
          </form>

          {/* Open Slots */}
          <div className="mt-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold tracking-wide text-ink uppercase">
                Open Slots ({openSlots.length})
              </h3>
            </div>
            {openSlots.length === 0 ? (
              <p className="mt-2 rounded-xl border border-dashed border-border bg-background/40 px-4 py-6 text-center text-xs text-muted-foreground">
                No open delivery slots right now. Add a slot above or reopen a past slot below.
              </p>
            ) : (
              <ul className="mt-2 divide-y divide-border">
                {openSlots.map((slot) => (
                  <SlotRow key={slot.id} slot={slot} onRefresh={handleRefresh} />
                ))}
              </ul>
            )}
          </div>

          {/* Collapsible Past & Closed Slots */}
          {pastSlots.length > 0 ? (
            <div className="mt-5 border-t border-border pt-4">
              <button
                type="button"
                aria-expanded={showPastSlots}
                onClick={() => setShowPastSlots((prev) => !prev)}
                className="inline-flex min-h-9 items-center gap-2 rounded-full border border-border bg-background px-3.5 text-xs font-bold text-ink transition-colors hover:border-ink"
              >
                <span>Past &amp; Closed Slots ({pastSlots.length})</span>
                {showPastSlots ? (
                  <ChevronUpIcon className="size-3.5" aria-hidden="true" />
                ) : (
                  <ChevronDownIcon className="size-3.5" aria-hidden="true" />
                )}
              </button>

              {showPastSlots ? (
                <ul className="mt-2 divide-y divide-border">
                  {pastSlots.map((slot) => (
                    <SlotRow key={slot.id} slot={slot} onRefresh={handleRefresh} />
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
        </section>
      ) : null}

      {/* Tab 2: Zones & PINs */}
      {activeTab === "zones" ? (
        <section role="tabpanel" aria-label="Zones and PINs" className="rounded-2xl border border-border bg-card p-5">
          <div className="flex items-start gap-3 border-b border-border pb-4">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-border bg-secondary text-ink">
              <MapPinIcon className="size-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-heading text-lg font-bold text-ink">
                Delivery Zones &amp; Served Localities
              </h2>
              <p className="text-xs text-muted-foreground">
                Release 1 covers local named zones only. Customers confirm delivery by selecting a
                served locality for their PIN.
              </p>
            </div>
          </div>

          {/* Add Delivery Zone inline form */}
          <form
            onSubmit={handleCreateZone}
            className="mt-4 space-y-3 rounded-xl border border-border bg-background/60 p-4"
          >
            <p className="text-xs font-bold tracking-wide text-ink uppercase">Add delivery zone</p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12 lg:items-end">
              <label className="block lg:col-span-4">
                <span className="text-xs font-bold text-ink">Zone name</span>
                <input
                  type="text"
                  required
                  placeholder="e.g. Colachel & Coast"
                  value={newZoneName}
                  onChange={(e) => setNewZoneName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-border bg-card px-3 py-2 text-sm text-ink outline-none focus:border-ink"
                />
              </label>

              <label className="block lg:col-span-3">
                <span className="text-xs font-bold text-ink">Delivery charge (₹)</span>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  inputMode="decimal"
                  required
                  value={newZoneCharge}
                  onChange={(e) => setNewZoneCharge(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-border bg-card px-3 py-2 text-sm text-ink tabular-nums outline-none focus:border-ink"
                />
              </label>

              <label className="block lg:col-span-3">
                <span className="text-xs font-bold text-ink">Free above (₹)</span>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  inputMode="decimal"
                  required
                  value={newZoneFreeAbove}
                  onChange={(e) => setNewZoneFreeAbove(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-border bg-card px-3 py-2 text-sm text-ink tabular-nums outline-none focus:border-ink"
                />
              </label>

              <div className="lg:col-span-2">
                <button
                  type="submit"
                  disabled={creatingZone}
                  className="inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-full bg-ink px-4 text-xs font-bold text-card transition-colors hover:bg-ink/90 disabled:opacity-50"
                >
                  <PlusIcon className="size-3.5" aria-hidden="true" />
                  <span>{creatingZone ? "Adding..." : "Add zone"}</span>
                </button>
              </div>
            </div>

            <SectionFeedback banner={addZoneBanner} onDismiss={() => setAddZoneBanner(null)} />
          </form>

          {zones.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              No delivery zones found in the database.
            </p>
          ) : (
            <div className="mt-4 space-y-4">
              {zones.map((zone) => (
                <ZoneRowCard key={zone.id} zone={zone} onRefresh={handleRefresh} />
              ))}
            </div>
          )}
        </section>
      ) : null}

      {/* Tab 3: Shop Details */}
      {activeTab === "shop" ? (
        <section role="tabpanel" aria-label="Shop Details" className="rounded-2xl border border-border bg-card p-5">
          <div className="flex items-start gap-3 border-b border-border pb-4">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-border bg-secondary text-ink">
              <StoreIcon className="size-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-heading text-lg font-bold text-ink">Shop Details</h2>
              <p className="text-xs text-muted-foreground">
                Shown across the storefront header, footer, checkout, and order status pages.
              </p>
            </div>
          </div>

          <form onSubmit={handleSaveShop} className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <label className="block">
                <span className="text-xs font-bold text-ink">Brand name</span>
                <input
                  type="text"
                  required
                  value={brandName}
                  onChange={(e) => setBrandName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm text-ink outline-none focus:border-ink"
                />
              </label>

              <label className="block">
                <span className="text-xs font-bold text-ink">Order hours</span>
                <input
                  type="text"
                  placeholder="e.g. Daily 7:00 AM – 7:00 PM"
                  value={orderHours}
                  onChange={(e) => setOrderHours(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm text-ink outline-none focus:border-ink"
                />
              </label>

              <label className="block md:col-span-2">
                <span className="text-xs font-bold text-ink">Shop address</span>
                <textarea
                  rows={2}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm text-ink outline-none focus:border-ink"
                />
              </label>

              <label className="block">
                <span className="text-xs font-bold text-ink">Phone display</span>
                <input
                  type="text"
                  placeholder="e.g. +91 98421 00000"
                  value={phoneDisplay}
                  onChange={(e) => setPhoneDisplay(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm text-ink outline-none focus:border-ink"
                />
              </label>

              <label className="block">
                <span className="text-xs font-bold text-ink">WhatsApp E.164 (digits only)</span>
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="e.g. 919842100000 (no + or spaces)"
                  value={whatsappE164}
                  onChange={(e) => setWhatsappE164(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm text-ink tabular-nums outline-none focus:border-ink"
                />
                <span className="mt-1 block text-[11px] text-muted-foreground">
                  10–15 digits with country code (e.g. 919842100000). Symbols and spaces are stripped
                  on save.
                </span>
              </label>

              <label className="block md:col-span-2">
                <span className="text-xs font-bold text-ink">FSSAI number</span>
                <input
                  type="text"
                  placeholder="14-digit FSSAI registration number"
                  value={fssai}
                  onChange={(e) => setFssai(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm text-ink tabular-nums outline-none focus:border-ink"
                />
              </label>

              <div className="flex flex-col gap-3 rounded-xl border border-border bg-background/60 p-4 sm:flex-row sm:items-center sm:justify-between md:col-span-2">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-ink">Online payments (Razorpay)</span>
                    <span
                      className={
                        shop.razorpayConfigured
                          ? "rounded-full border border-whatsapp/40 bg-whatsapp/15 px-2 py-0.5 text-[11px] font-bold text-ink"
                          : "rounded-full border border-turmeric/50 bg-secondary px-2 py-0.5 text-[11px] font-bold text-ink"
                      }
                    >
                      {shop.razorpayConfigured ? "Keys configured" : "Keys not configured"}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {shop.razorpayConfigured
                      ? "Allow customers to pay online via Razorpay at checkout in addition to Cash on Delivery."
                      : "RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET are not set in the server environment. Checkout stays COD-only until keys are configured."}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={onlinePaymentsEnabled}
                  onClick={() => setOnlinePaymentsEnabled((prev) => !prev)}
                  className={
                    onlinePaymentsEnabled
                      ? "inline-flex min-h-10 shrink-0 items-center gap-2 rounded-full border border-ink bg-secondary px-3.5 text-xs font-bold text-ink transition-colors"
                      : "inline-flex min-h-10 shrink-0 items-center gap-2 rounded-full border border-border bg-card px-3.5 text-xs font-bold text-muted-foreground transition-colors hover:border-ink"
                  }
                >
                  <span
                    className={
                      onlinePaymentsEnabled
                        ? "size-2.5 rounded-full bg-whatsapp"
                        : "size-2.5 rounded-full bg-muted-foreground/40"
                    }
                    aria-hidden="true"
                  />
                  <span>{onlinePaymentsEnabled ? "Enabled" : "Disabled"}</span>
                </button>
              </div>

              {/* All-India Courier Delivery settings */}
              <div className="space-y-4 rounded-xl border border-border bg-background/60 p-4 md:col-span-2">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1">
                    <span className="text-xs font-bold text-ink">All-India Courier Delivery</span>
                    <p className="text-xs text-muted-foreground">
                      Default delivery mode for any valid 6-digit Indian PIN code (prepaid online
                      only). Local Kanyakumari zones remain available as an optional choice.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={courierEnabled}
                    onClick={() => setCourierEnabled((prev) => !prev)}
                    className={
                      courierEnabled
                        ? "inline-flex min-h-10 shrink-0 items-center gap-2 rounded-full border border-ink bg-secondary px-3.5 text-xs font-bold text-ink transition-colors"
                        : "inline-flex min-h-10 shrink-0 items-center gap-2 rounded-full border border-border bg-card px-3.5 text-xs font-bold text-muted-foreground transition-colors hover:border-ink"
                    }
                  >
                    <span
                      className={
                        courierEnabled
                          ? "size-2.5 rounded-full bg-whatsapp"
                          : "size-2.5 rounded-full bg-muted-foreground/40"
                      }
                      aria-hidden="true"
                    />
                    <span>{courierEnabled ? "Enabled" : "Disabled"}</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="block">
                    <span className="text-xs font-bold text-ink">Courier charge (₹)</span>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      inputMode="decimal"
                      required
                      value={courierChargeRupees}
                      onChange={(e) => setCourierChargeRupees(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-border bg-card px-3 py-2 text-sm text-ink tabular-nums outline-none focus:border-ink"
                    />
                  </label>

                  <label className="block">
                    <span className="text-xs font-bold text-ink">Free courier above (₹)</span>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      inputMode="decimal"
                      required
                      value={courierFreeAboveRupees}
                      onChange={(e) => setCourierFreeAboveRupees(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-border bg-card px-3 py-2 text-sm text-ink tabular-nums outline-none focus:border-ink"
                    />
                  </label>

                  <label className="block sm:col-span-2">
                    <span className="text-xs font-bold text-ink">Courier dispatch &amp; ETA note</span>
                    <input
                      type="text"
                      placeholder="e.g. Orders before 2 PM dispatch same day · 3–5 working days"
                      value={courierEtaText}
                      onChange={(e) => setCourierEtaText(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-border bg-card px-3 py-2 text-sm text-ink outline-none focus:border-ink"
                    />
                  </label>
                </div>
              </div>
            </div>

            <SectionFeedback banner={shopBanner} onDismiss={() => setShopBanner(null)} />

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingShop}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-ink px-5 text-sm font-bold text-card transition-colors hover:bg-ink/90 disabled:opacity-50"
              >
                <SaveIcon className="size-4" aria-hidden="true" />
                <span>{savingShop ? "Saving..." : "Save shop details"}</span>
              </button>
            </div>
          </form>
        </section>
      ) : null}
    </div>
  )
}
