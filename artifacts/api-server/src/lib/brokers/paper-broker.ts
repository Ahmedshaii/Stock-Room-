import type { BrokerAccount, BrokerMarket, BrokerOrder, BrokerOrderResult, BrokerPosition, IBrokerProvider } from "./types.js";

export class PaperBroker implements IBrokerProvider {
  readonly market: BrokerMarket;
  private balance: number;
  private orders = new Map<string, BrokerOrderResult>();
  private positions: BrokerPosition[] = [];

  constructor(market: BrokerMarket, startingBalance?: number) {
    this.market = market;
    this.balance = startingBalance ?? (market === "PSX" ? 1_000_000 : 10_000);
  }

  async getAccount(): Promise<BrokerAccount> {
    return {
      accountId: `PAPER-${this.market}`,
      market: this.market,
      currency: this.market === "PSX" ? "PKR" : "USD",
      status: "paper",
    };
  }

  async placeOrder(order: BrokerOrder): Promise<BrokerOrderResult> {
    if (!order.symbol.trim() || !Number.isFinite(order.quantity) || order.quantity <= 0) {
      throw new Error("Valid symbol and quantity are required");
    }
    const price = order.type === "limit" ? order.limitPrice : order.referencePrice;
    if (!Number.isFinite(price) || (price ?? 0) <= 0) {
      throw new Error("A valid paper reference price is required");
    }
    const total = order.quantity * (price as number);
    if (!Number.isFinite(total) || total <= 0) throw new Error("Invalid order total");

    const currency = this.market === "PSX" ? "PKR" : "USD";
    const index = this.positions.findIndex(
      (p) => p.symbol === order.symbol.trim().toUpperCase(),
    );

    if (order.side === "buy") {
      if (total > this.balance) throw new Error("Insufficient paper balance");
      this.balance -= total;
      if (index >= 0) {
        const old = this.positions[index];
        const quantity = old.quantity + order.quantity;
        this.positions[index] = {
          ...old,
          quantity,
          averagePrice: (old.quantity * old.averagePrice + total) / quantity,
        };
      } else {
        this.positions.push({
          symbol: order.symbol.trim().toUpperCase(),
          quantity: order.quantity,
          averagePrice: price as number,
          currency,
        });
      }
    } else {
      if (index < 0 || this.positions[index].quantity < order.quantity) {
        throw new Error("Insufficient paper position to sell");
      }
      this.balance += total;
      const old = this.positions[index];
      const remaining = old.quantity - order.quantity;
      if (remaining === 0) this.positions.splice(index, 1);
      else this.positions[index] = { ...old, quantity: remaining };
    }

    const result: BrokerOrderResult = {
      orderId: `PAPER-${this.market}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      status: "filled",
      market: this.market,
    };
    this.orders.set(result.orderId, result);
    return result;
  }

  async getPositions(): Promise<BrokerPosition[]> {
    return this.positions.map((p) => ({ ...p }));
  }

  async getOrderStatus(orderId: string): Promise<BrokerOrderResult> {
    const order = this.orders.get(orderId);
    if (!order) throw new Error("Paper order not found");
    return { ...order };
  }

  getVirtualBalance(): number {
    return this.balance;
  }
}
