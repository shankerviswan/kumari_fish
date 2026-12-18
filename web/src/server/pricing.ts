export function divRoundHalfUp(numerator: number, denominator: number): number {
  return Math.floor((numerator + Math.floor(denominator / 2)) / denominator);
}

export function inclusiveTaxPaise(amountPaise: number, rateBps: number): number {
  if (amountPaise === 0 || rateBps === 0) return 0;
  return divRoundHalfUp(amountPaise * rateBps, 10000 + rateBps);
}

export type PriceLine = {
  kind: "variant" | "combo";
  nameEn: string;
  nameTa: string | null;
  sizeLabel?: string | null;
  unitPricePaise: number;
  quantity: number;
  taxRateBps: number;
  couponEligible: boolean;
  variantId: number | null;
  comboId: number | null;
  components: { variantId: number; quantity: number; orderLinePlaceholder?: number }[];
};

export type QuotedLine = PriceLine & {
  discountPaise: number;
  taxPaise: number;
};

export type Quote = {
  lines: QuotedLine[];
  itemsPaise: number;
  discountPaise: number;
  deliveryPaise: number;
  taxPaise: number;
  totalPaise: number;
};

export function quoteCart(input: {
  lines: PriceLine[];
  coupon: { discountType: "percent" | "flat"; discountValue: number; minEligiblePaise: number } | null;
  discountCapPaise: number;
  zone: { chargePaise: number; freeAbovePaise: number };
}): Quote {
  const itemsPaise = input.lines.reduce((sum, line) => sum + line.unitPricePaise * line.quantity, 0);
  const eligiblePaise = input.lines
    .filter((line) => line.couponEligible)
    .reduce((sum, line) => sum + line.unitPricePaise * line.quantity, 0);

  let discountPaise = 0;
  if (input.coupon) {
    if (eligiblePaise < input.coupon.minEligiblePaise) {
      throw new Error("COUPON_MIN");
    }
    discountPaise =
      input.coupon.discountType === "percent"
        ? Math.floor((eligiblePaise * input.coupon.discountValue) / 100)
        : Math.min(input.coupon.discountValue, eligiblePaise);
    if (discountPaise > input.discountCapPaise) {
      throw new Error("COUPON_CAP");
    }
  }

  const shares = allocateDiscount(
    input.lines.map((line) => (line.couponEligible ? line.unitPricePaise * line.quantity : 0)),
    discountPaise,
  );

  const lines: QuotedLine[] = input.lines.map((line, index) => {
    const gross = line.unitPricePaise * line.quantity;
    const discount = shares[index] ?? 0;
    return {
      ...line,
      discountPaise: discount,
      taxPaise: inclusiveTaxPaise(gross - discount, line.taxRateBps),
    };
  });

  const discountedItems = itemsPaise - discountPaise;
  const deliveryPaise = discountedItems >= input.zone.freeAbovePaise ? 0 : input.zone.chargePaise;
  const taxPaise = lines.reduce((sum, line) => sum + line.taxPaise, 0);
  return {
    lines,
    itemsPaise,
    discountPaise,
    deliveryPaise,
    taxPaise,
    totalPaise: discountedItems + deliveryPaise,
  };
}

function allocateDiscount(eligibleAmounts: number[], discount: number): number[] {
  const base = eligibleAmounts.reduce((sum, amount) => sum + amount, 0);
  if (discount === 0 || base === 0) return eligibleAmounts.map(() => 0);
  const shares = eligibleAmounts.map(() => 0);
  let remaining = discount;
  let lastEligible = -1;
  for (let i = 0; i < eligibleAmounts.length; i += 1) {
    if (eligibleAmounts[i] === 0) continue;
    lastEligible = i;
  }
  for (let i = 0; i < eligibleAmounts.length; i += 1) {
    if (eligibleAmounts[i] === 0 || i === lastEligible) continue;
    const share = Math.floor((eligibleAmounts[i] * discount) / base);
    shares[i] = share;
    remaining -= share;
  }
  if (lastEligible >= 0) shares[lastEligible] = remaining;
  return shares;
}
