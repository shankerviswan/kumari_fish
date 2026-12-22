export function buildWhatsappHref(e164: string, text?: string): string | null {
  const digits = e164.replace(/\D/g, "")
  if (!digits) return null
  const base = `https://wa.me/${digits}`
  return text ? `${base}?text=${encodeURIComponent(text)}` : base
}
