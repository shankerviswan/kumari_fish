export function latePaidCancelDetail(orderId: number): string {
  return `Payment for order ${orderId} arrived after this order ended. The shop will check it. Do not pay again.`
}
