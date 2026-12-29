export function gramsFromLabel(label: string): number | null {
  const kg = label.match(/(\d+(?:\.\d+)?)\s*kg\b/i)
  if (kg) return Math.round(Number(kg[1]) * 1000)
  const grams = label.match(/(\d+(?:\.\d+)?)\s*g\b/i)
  return grams ? Number(grams[1]) : null
}

export function pricePerKgPaise(pricePaise: number, sizeLabel: string): number | null {
  const grams = gramsFromLabel(sizeLabel)
  if (!grams || grams <= 0) return null
  return Math.round((pricePaise * 1000) / grams)
}
