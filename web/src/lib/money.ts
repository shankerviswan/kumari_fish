export function formatRupees(paise: number): string {
  const rupees = paise / 100
  const whole = rupees % 1 === 0
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: whole ? 0 : 2,
    minimumFractionDigits: whole ? 0 : 2,
  }).format(rupees)
}
