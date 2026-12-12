import { useCallback, useEffect, useState } from "react";

type Market = "PSX" | "US";
type Account = { market: Market; currency: string; balance: string; positions: Position[] };
type Position = { symbol: string; quantity: string; averagePrice: string; currency?: string };
type FeeBreakdown = {
  totalCharges: number;
  estimatedTax: number;
  wosaiFee: number;
  currency: "PKR" | "USD";
  isEstimate: true;
};

type Order = {
  id: string;
  market?: Market;
  symbol: string;
  side: string;
  quantity: string;
  executionPrice: string;
  status: string;
  createdAt: string;
  feeBreakdown?: FeeBreakdown;
};

const API = "/api/demo";

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`${API}${path}`, {
    credentials: "include",
    ...options,
    headers: { "Content-Type": "application/json", ...options?.headers },
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Request failed");
  return data as T;
}

function money(value: string | number, currency: string) {
  return new Intl.NumberFormat("en", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(Number(value || 0));
}

export default function DemoTrading() {
  const [market, setMarket] = useState<Market>("PSX");
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [symbol, setSymbol] = useState("OGDC.KA");
  const [quantity, setQuantity] = useState("1");
  const [side, setSide] = useState<"buy" | "sell">("buy");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const loadData = useCallback(async () => {
    const [portfolioData, orderData] = await Promise.all([
      request<{ portfolio: Account[] }>("/portfolio"),
      request<{ orders: Order[] }>("/orders"),
    ]);
    setAccounts(portfolioData.portfolio || []);
    setOrders(orderData.orders || []);
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        await request("/session", { method: "POST" });
        const [portfolioData, orderData] = await Promise.all([
          request<{ portfolio: Account[] }>("/portfolio"),
          request<{ orders: Order[] }>("/orders"),
        ]);
        if (active) {
          setAccounts(portfolioData.portfolio || []);
          setOrders(orderData.orders || []);
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Demo account unavailable");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    setSymbol(market === "PSX" ? "OGDC.KA" : "AAPL");
  }, [market]);

  const account = accounts.find(item => item.market === market);
  const refresh = async () => {
    try {
      await loadData();
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not refresh account");
    }
  };

  const placeOrder = async () => {
    const cleanSymbol = symbol.trim().toUpperCase();
    const amount = Number(quantity);
    if (!/^[A-Z0-9.^=_-]{1,20}$/.test(cleanSymbol)) {
      setError("Enter a valid ticker symbol.");
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0 || amount > 100000000) {
      setError("Enter a valid quantity greater than zero.");
      return;
    }
    const confirmed = window.confirm(
      `Confirm DEMO ${side.toUpperCase()} ${amount} ${cleanSymbol} on ${market}? No real money is used.`
    );
    if (!confirmed) return;

    setSubmitting(true);
    setError("");
    setMessage("");
    try {
      const result = await request<{ order: Order; priceDate: string; account: { balance: string }; feeBreakdown: FeeBreakdown }> (
        "/orders",
        {
          method: "POST",
          body: JSON.stringify({ market, side, symbol: cleanSymbol, quantity: String(amount) }),
        }
      );
      await loadData();
      setMessage(
        `Demo ${side} filled: ${cleanSymbol} · ${result.priceDate} · ${money(
          result.order.executionPrice, market === "PSX" ? "PKR" : "USD"
        )} · Estimated charges: ${money(
          result.feeBreakdown.totalCharges, result.feeBreakdown.currency
        )}`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Order could not be completed");
    } finally {
      setSubmitting(false);
    }
  };

  const currency = market === "PSX" ? "PKR" : "USD";

  return (
    <section className="panel mt-8 space-y-5 p-5 sm:p-6" aria-label="Demo trading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">World Solution AI</p>
          <h2 className="serif-display mt-1 text-2xl">Demo Trading</h2>
          <p className="mt-1 text-xs text-muted-foreground">Practice with virtual funds. No real money.</p>
        </div>
        <button onClick={refresh} disabled={loading || submitting}
          className="rounded-lg border border-border px-3 py-2 text-sm hover:bg-muted disabled:opacity-50">
          Refresh account
        </button>
      </div>

      <div className="flex gap-2" role="group" aria-label="Select market">
        {(["PSX", "US"] as Market[]).map(item => (
          <button key={item} onClick={() => setMarket(item)}
            className={`rounded-lg px-5 py-2 text-sm font-semibold ${
              market === item ? "bg-primary text-primary-foreground" : "border border-border hover:bg-muted"
            }`}>
            {item === "PSX" ? "Pakistan (PSX)" : "United States"}
          </button>
        ))}
      </div>

      {error && <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
      {message && <p role="status" className="rounded-lg bg-primary/10 p-3 text-sm text-primary">{message}</p>}

      {loading ? <p className="py-6 text-sm text-muted-foreground">Loading your demo account…</p> : (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-border p-4">
              <p className="text-xs text-muted-foreground">Available demo cash</p>
              <p className="mono-data mt-2 text-2xl font-semibold">
                {account ? money(account.balance, currency) : "—"}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">{market} account</p>
            </div>
            <div className="rounded-xl border border-border p-4">
              <p className="text-xs text-muted-foreground">Open positions</p>
              <p className="mono-data mt-2 text-2xl font-semibold">{account?.positions?.length ?? 0}</p>
              <p className="mt-1 text-xs text-muted-foreground">Held in this demo account</p>
            </div>
          </div>

          <div className="rounded-xl border border-border p-4">
            <h3 className="font-semibold">Place a demo order</h3>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="text-sm">
                <span className="mb-1 block text-muted-foreground">Ticker symbol</span>
                <input value={symbol} onChange={e => setSymbol(e.target.value)}
                  className="h-11 w-full rounded-lg border border-border bg-background px-3 uppercase"
                  maxLength={20} placeholder={market === "PSX" ? "OGDC.KA" : "AAPL"} />
              </label>
              <label className="text-sm">
                <span className="mb-1 block text-muted-foreground">Quantity</span>
                <input type="number" min="0.0001" step="0.0001" value={quantity}
                  onChange={e => setQuantity(e.target.value)}
                  className="h-11 w-full rounded-lg border border-border bg-background px-3" />
              </label>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <button onClick={() => setSide("buy")}
                className={`rounded-lg px-5 py-2 text-sm font-semibold ${
                  side === "buy" ? "bg-emerald-700 text-white" : "border border-border"
                }`}>BUY</button>
              <button onClick={() => setSide("sell")}
                className={`rounded-lg px-5 py-2 text-sm font-semibold ${
                  side === "sell" ? "bg-red-700 text-white" : "border border-border"
                }`}>SELL</button>
              <button onClick={placeOrder} disabled={submitting || loading || !account}
                className="ml-auto rounded-lg bg-primary px-6 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50">
                {submitting ? "Processing…" : `Confirm demo ${side.toUpperCase()}`}
              </button>
            </div>
            <p className="mt-3 text-xs leading-5 text-muted-foreground">
              Orders execute using Yahoo Finance historical daily closing prices, not live market prices.
              Check the ticker and price date in the confirmation message.
            </p>
          </div>

          <div>
            <h3 className="mb-3 font-semibold">Your {market} holdings</h3>
            {!account?.positions?.length ? (
              <p className="rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">No open positions yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="text-xs text-muted-foreground"><tr>
                    <th className="py-2">Symbol</th><th>Quantity</th><th>Average price</th>
                  </tr></thead>
                  <tbody>{account.positions.map(position => (
                    <tr key={position.symbol} className="border-t border-border">
                      <td className="py-3 font-semibold">{position.symbol}</td>
                      <td className="mono-data">{position.quantity}</td>
                      <td className="mono-data">{money(position.averagePrice, currency)}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            )}
          </div>

          <div>
            <h3 className="mb-3 font-semibold">Recent demo orders</h3>
            {!orders.length ? (
              <p className="rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">No demo orders yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="text-xs text-muted-foreground"><tr>
                    <th className="py-2">Date</th><th>Market</th><th>Order</th><th>Qty</th><th>Price</th><th>Est. charges</th><th>Status</th>
                  </tr></thead>
                  <tbody>{orders.map(order => (
                    <tr key={order.id} className="border-t border-border">
                      <td className="whitespace-nowrap py-3">{new Date(order.createdAt).toLocaleDateString()}</td>
                      <td>{order.market || "—"}</td>
                      <td className={order.side === "buy" ? "font-semibold text-emerald-700" : "font-semibold text-red-700"}>
                        {order.side?.toUpperCase()} {order.symbol}
                      </td>
                      <td className="mono-data">{order.quantity}</td>
                      <td className="mono-data whitespace-nowrap">{money(order.executionPrice, order.market === "PSX" ? "PKR" : "USD")}</td>
                      <td className="mono-data whitespace-nowrap">
                        {order.feeBreakdown
                          ? money(order.feeBreakdown.totalCharges, order.feeBreakdown.currency)
                          : "—"}
                      </td>
                      <td className="capitalize">{order.status}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
      <p className="border-t border-border pt-4 text-xs leading-5 text-muted-foreground">
        Demo only · Virtual balances · Historical prices. Estimated charges are configurable
        demo assumptions, not official broker tariffs or statutory tax calculations.
        WOSAI platform fee is currently zero. Actual charges may vary.
        Not a live brokerage or investment advice.
      </p>
    </section>
  );
}
