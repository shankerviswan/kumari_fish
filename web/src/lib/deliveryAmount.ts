import { formatRupees } from "./money"

/** Matches quoteCart: delivery is free when the item total meets the threshold, including ₹0. */
export function deliveryIsFree(subtotal: number, freeAbovePaise: number): boolean {
  return subtotal > 0 && subtotal >= freeAbovePaise
}

export function deliveryAmountPaise(
  subtotal: number,
  freeAbovePaise: number,
  deliveryChargePaise: number | null,
): number | null {
  if (deliveryChargePaise == null) return null
  if (deliveryIsFree(subtotal, freeAbovePaise)) return 0
  return deliveryChargePaise
}

export function courierFeeIsFree(chargePaise: number, freeAbovePaise: number): boolean {
  return chargePaise === 0 || freeAbovePaise === 0
}

function deliveryFeeSentence(label: string, chargePaise: number, freeAbovePaise: number): string {
  if (courierFeeIsFree(chargePaise, freeAbovePaise)) return `${label} Free.`
  return `${label} ${formatRupees(chargePaise)} · Free above ${formatRupees(freeAbovePaise)}.`
}

export function productDeliveryCopy({
  courierEnabled,
  courierChargePaise,
  courierFreeAbovePaise,
  localChargePaise,
  localFreeAbovePaise,
}: {
  courierEnabled: boolean
  courierChargePaise: number
  courierFreeAbovePaise: number
  localChargePaise: number | null
  localFreeAbovePaise: number | null
}): string | null {
  const sentences: string[] = []
  if (courierEnabled) {
    sentences.push(deliveryFeeSentence("Courier", courierChargePaise, courierFreeAbovePaise))
  }
  if (localChargePaise !== null && localFreeAbovePaise !== null) {
    sentences.push(deliveryFeeSentence("Local delivery", localChargePaise, localFreeAbovePaise))
  }
  return sentences.length > 0 ? sentences.join(" ") : null
}
