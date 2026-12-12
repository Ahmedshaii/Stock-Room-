export type FeeMarket = "PSX" | "US";
export type FeeSide = "buy" | "sell";

export type DemoFeeConfig = {
  brokerRate: number;
  exchangeRate: number;
  regulatoryRate: number;
  taxRate: number;
  fixedCharge: number;
  wosaiRate: number;
};

export type DemoFeeBreakdown = {
  tradeValue: number;
  brokerFee: number;
  exchangeFee: number;
  regulatoryFee: number;
  estimatedTax: number;
  fixedCharge: number;
  wosaiFee: number;
  totalCharges: number;
  cashMovement: number;
  currency: "PKR" | "USD";
  isEstimate: true;
};

export const DEMO_FEE_CONFIG: Record<FeeMarket, DemoFeeConfig> = {
  PSX: {
    brokerRate: 0,
    exchangeRate: 0,
    regulatoryRate: 0,
    taxRate: 0,
    fixedCharge: 0,
    wosaiRate: 0,
  },
  US: {
    brokerRate: 0,
    exchangeRate: 0,
    regulatoryRate: 0,
    taxRate: 0,
    fixedCharge: 0,
    wosaiRate: 0,
  },
};

export function calculateDemoFees(input: {
  market: FeeMarket;
  side: FeeSide;
  quantity: number;
  price: number;
  config?: DemoFeeConfig;
}): DemoFeeBreakdown {
  const { market, side, quantity, price } = input;
  const config = input.config ?? DEMO_FEE_CONFIG[market];

  if (!Number.isFinite(quantity) || quantity <= 0) {
    throw new Error("Quantity must be greater than zero");
  }
  if (!Number.isFinite(price) || price <= 0) {
    throw new Error("Price must be greater than zero");
  }

  for (const [name, rate] of Object.entries(config)) {
    if (!Number.isFinite(rate) || rate < 0) {
      throw new Error(`${name} must be a non-negative number`);
    }
  }

  const tradeValue = roundMoney(quantity * price);
  const percentageFee = (rate: number) => roundMoney(tradeValue * rate);

  const brokerFee = percentageFee(config.brokerRate);
  const exchangeFee = percentageFee(config.exchangeRate);
  const regulatoryFee = percentageFee(config.regulatoryRate);
  const estimatedTax = percentageFee(config.taxRate);
  const fixedCharge = roundMoney(config.fixedCharge);
  const wosaiFee = percentageFee(config.wosaiRate);

  const totalCharges = roundMoney(
    brokerFee + exchangeFee + regulatoryFee +
    estimatedTax + fixedCharge + wosaiFee
  );

  return {
    tradeValue,
    brokerFee,
    exchangeFee,
    regulatoryFee,
    estimatedTax,
    fixedCharge,
    wosaiFee,
    totalCharges,
    cashMovement: roundMoney(
      side === "buy"
        ? -(tradeValue + totalCharges)
        : tradeValue - totalCharges
    ),
    currency: market === "PSX" ? "PKR" : "USD",
    isEstimate: true,
  };
}

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}
