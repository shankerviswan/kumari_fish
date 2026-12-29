"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import {
  CheckCircle2Icon,
  ChevronDownIcon,
  ChevronUpIcon,
  ImagePlusIcon,
  PackageIcon,
  PencilIcon,
  PlusIcon,
  SaveIcon,
  SearchIcon,
  SparklesIcon,
  Trash2Icon,
  XCircleIcon,
  XIcon,
} from "lucide-react"
import { formatRupees } from "@/lib/money"
import type { OpsCombo, OpsProduct, OpsVariant } from "@/server/opsProducts"

const CATALOGUE_PHOTOS = [
  { path: "/catalogue/nethili-karuvadu.jpg", label: "nethili-karuvadu.jpg" },
  { path: "/catalogue/vanjaram-karuvadu.jpg", label: "vanjaram-karuvadu.jpg" },
  { path: "/catalogue/vanjaram-oorugai.jpg", label: "vanjaram-oorugai.jpg" },
  { path: "/catalogue/nattu-oorugai.jpg", label: "nattu-oorugai.jpg" },
  { path: "/catalogue/sheela-karuvadu.jpg", label: "sheela-karuvadu.jpg" },
  { path: "/catalogue/sura-karuvadu.jpg", label: "sura-karuvadu.jpg" },
  { path: "/catalogue/kaaral-karuvadu.jpg", label: "kaaral-karuvadu.jpg" },
  { path: "/catalogue/kooni-iraal.jpg", label: "kooni-iraal.jpg" },
  { path: "/catalogue/harbour-starter-pack.jpg", label: "harbour-starter-pack.jpg" },
  { path: "/catalogue/sunday-sadhya-combo.jpg", label: "sunday-sadhya-combo.jpg" },
  { path: "/catalogue/hero-shop.jpg", label: "hero-shop.jpg" },
  { path: "/catalogue/process-coast-catch.jpg", label: "process-coast-catch.jpg" },
  { path: "/catalogue/process-raised-rack.jpg", label: "process-raised-rack.jpg" },
  { path: "/catalogue/process-vacuum-seal.jpg", label: "process-vacuum-seal.jpg" },
] as const

const KNOWN_PHOTO_PATHS = new Set<string>(CATALOGUE_PHOTOS.map((photo) => photo.path))

function paiseToRupeeInput(paise: number): string {
  const rupees = paise / 100
  return Number.isInteger(rupees) ? String(rupees) : rupees.toFixed(2)
}

const RUPEE_PATTERN = /^\d+(?:\.\d{1,2})?$/

function rupeeInputToPaise(raw: string): number | null {
  const trimmed = raw.trim()
  if (trimmed === "" || !RUPEE_PATTERN.test(trimmed)) return null
  const parsed = Number(trimmed)
  if (!Number.isFinite(parsed) || parsed < 0) return null
  return Math.round(parsed * 100)
}

function parseWholeNumber(raw: string): number | null {
  const trimmed = raw.trim()
  if (trimmed === "" || !/^\d+$/.test(trimmed)) return null
  const parsed = Number(trimmed)
  if (!Number.isSafeInteger(parsed) || parsed < 0) return null
  return parsed
}

function slugifyName(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
}

function categoryBadgeClass(categorySlug: string): string {
  if (categorySlug === "oorugai") {
    return "border-turmeric/50 bg-secondary text-ink"
  }
  return "border-ink/20 bg-background text-ink"
}

function categoryLabel(categorySlug: string): string {
  if (categorySlug === "karuvadu") return "Karuvadu"
  if (categorySlug === "oorugai") return "Oorugai"
  return categorySlug
}

function sellableBadgeClass(sellable: number): string {
  if (sellable <= 0) {
    return "border-destructive/30 bg-destructive/10 text-destructive"
  }
  if (sellable <= 5) {
    return "border-turmeric/50 bg-secondary text-ink"
  }
  return "border-whatsapp/40 bg-whatsapp/15 text-ink"
}

function photoLabelFromPath(path: string): string {
  const base = path.split("?")[0]?.split("/").pop() ?? path
  try {
    return decodeURIComponent(base)
  } catch {
    return base
  }
}

type Feedback = { kind: "success" | "error"; message: string } | null

