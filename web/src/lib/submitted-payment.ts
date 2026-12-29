import { useSyncExternalStore } from "react"

// Remembers, for this tab only, that Razorpay reported a payment the webhook has not confirmed yet.
// Keyed by order number so the private order link is never stored.
const submittedKey = (orderId: number) => `kumari-payment-submitted-${orderId}`

export function markPaymentSubmitted(orderId: number) {
  try {
    window.sessionStorage.setItem(submittedKey(orderId), "1")
  } catch {
    // The customer has already paid, so a storage error must not stop them reaching their order.
  }
}

// Nothing to subscribe to: only this tab writes the flag, and the order page re-renders when it does.
const subscribe = () => () => {}

export function usePaymentSubmitted(orderId: number | null): boolean {
  return useSyncExternalStore(
    subscribe,
    () => orderId !== null && window.sessionStorage.getItem(submittedKey(orderId)) !== null,
    () => false,
  )
}
