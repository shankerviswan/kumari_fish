export type RazorpayPayment = {
  keyId: string
  orderId: string
  amountPaise: number
}

type RazorpayOptions = {
  key: string
  amount: number
  currency: string
  name: string
  order_id: string
  prefill: { name: string; contact: string }
  handler: () => void
  modal: { ondismiss: () => void }
}

type RazorpayInstance = { open: () => void }
type RazorpayConstructor = new (options: RazorpayOptions) => RazorpayInstance

declare global {
  interface Window {
    Razorpay?: RazorpayConstructor
  }
}

function loadRazorpayCheckout(): Promise<RazorpayConstructor> {
  if (window.Razorpay) return Promise.resolve(window.Razorpay)
  return new Promise((resolve, reject) => {
    const src = "https://checkout.razorpay.com/v1/checkout.js"
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${src}"]`)
    const script = existing ?? document.createElement("script")
    const onLoad = () => {
      if (window.Razorpay) resolve(window.Razorpay)
      else {
        script.remove()
        reject(new Error("Razorpay Checkout failed to initialize."))
      }
    }
    const onError = () => {
      script.remove()
      reject(new Error("Could not load Razorpay Checkout."))
    }
    script.addEventListener("load", onLoad, { once: true })
    script.addEventListener("error", onError, { once: true })
    if (!existing) {
      script.src = src
      script.async = true
      document.body.appendChild(script)
    }
  })
}

/**
 * Resolves when the payment window closes and rejects when it cannot open.
 * "submitted" never confirms payment; only the signed webhook does that on the server.
 */
export async function openRazorpayCheckout(
  payment: RazorpayPayment,
  shopName: string,
  customer: { name: string; phone: string },
): Promise<"submitted" | "dismissed"> {
  const Razorpay = await loadRazorpayCheckout()
  return new Promise((resolve) => {
    new Razorpay({
      key: payment.keyId,
      amount: payment.amountPaise,
      currency: "INR",
      name: shopName,
      order_id: payment.orderId,
      prefill: { name: customer.name, contact: customer.phone },
      handler: () => resolve("submitted"),
      modal: { ondismiss: () => resolve("dismissed") },
    }).open()
  })
}