function ProductPhotoPicker({
  value,
  onChange,
  altFallback,
  disabled,
}: {
  value: string
  onChange: (nextPath: string) => void
  altFallback: string
  disabled?: boolean
}) {
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [uploading, setUploading] = useState(false)
  const [uploadFeedback, setUploadFeedback] = useState<Feedback>(null)

  const isCustomPhoto = Boolean(value) && !KNOWN_PHOTO_PATHS.has(value)

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ""
    if (!file) return

    setUploading(true)
    setUploadFeedback(null)
    try {
      const altText =
        altFallback.trim() ||
        file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").trim() ||
        "Product photo"
      const formData = new FormData()
      formData.append("file", file)
      formData.append("alt", altText)
      // Payload v3 multipart uploads read collection fields from the JSON `_payload` part.
      formData.append("_payload", JSON.stringify({ alt: altText }))

      const response = await fetch("/api/media", {
        method: "POST",
        body: formData,
        credentials: "same-origin",
      })
      const data = (await response.json().catch(() => ({}))) as {
        doc?: { url?: string }
        errors?: Array<{ message?: string }>
        message?: string
      }

      if (!response.ok || !data.doc?.url) {
        const message =
          data.errors?.[0]?.message ??
          data.message ??
          `Could not upload photo (HTTP ${response.status}).`
        setUploadFeedback({ kind: "error", message })
        return
      }

      onChange(data.doc.url)
      setUploadFeedback({
        kind: "success",
        message: `Uploaded ${photoLabelFromPath(data.doc.url)}`,
      })
    } catch {
      setUploadFeedback({
        kind: "error",
        message: "Network error while uploading photo. Please try again.",
      })
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex items-start gap-3.5">
        <div className="size-20 shrink-0 overflow-hidden rounded-xl border-2 border-border bg-background">
          {value ? (
            <img
              src={value}
              alt={altFallback || "Selected product preview"}
              className="size-full object-cover"
            />
          ) : (
            <div className="flex size-full items-center justify-center text-muted-foreground">
              <PackageIcon className="size-5" aria-hidden="true" />
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-2">
          <label className="block space-y-1">
            <span className="block text-[11px] font-bold tracking-wide text-muted-foreground uppercase">
              Product Photo
            </span>
            <select
              value={value}
              disabled={disabled || uploading}
              onChange={(event) => {
                onChange(event.target.value)
                setUploadFeedback(null)
              }}
              className="min-h-10 w-full rounded-xl border border-border bg-background px-3 text-xs font-semibold text-ink focus:border-ink focus:outline-none disabled:opacity-50"
            >
              {isCustomPhoto ? (
                <option value={value}>Uploaded: {photoLabelFromPath(value)}</option>
              ) : null}
              {CATALOGUE_PHOTOS.map((photo) => (
                <option key={photo.path} value={photo.path}>
                  {photo.label}
                </option>
              ))}
            </select>
          </label>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="sr-only"
              tabIndex={-1}
            />
            <button
              type="button"
              disabled={disabled || uploading}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-ink bg-card px-3.5 text-xs font-bold text-ink transition-colors hover:bg-secondary disabled:opacity-50"
            >
              <ImagePlusIcon className="size-3.5" aria-hidden="true" />
              <span>{uploading ? "Uploading..." : "Upload photo"}</span>
            </button>
            <span className="text-[11px] text-muted-foreground">
              Pick a local photo or upload a new image
            </span>
          </div>
        </div>
      </div>

      {uploadFeedback ? (
        <div
          role={uploadFeedback.kind === "error" ? "alert" : "status"}
          className={
            uploadFeedback.kind === "error"
              ? "flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-1.5 text-xs font-semibold text-destructive"
              : "flex items-center gap-2 rounded-lg border border-whatsapp/40 bg-whatsapp/15 px-3 py-1.5 text-xs font-semibold text-ink"
          }
        >
          {uploadFeedback.kind === "error" ? (
            <XCircleIcon className="size-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <CheckCircle2Icon className="size-3.5 shrink-0" aria-hidden="true" />
          )}
          <span className="truncate">{uploadFeedback.message}</span>
        </div>
      ) : null}
    </div>
  )
}

function VariantEditorRow({
  variant,
  onSaved,
}: {
  variant: OpsVariant
  onSaved: () => void
}) {
  const [priceInput, setPriceInput] = useState(() => paiseToRupeeInput(variant.pricePaise))
  const [onHandInput, setOnHandInput] = useState(() => String(variant.onHand))
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState<Feedback>(null)

  useEffect(() => {
    setPriceInput(paiseToRupeeInput(variant.pricePaise))
    setOnHandInput(String(variant.onHand))
  }, [variant.pricePaise, variant.onHand])

  const minOnHand = variant.reserved + variant.committed
  const parsedOnHand = parseWholeNumber(onHandInput)
  const previewSellable =
    parsedOnHand !== null ? parsedOnHand - minOnHand : variant.sellable

  const parsedPricePaise = rupeeInputToPaise(priceInput)
  const isDirty =
    parsedPricePaise !== variant.pricePaise || parsedOnHand !== variant.onHand

  async function submitUpdate(
    targetPricePaise: number,
    targetOnHand: number,
    successText: string,
  ): Promise<boolean> {
    setBusy(true)
    setFeedback(null)
    try {
      const response = await fetch("/api/ops/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "updateVariant",
          variantId: variant.id,
          pricePaise: targetPricePaise,
          onHand: targetOnHand,
        }),
      })
      const data = (await response.json().catch(() => ({}))) as { error?: string }
      if (!response.ok) {
        setFeedback({
          kind: "error",
          message: data.error ?? `Could not update variant (HTTP ${response.status}).`,
        })
        return false
      }
      setFeedback({ kind: "success", message: successText })
      onSaved()
      return true
    } catch {
      setFeedback({
        kind: "error",
        message: "Network error while saving variant. Please try again.",
      })
      return false
    } finally {
      setBusy(false)
    }
  }

  async function handleSave() {
    const pricePaise = rupeeInputToPaise(priceInput)
    if (pricePaise === null) {
      setFeedback({ kind: "error", message: "Enter a valid price (₹0 or higher, up to 2 decimals)." })
      return
    }
    const onHand = parseWholeNumber(onHandInput)
    if (onHand === null) {
      setFeedback({ kind: "error", message: "On-hand stock must be a whole number." })
      return
    }
    if (onHand < minOnHand) {
      setFeedback({
        kind: "error",
        message: `On-hand cannot be below ${minOnHand} (${variant.reserved} reserved + ${variant.committed} committed).`,
      })
      return
    }
    await submitUpdate(
      pricePaise,
      onHand,
      `Saved ${variant.sizeLabel} (${formatRupees(pricePaise)}, ${onHand} on hand).`,
    )
  }

  async function handleMarkSoldOut() {
    const confirmed = window.confirm(
      `Mark ${variant.sizeLabel} as sold out? This sets on-hand stock to ${minOnHand} (${variant.reserved} reserved + ${variant.committed} committed) without changing its saved price.`,
    )
    if (!confirmed) return
    const ok = await submitUpdate(
      variant.pricePaise,
      minOnHand,
      `Marked ${variant.sizeLabel} sold out (on hand set to ${minOnHand}).`,
    )
    if (ok) {
      setOnHandInput(String(minOnHand))
    }
  }

  return (
    <div className="rounded-xl border border-border/80 bg-background/60 p-3">
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-12 lg:items-center">
        {/* Pack size + live stock readout */}
        <div className="space-y-1.5 lg:col-span-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-heading text-base font-bold text-ink">
              {variant.sizeLabel}
            </span>
            <span
              className={`rounded-full border px-2 py-0.5 text-[11px] font-bold tabular-nums ${sellableBadgeClass(previewSellable)}`}
            >
              {previewSellable <= 0 ? "Sold out" : `${previewSellable} sellable`}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground tabular-nums">
            <span>
              Reserved: <strong className="text-ink">{variant.reserved}</strong>
            </span>
            <span>
              Committed: <strong className="text-ink">{variant.committed}</strong>
            </span>
            <span>
              GST: <strong className="text-ink">{(variant.taxRateBps / 100).toFixed(0)}%</strong>
            </span>
          </div>
        </div>

        {/* Editable Price & On Hand */}
        <div className="grid grid-cols-2 gap-2.5 lg:col-span-4">
          <label className="block space-y-1">
            <span className="block text-[11px] font-bold tracking-wide text-muted-foreground uppercase">
              Price (₹)
            </span>
            <input
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              value={priceInput}
              onChange={(event) => {
                setPriceInput(event.target.value)
                setFeedback(null)
              }}
              aria-label={`${variant.sizeLabel} price in rupees`}
              className="min-h-10 w-full rounded-xl border border-border bg-card px-3 text-sm font-semibold text-ink tabular-nums focus:border-ink focus:outline-none"
            />
          </label>
          <label className="block space-y-1">
            <span className="block text-[11px] font-bold tracking-wide text-muted-foreground uppercase">
              On Hand (min {minOnHand})
            </span>
            <input
              type="number"
              min={minOnHand}
              step="1"
              inputMode="numeric"
              value={onHandInput}
              onChange={(event) => {
                setOnHandInput(event.target.value)
                setFeedback(null)
              }}
              aria-label={`${variant.sizeLabel} on hand stock`}
              className="min-h-10 w-full rounded-xl border border-border bg-card px-3 text-sm font-semibold text-ink tabular-nums focus:border-ink focus:outline-none"
            />
          </label>
        </div>

        {/* Actions */}
        <div className="flex flex-wrap items-center gap-2 lg:col-span-4 lg:justify-end">
          <button
            type="button"
            disabled={busy || !isDirty}
            onClick={handleSave}
            className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full bg-ink px-4 text-xs font-bold text-card transition-colors hover:bg-ink/90 disabled:opacity-40"
          >
            <SaveIcon className="size-3.5" aria-hidden="true" />
            <span>{busy ? "Saving..." : "Save"}</span>
          </button>
          <button
            type="button"
            disabled={busy || variant.sellable <= 0}
            onClick={handleMarkSoldOut}
            className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full border border-destructive/40 bg-destructive/10 px-3.5 text-xs font-bold text-destructive transition-colors hover:border-destructive hover:bg-destructive/15 disabled:opacity-40"
          >
            <span>Mark Sold Out</span>
          </button>
        </div>
      </div>

      {feedback ? (
        <div
          role={feedback.kind === "error" ? "alert" : "status"}
          className={
            feedback.kind === "error"
              ? "mt-2.5 flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-1.5 text-xs font-semibold text-destructive"
              : "mt-2.5 flex items-center gap-2 rounded-lg border border-whatsapp/40 bg-whatsapp/15 px-3 py-1.5 text-xs font-semibold text-ink"
          }
        >
          {feedback.kind === "error" ? (
            <XCircleIcon className="size-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <CheckCircle2Icon className="size-3.5 shrink-0" aria-hidden="true" />
          )}
          <span>{feedback.message}</span>
        </div>
      ) : null}
    </div>
  )
}

type FishFactField = [value: string, onChange: (value: string) => void]

function FishFactInputs({
  bones,
  texture,
  soak,
  bestDishes,
  inputClassName,
}: {
  bones: FishFactField
  texture: FishFactField
  soak: FishFactField
  bestDishes: FishFactField
  inputClassName: string
}) {
  const inputs: [label: string, placeholder: string, field: FishFactField][] = [
    ["Bones", "e.g. Small bones remain", bones],
    ["Texture", "e.g. Firm when fried", texture],
    ["Soak", "Describe whether and how to soak", soak],
    ["Best dishes", "e.g. Fry with onion and chilli", bestDishes],
  ]
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {inputs.map(([label, placeholder, [value, onChange]]) => (
        <label key={label} className="block space-y-1">
          <span className="block text-[11px] font-bold tracking-wide text-muted-foreground uppercase">
            {label}
          </span>
          <input
            type="text"
            value={value}
            onChange={(event) => onChange(event.target.value)}
            placeholder={placeholder}
            className={inputClassName}
          />
        </label>
      ))}
    </div>
  )
}

