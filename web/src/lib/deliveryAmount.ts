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
