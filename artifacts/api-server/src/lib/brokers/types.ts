export type BrokerMarket = "PSX" | "US";

export type OrderSide = "buy" | "sell";

export type OrderType = "market" | "limit";

export type OrderStatus =
  | "pending"
  | "accepted"
  | "partially_filled"
  | "filled"
  | "cancelled"
  | "rejected";

export interface BrokerAccount {
  accountId: string;
  market: BrokerMarket;
  currency: "PKR" | "USD";
  status: "paper" | "active" | "restricted";
}

export interface BrokerOrder {
  symbol: string;
  side: OrderSide;
  type: OrderType;
  quantity: number;
  limitPrice?: number;
  referencePrice?: number; // Paper-only simulated market price.
}

export interface BrokerOrderResult {
  orderId: string;
  status: OrderStatus;
  market: BrokerMarket;
}

export interface BrokerPosition {
  symbol: string;
  quantity: number;
  averagePrice: number;
  currency: "PKR" | "USD";
}

export interface IBrokerProvider {
  readonly market: BrokerMarket;
  getAccount(): Promise<BrokerAccount>;
  placeOrder(order: BrokerOrder): Promise<BrokerOrderResult>;
  getPositions(): Promise<BrokerPosition[]>;
  getOrderStatus(orderId: string): Promise<BrokerOrderResult>;
}