function ProductEditorCard({
  product,
  onSaved,
}: {
  product: OpsProduct
  onSaved: () => void
}) {
  const [editingDetails, setEditingDetails] = useState(false)
  const [categorySlug, setCategorySlug] = useState<"karuvadu" | "oorugai">(
    product.categorySlug === "oorugai" ? "oorugai" : "karuvadu",
  )
  const [imagePath, setImagePath] = useState(product.imagePath ?? CATALOGUE_PHOTOS[0].path)
  const [nameEn, setNameEn] = useState(product.nameEn)
  const [nameTa, setNameTa] = useState(product.nameTa ?? "")
  const [labelEn, setLabelEn] = useState(product.labelEn ?? "")
  const [summaryEn, setSummaryEn] = useState(product.summaryEn ?? "")
  const [shelfLifeEn, setShelfLifeEn] = useState(product.shelfLifeEn ?? "")
  const [saltNoteEn, setSaltNoteEn] = useState(product.saltNoteEn ?? "")
  const [packingNotesEn, setPackingNotesEn] = useState(product.packingNotesEn ?? "")
  const [ingredientsEn, setIngredientsEn] = useState(product.ingredientsEn ?? "")
  const [howToPrepareEn, setHowToPrepareEn] = useState(product.howToPrepareEn ?? "")
  const [bonesEn, setBonesEn] = useState(product.bonesEn ?? "")
  const [textureEn, setTextureEn] = useState(product.textureEn ?? "")
  const [soakEn, setSoakEn] = useState(product.soakEn ?? "")
  const [bestDishesEn, setBestDishesEn] = useState(product.bestDishesEn ?? "")
  const [savingDetails, setSavingDetails] = useState(false)
  const [detailsFeedback, setDetailsFeedback] = useState<Feedback>(null)

  const [addingSize, setAddingSize] = useState(false)
  const [newSizeLabel, setNewSizeLabel] = useState("")
  const [newPriceRupees, setNewPriceRupees] = useState("")
  const [newOnHand, setNewOnHand] = useState("10")
  const [savingNewSize, setSavingNewSize] = useState(false)
  const [newSizeFeedback, setNewSizeFeedback] = useState<Feedback>(null)
  const [archiving, setArchiving] = useState(false)
  const [archiveFeedback, setArchiveFeedback] = useState<Feedback>(null)

  useEffect(() => {
    setCategorySlug(product.categorySlug === "oorugai" ? "oorugai" : "karuvadu")
    setImagePath(product.imagePath ?? CATALOGUE_PHOTOS[0].path)
    setNameEn(product.nameEn)
    setNameTa(product.nameTa ?? "")
    setLabelEn(product.labelEn ?? "")
    setSummaryEn(product.summaryEn ?? "")
    setShelfLifeEn(product.shelfLifeEn ?? "")
    setSaltNoteEn(product.saltNoteEn ?? "")
    setPackingNotesEn(product.packingNotesEn ?? "")
    setIngredientsEn(product.ingredientsEn ?? "")
    setHowToPrepareEn(product.howToPrepareEn ?? "")
    setBonesEn(product.bonesEn ?? "")
    setTextureEn(product.textureEn ?? "")
    setSoakEn(product.soakEn ?? "")
    setBestDishesEn(product.bestDishesEn ?? "")
  }, [product])

  async function handleSaveDetails(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (savingDetails) return
    setSavingDetails(true)
    setDetailsFeedback(null)
    try {
      const response = await fetch("/api/ops/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "updateProduct",
          productId: product.id,
          categorySlug,
          imagePath,
          nameEn: nameEn.trim(),
          nameTa: nameTa.trim(),
          labelEn: labelEn.trim(),
          summaryEn: summaryEn.trim(),
          shelfLifeEn: shelfLifeEn.trim(),
          saltNoteEn: saltNoteEn.trim(),
          packingNotesEn: packingNotesEn.trim(),
          ingredientsEn: ingredientsEn.trim(),
          howToPrepareEn: howToPrepareEn.trim(),
          bonesEn: bonesEn.trim(),
          textureEn: textureEn.trim(),
          soakEn: soakEn.trim(),
          bestDishesEn: bestDishesEn.trim(),
        }),
      })
      const data = (await response.json().catch(() => ({}))) as { error?: string }
      if (!response.ok) {
        setDetailsFeedback({
          kind: "error",
          message: data.error ?? `Could not update product details (HTTP ${response.status}).`,
        })
        return
      }
      setDetailsFeedback({
        kind: "success",
        message: `Saved details for "${nameEn.trim()}".`,
      })
      onSaved()
    } catch {
      setDetailsFeedback({
        kind: "error",
        message: "Network error while saving product details. Please try again.",
      })
    } finally {
      setSavingDetails(false)
    }
  }

  async function handleAddVariant(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (savingNewSize) return
    setNewSizeFeedback(null)

    const sizeLabel = newSizeLabel.trim()
    if (!sizeLabel) {
      setNewSizeFeedback({ kind: "error", message: "Enter a pack size label (e.g. 1kg)." })
      return
    }
    const pricePaise = rupeeInputToPaise(newPriceRupees)
    if (pricePaise === null) {
      setNewSizeFeedback({
        kind: "error",
        message: "Enter a valid price (₹0 or higher, up to 2 decimals).",
      })
      return
    }
    const onHand = parseWholeNumber(newOnHand)
    if (onHand === null) {
      setNewSizeFeedback({
        kind: "error",
        message: "Initial on-hand stock must be a whole number (0 or higher).",
      })
      return
    }

    setSavingNewSize(true)
    try {
      const response = await fetch("/api/ops/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "addVariant",
          productId: product.id,
          sizeLabel,
          pricePaise,
          onHand,
        }),
      })
      const data = (await response.json().catch(() => ({}))) as { error?: string }
      if (!response.ok) {
        setNewSizeFeedback({
          kind: "error",
          message: data.error ?? `Could not add pack size (HTTP ${response.status}).`,
        })
        return
      }
      setNewSizeLabel("")
      setNewPriceRupees("")
      setNewOnHand("10")
      setAddingSize(false)
      setNewSizeFeedback({
        kind: "success",
        message: `Added ${sizeLabel} (${formatRupees(pricePaise)}, ${onHand} on hand).`,
      })
      onSaved()
    } catch {
      setNewSizeFeedback({
        kind: "error",
        message: "Network error while adding pack size. Please try again.",
      })
    } finally {
      setSavingNewSize(false)
    }
  }

  async function handleArchiveChange(archived: boolean) {
    if (archiving) return
    const confirmed = window.confirm(
      archived
        ? `Archive ${product.nameEn}? It will leave the shop. Past orders stay, and you can restore it later.`
        : `Restore ${product.nameEn} to the shop?`,
    )
    if (!confirmed) return
    setArchiving(true)
    setArchiveFeedback(null)
    try {
      const response = await fetch("/api/ops/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "setProductArchived",
          productId: product.id,
          archived,
        }),
      })
      const data = (await response.json().catch(() => ({}))) as { error?: string }
      if (!response.ok) {
        setArchiveFeedback({
          kind: "error",
          message: data.error ?? `Could not update the product (HTTP ${response.status}).`,
        })
        return
      }
      setArchiveFeedback({
        kind: "success",
        message: archived ? `Archived ${product.nameEn}.` : `Restored ${product.nameEn}.`,
      })
      onSaved()
    } catch {
      setArchiveFeedback({
        kind: "error",
        message: "Network error while updating the product. Please try again.",
      })
    } finally {
      setArchiving(false)
    }
  }

  return (
    <article
      className={
        product.archived
          ? "rounded-2xl border-2 border-dashed border-border bg-card/70 p-4 sm:p-5"
          : "rounded-2xl border-2 border-border bg-card p-4 sm:p-5"
      }
    >
      <div className="flex flex-wrap items-start justify-between gap-3.5 border-b border-border pb-3.5">
        <div className="flex min-w-0 flex-1 items-start gap-3.5">
          <div className="size-16 shrink-0 overflow-hidden rounded-xl border border-border bg-background">
            {product.imagePath ? (
              <img
                src={product.imagePath}
                alt={product.nameEn}
                className="size-full object-cover"
              />
            ) : (
              <div className="flex size-full items-center justify-center text-muted-foreground">
                <PackageIcon className="size-5" aria-hidden="true" />
              </div>
            )}
          </div>

          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-heading text-lg font-bold text-ink">{product.nameEn}</h3>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${categoryBadgeClass(product.categorySlug)}`}
              >
                {categoryLabel(product.categorySlug)}
              </span>
              {product.archived ? (
                <span className="rounded-full border border-border bg-muted px-2.5 py-0.5 text-[11px] font-bold text-muted-foreground">
                  Archived
                </span>
              ) : (
                <span
                  className={
                    product.active
                      ? "rounded-full border border-whatsapp/40 bg-whatsapp/15 px-2.5 py-0.5 text-[11px] font-bold text-ink"
                      : "rounded-full border border-destructive/30 bg-destructive/10 px-2.5 py-0.5 text-[11px] font-bold text-destructive"
                  }
                >
                  {product.active ? "In stock" : "All sold out"}
                </span>
              )}
            </div>
            {product.nameTa ? (
              <p className="text-xs font-medium text-muted-foreground">{product.nameTa}</p>
            ) : null}
            <p className="text-[11px] text-muted-foreground">/{product.slug}</p>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setEditingDetails((prev) => !prev)
              setDetailsFeedback(null)
            }}
            aria-expanded={editingDetails}
            className={
              editingDetails
                ? "inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border border-ink bg-secondary px-3.5 text-xs font-bold text-ink transition-colors"
                : "inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border border-border bg-background px-3.5 text-xs font-bold text-ink transition-colors hover:border-ink"
            }
          >
            <PencilIcon className="size-3.5" aria-hidden="true" />
            <span>Edit details</span>
            {editingDetails ? (
              <ChevronUpIcon className="size-3.5" aria-hidden="true" />
            ) : (
              <ChevronDownIcon className="size-3.5" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            disabled={archiving}
            onClick={() => handleArchiveChange(!product.archived)}
            className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border border-border bg-background px-3.5 text-xs font-bold text-ink transition-colors hover:border-ink disabled:opacity-60"
          >
            {product.archived ? "Restore" : "Archive"}
          </button>
        </div>
      </div>

      {archiveFeedback ? (
        <div
          role={archiveFeedback.kind === "error" ? "alert" : "status"}
          className={
            archiveFeedback.kind === "error"
              ? "mt-3 flex items-center gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs font-semibold text-destructive"
              : "mt-3 flex items-center gap-2 rounded-xl border border-whatsapp/40 bg-whatsapp/15 px-3 py-2 text-xs font-semibold text-ink"
          }
        >
          {archiveFeedback.kind === "error" ? (
            <XCircleIcon className="size-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <CheckCircle2Icon className="size-3.5 shrink-0" aria-hidden="true" />
          )}
          <span>{archiveFeedback.message}</span>
        </div>
      ) : null}

      {/* Collapsible Edit Details Panel */}
      {editingDetails ? (
        <form
          onSubmit={handleSaveDetails}
          className="mt-3.5 space-y-4 rounded-xl border border-border bg-background/70 p-4"
        >
          <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
            <div className="md:col-span-6">
              <ProductPhotoPicker
                value={imagePath}
                onChange={setImagePath}
                altFallback={nameEn || product.nameEn}
                disabled={savingDetails}
              />
            </div>

            <label className="block space-y-1 md:col-span-3">
              <span className="block text-[11px] font-bold tracking-wide text-muted-foreground uppercase">
                Category
              </span>
              <select
                value={categorySlug}
                onChange={(event) =>
                  setCategorySlug(event.target.value as "karuvadu" | "oorugai")
                }
                className="min-h-10 w-full rounded-xl border border-border bg-card px-3 text-sm font-semibold text-ink focus:border-ink focus:outline-none"
              >
                <option value="karuvadu">Karuvadu (Dried Fish)</option>
                <option value="oorugai">Oorugai (Fish Pickle)</option>
              </select>
            </label>

            <label className="block space-y-1 md:col-span-3">
              <span className="block text-[11px] font-bold tracking-wide text-muted-foreground uppercase">
                Badge Label
              </span>
              <input
                type="text"
                value={labelEn}
                onChange={(event) => setLabelEn(event.target.value)}
                placeholder="Sun-dried / Pickle"
                className="min-h-10 w-full rounded-xl border border-border bg-card px-3 text-sm text-ink placeholder:text-muted-foreground focus:border-ink focus:outline-none"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <label className="block space-y-1">
              <span className="block text-[11px] font-bold tracking-wide text-muted-foreground uppercase">
                English Name *
              </span>
              <input
                type="text"
                required
                value={nameEn}
                onChange={(event) => setNameEn(event.target.value)}
                className="min-h-10 w-full rounded-xl border border-border bg-card px-3 text-sm font-semibold text-ink focus:border-ink focus:outline-none"
              />
            </label>

            <label className="block space-y-1">
              <span className="block text-[11px] font-bold tracking-wide text-muted-foreground uppercase">
                Tamil Name
              </span>
              <input
                type="text"
                value={nameTa}
                onChange={(event) => setNameTa(event.target.value)}
                placeholder="e.g. நெத்திலி கருவாடு"
                className="min-h-10 w-full rounded-xl border border-border bg-card px-3 text-sm text-ink placeholder:text-muted-foreground focus:border-ink focus:outline-none"
              />
            </label>
          </div>

          <label className="block space-y-1">
            <span className="block text-[11px] font-bold tracking-wide text-muted-foreground uppercase">
              Summary
            </span>
            <input
              type="text"
              value={summaryEn}
              onChange={(event) => setSummaryEn(event.target.value)}
              placeholder="Short one-line description shown on product cards"
              className="min-h-10 w-full rounded-xl border border-border bg-card px-3 text-sm text-ink placeholder:text-muted-foreground focus:border-ink focus:outline-none"
            />
          </label>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <label className="block space-y-1">
              <span className="block text-[11px] font-bold tracking-wide text-muted-foreground uppercase">
                Shelf Life
              </span>
              <input
                type="text"
                value={shelfLifeEn}
                onChange={(event) => setShelfLifeEn(event.target.value)}
                placeholder="e.g. 60 days sealed"
                className="min-h-10 w-full rounded-xl border border-border bg-card px-3 text-sm text-ink placeholder:text-muted-foreground focus:border-ink focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="block text-[11px] font-bold tracking-wide text-muted-foreground uppercase">
                Salt Note
              </span>
              <input
                type="text"
                value={saltNoteEn}
                onChange={(event) => setSaltNoteEn(event.target.value)}
                placeholder="e.g. Medium sea salt"
                className="min-h-10 w-full rounded-xl border border-border bg-card px-3 text-sm text-ink placeholder:text-muted-foreground focus:border-ink focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="block text-[11px] font-bold tracking-wide text-muted-foreground uppercase">
                Packing Notes
              </span>
              <input
                type="text"
                value={packingNotesEn}
                onChange={(event) => setPackingNotesEn(event.target.value)}
                placeholder="e.g. Vacuum-sealed pouch"
                className="min-h-10 w-full rounded-xl border border-border bg-card px-3 text-sm text-ink placeholder:text-muted-foreground focus:border-ink focus:outline-none"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <label className="block space-y-1">
              <span className="block text-[11px] font-bold tracking-wide text-muted-foreground uppercase">
                Ingredients
              </span>
              <input
                type="text"
                value={ingredientsEn}
                onChange={(event) => setIngredientsEn(event.target.value)}
                placeholder="e.g. Coastal fish, sea salt"
                className="min-h-10 w-full rounded-xl border border-border bg-card px-3 text-sm text-ink placeholder:text-muted-foreground focus:border-ink focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="block text-[11px] font-bold tracking-wide text-muted-foreground uppercase">
                How to Prepare
              </span>
              <input
                type="text"
                value={howToPrepareEn}
                onChange={(event) => setHowToPrepareEn(event.target.value)}
                placeholder="e.g. Soak 10 mins in warm water, fry with shallots"
                className="min-h-10 w-full rounded-xl border border-border bg-card px-3 text-sm text-ink placeholder:text-muted-foreground focus:border-ink focus:outline-none"
              />
            </label>
          </div>

          <FishFactInputs
            bones={[bonesEn, setBonesEn]}
            texture={[textureEn, setTextureEn]}
            soak={[soakEn, setSoakEn]}
            bestDishes={[bestDishesEn, setBestDishesEn]}
            inputClassName="min-h-10 w-full rounded-xl border border-border bg-card px-3 text-sm text-ink placeholder:text-muted-foreground focus:border-ink focus:outline-none"
          />

          {detailsFeedback ? (
            <div
              role={detailsFeedback.kind === "error" ? "alert" : "status"}
              className={
                detailsFeedback.kind === "error"
                  ? "flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs font-semibold text-destructive"
                  : "flex items-center gap-2 rounded-lg border border-whatsapp/40 bg-whatsapp/15 px-3 py-2 text-xs font-semibold text-ink"
              }
            >
              {detailsFeedback.kind === "error" ? (
                <XCircleIcon className="size-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <CheckCircle2Icon className="size-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>{detailsFeedback.message}</span>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border/80 pt-3">
            <button
              type="button"
              onClick={() => setEditingDetails(false)}
              className="inline-flex min-h-9 items-center justify-center rounded-full border border-border bg-card px-4 text-xs font-bold text-ink hover:border-ink"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={savingDetails}
              className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-full bg-ink px-4 text-xs font-bold text-card transition-colors hover:bg-ink/90 disabled:opacity-50"
            >
              <SaveIcon className="size-3.5" aria-hidden="true" />
              <span>{savingDetails ? "Saving..." : "Save details"}</span>
            </button>
          </div>
        </form>
      ) : null}

      {/* Variants + Inline Add Pack Size */}
      <div className="mt-3.5 space-y-2.5">
        {product.variants.length === 0 ? (
          <p className="text-xs text-muted-foreground">No variants configured.</p>
        ) : (
          product.variants.map((variant) => (
            <VariantEditorRow key={variant.id} variant={variant} onSaved={onSaved} />
          ))
        )}

        {addingSize ? (
          <form
            onSubmit={handleAddVariant}
            className="rounded-xl border border-dashed border-ink/40 bg-secondary/40 p-3"
          >
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12 sm:items-end">
              <label className="block space-y-1 sm:col-span-3">
                <span className="block text-[11px] font-bold tracking-wide text-muted-foreground uppercase">
                  Size Label *
                </span>
                <input
                  type="text"
                  required
                  value={newSizeLabel}
                  onChange={(event) => {
                    setNewSizeLabel(event.target.value)
                    setNewSizeFeedback(null)
                  }}
                  placeholder="e.g. 1kg"
                  className="min-h-10 w-full rounded-xl border border-border bg-card px-3 text-sm font-semibold text-ink focus:border-ink focus:outline-none"
                />
              </label>

              <label className="block space-y-1 sm:col-span-3">
                <span className="block text-[11px] font-bold tracking-wide text-muted-foreground uppercase">
                  Price (₹) *
                </span>
                <input
                  type="number"
                  required
                  min="0"
                  step="0.01"
                  inputMode="decimal"
                  value={newPriceRupees}
                  onChange={(event) => {
                    setNewPriceRupees(event.target.value)
                    setNewSizeFeedback(null)
                  }}
                  placeholder="e.g. 640"
                  className="min-h-10 w-full rounded-xl border border-border bg-card px-3 text-sm font-semibold text-ink tabular-nums focus:border-ink focus:outline-none"
                />
              </label>

              <label className="block space-y-1 sm:col-span-2">
                <span className="block text-[11px] font-bold tracking-wide text-muted-foreground uppercase">
                  Initial On Hand *
                </span>
                <input
                  type="number"
                  required
                  min="0"
                  step="1"
                  inputMode="numeric"
                  value={newOnHand}
                  onChange={(event) => {
                    setNewOnHand(event.target.value)
                    setNewSizeFeedback(null)
                  }}
                  className="min-h-10 w-full rounded-xl border border-border bg-card px-3 text-sm font-semibold text-ink tabular-nums focus:border-ink focus:outline-none"
                />
              </label>

              <div className="flex flex-wrap items-center gap-2 sm:col-span-4 sm:justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setAddingSize(false)
                    setNewSizeFeedback(null)
                  }}
                  className="inline-flex min-h-10 items-center justify-center rounded-full border border-border bg-card px-3.5 text-xs font-bold text-ink hover:border-ink"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingNewSize}
                  className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full bg-ink px-4 text-xs font-bold text-card transition-colors hover:bg-ink/90 disabled:opacity-50"
                >
                  <PlusIcon className="size-3.5" aria-hidden="true" />
                  <span>{savingNewSize ? "Adding..." : "Add size"}</span>
                </button>
              </div>
            </div>
          </form>
        ) : (
          <div className="pt-1">
            <button
              type="button"
              onClick={() => {
                setAddingSize(true)
                setNewSizeFeedback(null)
              }}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-dashed border-ink/40 bg-background px-3.5 text-xs font-bold text-ink transition-colors hover:border-ink hover:bg-secondary"
            >
              <PlusIcon className="size-3.5" aria-hidden="true" />
              <span>Add pack size</span>
            </button>
          </div>
        )}

        {newSizeFeedback ? (
          <div
            role={newSizeFeedback.kind === "error" ? "alert" : "status"}
            className={
              newSizeFeedback.kind === "error"
                ? "flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-1.5 text-xs font-semibold text-destructive"
                : "flex items-center gap-2 rounded-lg border border-whatsapp/40 bg-whatsapp/15 px-3 py-1.5 text-xs font-semibold text-ink"
            }
          >
            {newSizeFeedback.kind === "error" ? (
              <XCircleIcon className="size-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <CheckCircle2Icon className="size-3.5 shrink-0" aria-hidden="true" />
            )}
            <span>{newSizeFeedback.message}</span>
          </div>
        ) : null}
      </div>
    </article>
  )
}

function ComboEditorCard({
  combo,
  onSaved,
}: {
  combo: OpsCombo
  onSaved: () => void
}) {
  const [priceInput, setPriceInput] = useState(() => paiseToRupeeInput(combo.pricePaise))
  const [active, setActive] = useState(combo.active)
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState<Feedback>(null)

  useEffect(() => {
    setPriceInput(paiseToRupeeInput(combo.pricePaise))
    setActive(combo.active)
  }, [combo.pricePaise, combo.active])

  const parsedPricePaise = rupeeInputToPaise(priceInput)
  const isDirty = parsedPricePaise !== combo.pricePaise || active !== combo.active

  async function handleSave() {
    const pricePaise = rupeeInputToPaise(priceInput)
    if (pricePaise === null) {
      setFeedback({ kind: "error", message: "Enter a valid combo price (₹0 or higher)." })
      return
    }
    setBusy(true)
    setFeedback(null)
    try {
      const response = await fetch("/api/ops/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "updateCombo",
          comboId: combo.id,
          active,
          pricePaise,
        }),
      })
      const data = (await response.json().catch(() => ({}))) as { error?: string }
      if (!response.ok) {
        setFeedback({
          kind: "error",
          message: data.error ?? `Could not update combo (HTTP ${response.status}).`,
        })
        return
      }
      setFeedback({
        kind: "success",
        message: `Saved ${combo.nameEn} (${formatRupees(pricePaise)}, ${active ? "Active" : "Paused"}).`,
      })
      onSaved()
    } catch {
      setFeedback({
        kind: "error",
        message: "Network error while saving combo. Please try again.",
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <article className="rounded-2xl border-2 border-border bg-card p-4 sm:p-5">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-center">
        <div className="flex items-start gap-3.5 lg:col-span-6">
          <div className="size-16 shrink-0 overflow-hidden rounded-xl border border-border bg-background">
            {combo.imagePath ? (
              <img
                src={combo.imagePath}
                alt={combo.nameEn}
                className="size-full object-cover"
              />
            ) : (
              <div className="flex size-full items-center justify-center text-muted-foreground">
                <SparklesIcon className="size-5" aria-hidden="true" />
              </div>
            )}
          </div>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-heading text-lg font-bold text-ink">{combo.nameEn}</h3>
              <span
                className={
                  active
                    ? "rounded-full border border-whatsapp/40 bg-whatsapp/15 px-2.5 py-0.5 text-[11px] font-bold text-ink"
                    : "rounded-full border border-border bg-muted px-2.5 py-0.5 text-[11px] font-bold text-muted-foreground"
                }
              >
                {active ? "Active" : "Paused"}
              </span>
            </div>
            <p className="text-xs font-medium text-muted-foreground">{combo.componentSummary}</p>
            <p className="text-[11px] text-muted-foreground">/{combo.slug}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-end gap-3 lg:col-span-6 lg:justify-end">
          <label className="block w-32 space-y-1">
            <span className="block text-[11px] font-bold tracking-wide text-muted-foreground uppercase">
              Price (₹)
            </span>
            <input
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              value={priceInput}
              onChange={(event) => {
                setPriceInput(event.target.value)
                setFeedback(null)
              }}
              aria-label={`${combo.nameEn} price in rupees`}
              className="min-h-10 w-full rounded-xl border border-border bg-background px-3 text-sm font-semibold text-ink tabular-nums focus:border-ink focus:outline-none"
            />
          </label>

          <button
            type="button"
            role="switch"
            aria-checked={active}
            onClick={() => {
              setActive((prev) => !prev)
              setFeedback(null)
            }}
            className={
              active
                ? "inline-flex min-h-10 items-center gap-2 rounded-full border border-ink bg-secondary px-3.5 text-xs font-bold text-ink transition-colors"
                : "inline-flex min-h-10 items-center gap-2 rounded-full border border-border bg-background px-3.5 text-xs font-bold text-muted-foreground transition-colors hover:border-ink"
            }
          >
            <span
              className={
                active
                  ? "size-2.5 rounded-full bg-whatsapp"
                  : "size-2.5 rounded-full bg-muted-foreground/40"
              }
              aria-hidden="true"
            />
            <span>{active ? "Active on storefront" : "Paused"}</span>
          </button>

          <button
            type="button"
            disabled={busy || !isDirty}
            onClick={handleSave}
            className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full bg-ink px-4 text-xs font-bold text-card transition-colors hover:bg-ink/90 disabled:opacity-40"
          >
            <SaveIcon className="size-3.5" aria-hidden="true" />
            <span>{busy ? "Saving..." : "Save"}</span>
          </button>
        </div>
      </div>

      {feedback ? (
        <div
          role={feedback.kind === "error" ? "alert" : "status"}
          className={
            feedback.kind === "error"
              ? "mt-3 flex items-center gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs font-semibold text-destructive"
              : "mt-3 flex items-center gap-2 rounded-xl border border-whatsapp/40 bg-whatsapp/15 px-3 py-2 text-xs font-semibold text-ink"
          }
        >
          {feedback.kind === "error" ? (
            <XCircleIcon className="size-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <CheckCircle2Icon className="size-3.5 shrink-0" aria-hidden="true" />
          )}
          <span>{feedback.message}</span>
        </div>
      ) : null}
    </article>
  )
}

type DraftVariant = {
  sizeLabel: string
  priceRupees: string
  onHand: string
}

const NEXT_SIZE_SUGGESTIONS = ["250g", "500g", "1kg", "2kg"]

export function ProductsOpsView({
  products,
  combos,
}: {
  products: OpsProduct[]
  combos: OpsCombo[]
}) {
  const router = useRouter()
  const [query, setQuery] = useState("")
  const [onlyLowStock, setOnlyLowStock] = useState(false)
  const [showAddForm, setShowAddForm] = useState(false)

  // Add Product form state
  const [categorySlug, setCategorySlug] = useState<"karuvadu" | "oorugai">("karuvadu")
  const [imagePath, setImagePath] = useState<string>(CATALOGUE_PHOTOS[0].path)
  const [nameEn, setNameEn] = useState("")
  const [nameTa, setNameTa] = useState("")
  const [slug, setSlug] = useState("")
  const [slugTouched, setSlugTouched] = useState(false)
  const [labelEn, setLabelEn] = useState("Sun-dried")
  const [summaryEn, setSummaryEn] = useState("")
  const [shelfLifeEn, setShelfLifeEn] = useState("")
  const [saltNoteEn, setSaltNoteEn] = useState("")
  const [ingredientsEn, setIngredientsEn] = useState("")
  const [howToPrepareEn, setHowToPrepareEn] = useState("")
  const [packingNotesEn, setPackingNotesEn] = useState("")
  const [bonesEn, setBonesEn] = useState("")
  const [textureEn, setTextureEn] = useState("")
  const [soakEn, setSoakEn] = useState("")
  const [bestDishesEn, setBestDishesEn] = useState("")
  const [draftVariants, setDraftVariants] = useState<DraftVariant[]>([
    { sizeLabel: "250g", priceRupees: "180", onHand: "15" },
    { sizeLabel: "500g", priceRupees: "340", onHand: "10" },
  ])
  const [creating, setCreating] = useState(false)
  const [createFeedback, setCreateFeedback] = useState<Feedback>(null)

  const liveProducts = useMemo(
    () => products.filter((product) => !product.archived),
    [products],
  )
  const archivedProducts = useMemo(
    () => products.filter((product) => product.archived),
    [products],
  )

  const lowStockCount = useMemo(() => {
    let count = 0
    for (const product of liveProducts) {
      for (const variant of product.variants) {
        if (variant.sellable <= 5) count += 1
      }
    }
    return count
  }, [liveProducts])

  const filteredProducts = useMemo(() => {
    const trimmed = query.trim().toLowerCase()
    return liveProducts.filter((product) => {
      if (onlyLowStock && !product.variants.some((variant) => variant.sellable <= 5)) {
        return false
      }
      if (!trimmed) return true
      return (
        product.nameEn.toLowerCase().includes(trimmed) ||
        (product.nameTa?.toLowerCase().includes(trimmed) ?? false) ||
        product.slug.toLowerCase().includes(trimmed) ||
        product.categorySlug.toLowerCase().includes(trimmed)
      )
    })
  }, [liveProducts, query, onlyLowStock])

  function handleNameEnChange(value: string) {
    setNameEn(value)
    if (!slugTouched) {
      setSlug(slugifyName(value))
    }
  }

  function updateDraftVariant(index: number, patch: Partial<DraftVariant>) {
    setDraftVariants((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, ...patch } : row)),
    )
  }

  function addDraftVariantRow() {
    setDraftVariants((prev) => {
      const existing = new Set(prev.map((row) => row.sizeLabel.trim().toLowerCase()))
      const suggested =
        NEXT_SIZE_SUGGESTIONS.find((size) => !existing.has(size.toLowerCase())) ?? ""
      return [...prev, { sizeLabel: suggested, priceRupees: "", onHand: "10" }]
    })
  }

  function resetAddForm() {
    setCategorySlug("karuvadu")
    setImagePath(CATALOGUE_PHOTOS[0].path)
    setNameEn("")
    setNameTa("")
    setSlug("")
    setSlugTouched(false)
    setLabelEn("Sun-dried")
    setSummaryEn("")
    setShelfLifeEn("")
    setSaltNoteEn("")
    setIngredientsEn("")
    setHowToPrepareEn("")
    setPackingNotesEn("")
    setBonesEn("")
    setTextureEn("")
    setSoakEn("")
    setBestDishesEn("")
    setDraftVariants([
      { sizeLabel: "250g", priceRupees: "180", onHand: "15" },
      { sizeLabel: "500g", priceRupees: "340", onHand: "10" },
    ])
  }

  async function handleCreateProduct(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (creating) return
    setCreateFeedback(null)

    const parsedVariants = []
    for (const row of draftVariants) {
      const pricePaise = rupeeInputToPaise(row.priceRupees)
      if (pricePaise === null) {
        setCreateFeedback({
          kind: "error",
          message: `Enter a valid price for ${row.sizeLabel || "each variant"}.`,
        })
        return
      }
      const onHand = parseWholeNumber(row.onHand)
      if (onHand === null) {
        setCreateFeedback({
          kind: "error",
          message: `Enter a whole-number stock count for ${row.sizeLabel || "each variant"}.`,
        })
        return
      }
      parsedVariants.push({
        sizeLabel: row.sizeLabel.trim(),
        pricePaise,
        onHand,
      })
    }

    setCreating(true)
    try {
      const response = await fetch("/api/ops/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "createProduct",
          slug: slug.trim(),
          categorySlug,
          imagePath,
          nameEn: nameEn.trim(),
          nameTa: nameTa.trim() || undefined,
          labelEn: labelEn.trim() || undefined,
          summaryEn: summaryEn.trim() || undefined,
          shelfLifeEn: shelfLifeEn.trim() || undefined,
          saltNoteEn: saltNoteEn.trim() || undefined,
          ingredientsEn: ingredientsEn.trim() || undefined,
          howToPrepareEn: howToPrepareEn.trim() || undefined,
          packingNotesEn: packingNotesEn.trim() || undefined,
          bonesEn: bonesEn.trim() || undefined,
          textureEn: textureEn.trim() || undefined,
          soakEn: soakEn.trim() || undefined,
          bestDishesEn: bestDishesEn.trim() || undefined,
          variants: parsedVariants,
        }),
      })
      const data = (await response.json().catch(() => ({}))) as {
        error?: string
        product?: { slug: string }
      }
      if (!response.ok) {
        setCreateFeedback({
          kind: "error",
          message: data.error ?? `Could not create product (HTTP ${response.status}).`,
        })
        return
      }
      const createdName = nameEn.trim()
      resetAddForm()
      setCreateFeedback({
        kind: "success",
        message: `Added "${createdName}" to the catalogue.`,
      })
      router.refresh()
    } catch {
      setCreateFeedback({
        kind: "error",
        message: "Network error while creating product. Please try again.",
      })
    } finally {
      setCreating(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold tracking-wide text-muted-foreground uppercase">
            Harbour Morning Catalogue
          </p>
          <h1 className="mt-1 font-heading text-2xl font-bold text-ink sm:text-3xl">
            Products, Stock &amp; Combos
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-full border border-border bg-card px-2.5 py-0.5 font-bold text-ink tabular-nums">
              {liveProducts.length} {liveProducts.length === 1 ? "product" : "products"}
            </span>
            <span className="rounded-full border border-border bg-card px-2.5 py-0.5 font-bold text-ink tabular-nums">
              {combos.length} {combos.length === 1 ? "combo" : "combos"}
            </span>
            {lowStockCount > 0 ? (
              <button
                type="button"
                aria-pressed={onlyLowStock}
                onClick={() => setOnlyLowStock((prev) => !prev)}
                className={
                  onlyLowStock
                    ? "inline-flex items-center gap-1.5 rounded-full border border-ink bg-ink px-3 py-0.5 font-bold text-card tabular-nums transition-colors hover:bg-ink/90"
                    : "inline-flex items-center gap-1.5 rounded-full border border-turmeric/60 bg-secondary px-3 py-0.5 font-bold text-ink tabular-nums transition-colors hover:border-ink"
                }
              >
                <span>{lowStockCount} low / sold out</span>
                {onlyLowStock ? <XIcon className="size-3" aria-hidden="true" /> : null}
              </button>
            ) : null}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowAddForm((prev) => !prev)}
          aria-expanded={showAddForm}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-ink px-5 text-sm font-bold text-card transition-colors hover:bg-ink/90"
        >
          <PlusIcon className="size-4" aria-hidden="true" />
          <span>Add Product</span>
          {showAddForm ? (
            <ChevronUpIcon className="size-4" aria-hidden="true" />
          ) : (
            <ChevronDownIcon className="size-4" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Collapsible Add Product Form */}
      {showAddForm ? (
        <section
          aria-label="Add new product"
          className="rounded-2xl border-2 border-border bg-card p-4 sm:p-6"
        >
          <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
            <div>
              <h2 className="font-heading text-lg font-bold text-ink">Add New Product</h2>
              <p className="text-xs text-muted-foreground">
                Creates the product, translations, and initial pack sizes in one step.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              aria-label="Close add product form"
              className="flex size-9 items-center justify-center rounded-full border border-border bg-background text-ink hover:border-ink"
            >
              <XIcon className="size-4" aria-hidden="true" />
            </button>
          </div>

          <form onSubmit={handleCreateProduct} className="mt-4 space-y-5">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
              <div className="md:col-span-6">
                <ProductPhotoPicker
                  value={imagePath}
                  onChange={setImagePath}
                  altFallback={nameEn || "New product photo"}
                  disabled={creating}
                />
              </div>

              <label className="block space-y-1 md:col-span-3">
                <span className="block text-[11px] font-bold tracking-wide text-muted-foreground uppercase">
                  Category
                </span>
                <select
                  value={categorySlug}
                  onChange={(event) => {
                    const next = event.target.value as "karuvadu" | "oorugai"
                    setCategorySlug(next)
                    setLabelEn(next === "oorugai" ? "Pickle" : "Sun-dried")
                  }}
                  className="min-h-10 w-full rounded-xl border border-border bg-background px-3 text-sm font-semibold text-ink focus:border-ink focus:outline-none"
                >
                  <option value="karuvadu">Karuvadu (Dried Fish · 5% GST)</option>
                  <option value="oorugai">Oorugai (Fish Pickle · 12% GST)</option>
                </select>
              </label>

              <label className="block space-y-1 md:col-span-3">
                <span className="block text-[11px] font-bold tracking-wide text-muted-foreground uppercase">
                  Badge Label
                </span>
                <input
                  type="text"
                  value={labelEn}
                  onChange={(event) => setLabelEn(event.target.value)}
                  placeholder="Sun-dried / Pickle"
                  className="min-h-10 w-full rounded-xl border border-border bg-background px-3 text-sm text-ink placeholder:text-muted-foreground focus:border-ink focus:outline-none"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <label className="block space-y-1">
                <span className="block text-[11px] font-bold tracking-wide text-muted-foreground uppercase">
                  English Name *
                </span>
                <input
                  type="text"
                  required
                  value={nameEn}
                  onChange={(event) => handleNameEnChange(event.target.value)}
                  placeholder="e.g. Sheela Karuvadu"
                  className="min-h-10 w-full rounded-xl border border-border bg-background px-3 text-sm font-semibold text-ink placeholder:text-muted-foreground focus:border-ink focus:outline-none"
                />
              </label>

              <label className="block space-y-1">
                <span className="block text-[11px] font-bold tracking-wide text-muted-foreground uppercase">
                  URL Slug *
                </span>
                <input
                  type="text"
                  required
                  value={slug}
                  onChange={(event) => {
                    setSlugTouched(true)
                    setSlug(event.target.value)
                  }}
                  placeholder="e.g. sheela-karuvadu"
                  className="min-h-10 w-full rounded-xl border border-border bg-background px-3 font-mono text-sm text-ink placeholder:text-muted-foreground focus:border-ink focus:outline-none"
                />
              </label>

              <label className="block space-y-1">
                <span className="block text-[11px] font-bold tracking-wide text-muted-foreground uppercase">
                  Tamil Name (optional)
                </span>
                <input
                  type="text"
                  value={nameTa}
                  onChange={(event) => setNameTa(event.target.value)}
                  placeholder="e.g. சீலா கருவாடு"
                  className="min-h-10 w-full rounded-xl border border-border bg-background px-3 text-sm text-ink placeholder:text-muted-foreground focus:border-ink focus:outline-none"
                />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="block text-[11px] font-bold tracking-wide text-muted-foreground uppercase">
                Summary
              </span>
              <input
                type="text"
                value={summaryEn}
                onChange={(event) => setSummaryEn(event.target.value)}
                placeholder="Short one-line description shown on product cards"
                className="min-h-10 w-full rounded-xl border border-border bg-background px-3 text-sm text-ink placeholder:text-muted-foreground focus:border-ink focus:outline-none"
              />
            </label>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <label className="block space-y-1">
                <span className="block text-[11px] font-bold tracking-wide text-muted-foreground uppercase">
                  Shelf Life
                </span>
                <input
                  type="text"
                  value={shelfLifeEn}
                  onChange={(event) => setShelfLifeEn(event.target.value)}
                  placeholder="e.g. 60 days sealed, cool dry place"
                  className="min-h-10 w-full rounded-xl border border-border bg-background px-3 text-sm text-ink placeholder:text-muted-foreground focus:border-ink focus:outline-none"
                />
              </label>
              <label className="block space-y-1">
                <span className="block text-[11px] font-bold tracking-wide text-muted-foreground uppercase">
                  Salt Note
                </span>
                <input
                  type="text"
                  value={saltNoteEn}
                  onChange={(event) => setSaltNoteEn(event.target.value)}
                  placeholder="e.g. Medium sea salt, rinse once"
                  className="min-h-10 w-full rounded-xl border border-border bg-background px-3 text-sm text-ink placeholder:text-muted-foreground focus:border-ink focus:outline-none"
                />
              </label>
              <label className="block space-y-1">
                <span className="block text-[11px] font-bold tracking-wide text-muted-foreground uppercase">
                  Packing Notes
                </span>
                <input
                  type="text"
                  value={packingNotesEn}
                  onChange={(event) => setPackingNotesEn(event.target.value)}
                  placeholder="e.g. Double vacuum-sealed pouch"
                  className="min-h-10 w-full rounded-xl border border-border bg-background px-3 text-sm text-ink placeholder:text-muted-foreground focus:border-ink focus:outline-none"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <label className="block space-y-1">
                <span className="block text-[11px] font-bold tracking-wide text-muted-foreground uppercase">
                  Ingredients
                </span>
                <input
                  type="text"
                  value={ingredientsEn}
                  onChange={(event) => setIngredientsEn(event.target.value)}
                  placeholder="e.g. Coastal fish, sea salt"
                  className="min-h-10 w-full rounded-xl border border-border bg-background px-3 text-sm text-ink placeholder:text-muted-foreground focus:border-ink focus:outline-none"
                />
              </label>
              <label className="block space-y-1">
                <span className="block text-[11px] font-bold tracking-wide text-muted-foreground uppercase">
                  How to Prepare
                </span>
                <input
                  type="text"
                  value={howToPrepareEn}
                  onChange={(event) => setHowToPrepareEn(event.target.value)}
                  placeholder="e.g. Soak 10 mins in warm water, fry with shallots"
                  className="min-h-10 w-full rounded-xl border border-border bg-background px-3 text-sm text-ink placeholder:text-muted-foreground focus:border-ink focus:outline-none"
                />
              </label>
            </div>

            <FishFactInputs
              bones={[bonesEn, setBonesEn]}
              texture={[textureEn, setTextureEn]}
              soak={[soakEn, setSoakEn]}
              bestDishes={[bestDishesEn, setBestDishesEn]}
              inputClassName="min-h-10 w-full rounded-xl border border-border bg-background px-3 text-sm text-ink placeholder:text-muted-foreground focus:border-ink focus:outline-none"
            />

            {/* Initial Pack Sizes (unlimited) */}
            <div className="space-y-2.5 rounded-xl border border-border bg-background/60 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold tracking-wide text-ink uppercase">
                  Initial Pack Sizes ({draftVariants.length})
                </p>
                <button
                  type="button"
                  onClick={addDraftVariantRow}
                  className="inline-flex min-h-8 items-center gap-1 rounded-full border border-border bg-card px-3 text-xs font-bold text-ink hover:border-ink"
                >
                  <PlusIcon className="size-3.5" aria-hidden="true" />
                  <span>Add pack size</span>
                </button>
              </div>

              <div className="space-y-2.5">
                {draftVariants.map((row, index) => (
                  <div
                    key={index}
                    className="grid grid-cols-1 gap-2.5 sm:grid-cols-12 sm:items-end"
                  >
                    <label className="block space-y-1 sm:col-span-4">
                      <span className="block text-[11px] font-bold text-muted-foreground uppercase">
                        Size Label *
                      </span>
                      <input
                        type="text"
                        required
                        value={row.sizeLabel}
                        onChange={(event) =>
                          updateDraftVariant(index, { sizeLabel: event.target.value })
                        }
                        placeholder="250g"
                        className="min-h-10 w-full rounded-xl border border-border bg-card px-3 text-sm font-semibold text-ink focus:border-ink focus:outline-none"
                      />
                    </label>
                    <label className="block space-y-1 sm:col-span-4">
                      <span className="block text-[11px] font-bold text-muted-foreground uppercase">
                        Price (₹) *
                      </span>
                      <input
                        type="number"
                        required
                        min="0"
                        step="0.01"
                        inputMode="decimal"
                        value={row.priceRupees}
                        onChange={(event) =>
                          updateDraftVariant(index, { priceRupees: event.target.value })
                        }
                        className="min-h-10 w-full rounded-xl border border-border bg-card px-3 text-sm font-semibold text-ink tabular-nums focus:border-ink focus:outline-none"
                      />
                    </label>
                    <label className="block space-y-1 sm:col-span-3">
                      <span className="block text-[11px] font-bold text-muted-foreground uppercase">
                        On Hand *
                      </span>
                      <input
                        type="number"
                        required
                        min="0"
                        step="1"
                        inputMode="numeric"
                        value={row.onHand}
                        onChange={(event) =>
                          updateDraftVariant(index, { onHand: event.target.value })
                        }
                        className="min-h-10 w-full rounded-xl border border-border bg-card px-3 text-sm font-semibold text-ink tabular-nums focus:border-ink focus:outline-none"
                      />
                    </label>
                    <div className="flex sm:col-span-1 sm:justify-end">
                      {draftVariants.length > 1 ? (
                        <button
                          type="button"
                          onClick={() =>
                            setDraftVariants((prev) => prev.filter((_, idx) => idx !== index))
                          }
                          aria-label={`Remove pack size ${row.sizeLabel || index + 1}`}
                          className="flex size-10 items-center justify-center rounded-xl border border-border bg-card text-muted-foreground hover:border-destructive hover:text-destructive"
                        >
                          <Trash2Icon className="size-4" aria-hidden="true" />
                        </button>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {createFeedback ? (
              <div
                role={createFeedback.kind === "error" ? "alert" : "status"}
                className={
                  createFeedback.kind === "error"
                    ? "flex items-center gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs font-semibold text-destructive"
                    : "flex items-center gap-2 rounded-xl border border-whatsapp/40 bg-whatsapp/15 px-3.5 py-2.5 text-xs font-semibold text-ink"
                }
              >
                {createFeedback.kind === "error" ? (
                  <XCircleIcon className="size-4 shrink-0" aria-hidden="true" />
                ) : (
                  <CheckCircle2Icon className="size-4 shrink-0" aria-hidden="true" />
                )}
                <span>{createFeedback.message}</span>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-4">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="inline-flex min-h-10 items-center justify-center rounded-full border border-border bg-background px-4 text-xs font-bold text-ink hover:border-ink"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creating}
                className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full bg-ink px-5 text-xs font-bold text-card transition-colors hover:bg-ink/90 disabled:opacity-50"
              >
                <PlusIcon className="size-3.5" aria-hidden="true" />
                <span>{creating ? "Creating..." : "Create Product"}</span>
              </button>
            </div>
          </form>
        </section>
      ) : null}

      {/* Products & Variants Section */}
      <section aria-label="Products and variants" className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-heading text-xl font-bold text-ink">Products &amp; Variants</h2>
            <p className="text-xs text-muted-foreground">
              Edit details, add pack sizes, adjust stock, or archive a product to take it off the shop.
            </p>
          </div>
          <div className="relative w-full sm:max-w-xs">
            <SearchIcon
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Filter products..."
              aria-label="Filter products"
              className="min-h-10 w-full rounded-full border border-border bg-card pr-9 pl-10 text-sm text-ink placeholder:text-muted-foreground focus:border-ink focus:outline-none"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear filter"
                className="absolute top-1/2 right-2.5 flex size-7 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-ink"
              >
                <XIcon className="size-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </div>

        {filteredProducts.length === 0 ? (
          <div className="rounded-2xl border-2 border-border bg-card px-6 py-10 text-center">
            <p className="font-heading text-lg font-bold text-ink">No matching products</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {liveProducts.length === 0
                ? archivedProducts.length > 0
                  ? "Every product is archived. Restore one below, or add a new product."
                  : "Use Add Product above to add your first karuvadu or oorugai item."
                : onlyLowStock
                  ? "No products match the current low / sold-out filter."
                  : "Try clearing your search filter."}
            </p>
            {onlyLowStock || query ? (
              <button
                type="button"
                onClick={() => {
                  setOnlyLowStock(false)
                  setQuery("")
                }}
                className="mt-3 inline-flex min-h-9 items-center rounded-full border border-ink bg-secondary px-4 text-xs font-bold text-ink"
              >
                Show all products
              </button>
            ) : null}
          </div>
        ) : (
          <div className="space-y-4">
            {filteredProducts.map((product) => (
              <ProductEditorCard
                key={product.id}
                product={product}
                onSaved={() => router.refresh()}
              />
            ))}
          </div>
        )}
      </section>

      {archivedProducts.length > 0 ? (
        <section aria-label="Archived products" className="space-y-4">
          <div>
            <h2 className="font-heading text-xl font-bold text-ink">Archived</h2>
            <p className="text-xs text-muted-foreground">
              These products are hidden from the shop. Restore one to sell it again.
            </p>
          </div>
          <div className="space-y-4">
            {archivedProducts.map((product) => (
              <ProductEditorCard
                key={product.id}
                product={product}
                onSaved={() => router.refresh()}
              />
            ))}
          </div>
        </section>
      ) : null}

      {/* Combos Section */}
      <section aria-label="Ready-made combos" className="space-y-4">
        <div>
          <h2 className="font-heading text-xl font-bold text-ink">Ready-Made Combos</h2>
          <p className="text-xs text-muted-foreground">
            Update combo pricing or pause a combo on the storefront.
          </p>
        </div>

        {combos.length === 0 ? (
          <div className="rounded-2xl border-2 border-border bg-card px-6 py-10 text-center">
            <p className="font-heading text-lg font-bold text-ink">No combos configured</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Combos added to the catalogue will appear here for price and availability control.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {combos.map((combo) => (
              <ComboEditorCard
                key={combo.id}
                combo={combo}
                onSaved={() => router.refresh()}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
