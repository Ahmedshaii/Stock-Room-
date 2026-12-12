import { Router } from "express";
import { and, eq, gt, gte, sql } from "drizzle-orm";
import {
  createDemoSessionToken,
  DEMO_SESSION_COOKIE,
  DEMO_SESSION_MAX_AGE,
  demoSessionCookieOptions,
  hashDemoSessionToken,
} from "../lib/demo-session.js";
import { getStockHistory } from "../lib/stocks-service.js";
import { calculateDemoFees } from "../lib/fees/demo-fees.js";

const router = Router();
const DAY = 24 * 60 * 60 * 1000;

class DemoError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function findSession(db: any, rawToken: unknown) {
  if (typeof rawToken !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(rawToken)) {
    return null;
  }
  const { demoSessionsTable } = await import("@workspace/db");
  const [session] = await db.select().from(demoSessionsTable).where(and(
    eq(demoSessionsTable.tokenHash, hashDemoSessionToken(rawToken)),
    gt(demoSessionsTable.expiresAt, new Date()),
  )).limit(1);
  if (session) {
    await db.update(demoSessionsTable)
      .set({ lastSeenAt: new Date() })
      .where(eq(demoSessionsTable.id, session.id));
  }
  return session ?? null;
}

function hasTrustedDemoOrigin(req: { get(name: string): string | undefined }) {
  const origin = req.get("origin");
  if (!origin) return false;

  const allowed = new Set([
    "https://world-solution-ai-web.vercel.app",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    ...(process.env.DEMO_ALLOWED_ORIGINS ?? "")
      .split(",").map((value) => value.trim()).filter(Boolean),
  ]);

  return allowed.has(origin);
}

router.post("/demo/session", async (req, res) => {
  if (!hasTrustedDemoOrigin(req)) {
    return res.status(403).json({ success: false, error: "Untrusted request origin" });
  }

  if (!process.env.DATABASE_URL) {
    return res.status(503).json({ success: false, error: "Demo service is temporarily unavailable" });
  }
  try {
    const { db, demoSessionsTable, demoAccountsTable } = await import("@workspace/db");
    const existing = await findSession(db, req.cookies?.[DEMO_SESSION_COOKIE]);
    if (existing) {
      const accounts = await db.select({
        market: demoAccountsTable.market,
        currency: demoAccountsTable.currency,
        balance: demoAccountsTable.balance,
      }).from(demoAccountsTable).where(eq(demoAccountsTable.sessionId, existing.id));
      return res.status(200).json({ success: true, accounts });
    }

    const { token, tokenHash } = createDemoSessionToken();
    const expiresAt = new Date(Date.now() + DEMO_SESSION_MAX_AGE);
    const accounts = await db.transaction(async (tx: any) => {
      const [session] = await tx.insert(demoSessionsTable)
        .values({ tokenHash, expiresAt })
        .returning({ id: demoSessionsTable.id });
      await tx.insert(demoAccountsTable).values([
        { sessionId: session.id, market: "PSX", currency: "PKR", balance: "1000000.0000" },
        { sessionId: session.id, market: "US", currency: "USD", balance: "10000.0000" },
      ]);
      return tx.select({
        market: demoAccountsTable.market,
        currency: demoAccountsTable.currency,
        balance: demoAccountsTable.balance,
      }).from(demoAccountsTable).where(eq(demoAccountsTable.sessionId, session.id));
    });

    res.cookie(DEMO_SESSION_COOKIE, token, {
      ...demoSessionCookieOptions(),
      maxAge: DEMO_SESSION_MAX_AGE,
    });
    return res.status(201).json({ success: true, accounts });
  } catch {
    return res.status(503).json({ success: false, error: "Demo service is temporarily unavailable" });
  }
});

/** Paper-market order. Price is fetched and verified by the server, never accepted from the client. */
router.post("/demo/orders", async (req, res) => {
  if (!hasTrustedDemoOrigin(req)) {
    return res.status(403).json({ success: false, error: "Untrusted request origin" });
  }

  if (!process.env.DATABASE_URL) {
    return res.status(503).json({ success: false, error: "Demo service is temporarily unavailable" });
  }

  try {
    const market = req.body?.market;
    const side = req.body?.side;
    const symbol = typeof req.body?.symbol === "string" ? req.body.symbol.trim().toUpperCase() : "";
    const quantity = String(req.body?.quantity ?? "");

    if (market !== "PSX" && market !== "US") {
      throw new DemoError(400, "Market must be PSX or US");
    }
    if (side !== "buy" && side !== "sell") {
      throw new DemoError(400, "Side must be buy or sell");
    }
    if (!/^[A-Z0-9.^=_-]{1,24}$/.test(symbol)) {
      throw new DemoError(400, "Invalid stock symbol");
    }
    if (!/^(?:0|[1-9]\d{0,11})(?:\.\d{1,8})?$/.test(quantity) || Number(quantity) <= 0) {
      throw new DemoError(400, "Quantity must be greater than zero with at most 8 decimals");
    }

    const { db, demoSessionsTable, demoAccountsTable, demoOrdersTable, demoPositionsTable } =
      await import("@workspace/db");
    const session = await findSession(db, req.cookies?.[DEMO_SESSION_COOKIE]);
    if (!session) throw new DemoError(401, "Demo session expired. Start a new demo session.");

    const history = await getStockHistory(symbol, "1y", { forceRefresh: true });
    const expectedCurrency = market === "PSX" ? "PKR" : "USD";
    if (history.currency !== expectedCurrency) {
      throw new DemoError(400, `This instrument is not priced in ${expectedCurrency} for the selected market`);
    }
    const price = history.latest.close;
    if (!Number.isFinite(price) || price <= 0) {
      throw new DemoError(502, "Market data returned an invalid closing price");
    }
    const closeTime = Date.parse(`${history.latest.date}T23:59:59.999Z`);
    if (!Number.isFinite(closeTime) || Date.now() - closeTime > 7 * DAY) {
      throw new DemoError(409, "Latest available closing price is too old for a demo order");
    }
    const priceText = price.toFixed(8);
    const feeBreakdown = calculateDemoFees({
      market,
      side,
      quantity: Number(quantity),
      price,
    });
    const cashMovementText = feeBreakdown.cashMovement.toFixed(2);
    const buyDebitText = (-feeBreakdown.cashMovement).toFixed(2);

    const result = await db.transaction(async (tx: any) => {
      const [account] = await tx.select().from(demoAccountsTable)
        .where(and(
          eq(demoAccountsTable.sessionId, session.id),
          eq(demoAccountsTable.market, market),
        )).for("update").limit(1);

      if (!account) throw new DemoError(404, "Demo account not found");
      if (account.currency !== expectedCurrency) throw new DemoError(409, "Account currency mismatch");

      if (side === "buy") {
        const [updated] = await tx.update(demoAccountsTable)
          .set({
            balance: sql`${demoAccountsTable.balance} + ${cashMovementText}::numeric`,
            updatedAt: new Date(),
          })
          .where(and(
            eq(demoAccountsTable.id, account.id),
            gte(demoAccountsTable.balance, buyDebitText),
          ))
          .returning({ balance: demoAccountsTable.balance });

        if (!updated) throw new DemoError(409, "Insufficient demo cash balance");

        await tx.insert(demoPositionsTable).values({
          accountId: account.id,
          symbol,
          quantity,
          averagePrice: priceText,
          currency: expectedCurrency,
        }).onConflictDoUpdate({
          target: [demoPositionsTable.accountId, demoPositionsTable.symbol],
          set: {
            quantity: sql`${demoPositionsTable.quantity} + EXCLUDED.quantity`,
            averagePrice: sql`(
              (${demoPositionsTable.quantity} * ${demoPositionsTable.averagePrice}) +
              (EXCLUDED.quantity * EXCLUDED.average_price)
            ) / (${demoPositionsTable.quantity} + EXCLUDED.quantity)`,
            updatedAt: new Date(),
          },
        });
      } else {
        const [position] = await tx.select().from(demoPositionsTable)
          .where(and(
            eq(demoPositionsTable.accountId, account.id),
            eq(demoPositionsTable.symbol, symbol),
            gte(demoPositionsTable.quantity, quantity),
          )).for("update").limit(1);

        if (!position) throw new DemoError(409, "Insufficient shares in this demo portfolio");

        const exactSale = await tx.execute(sql`
          SELECT (${position.quantity}::numeric = ${quantity}::numeric) AS exact
        `);
        const isExact = Boolean((exactSale as any).rows?.[0]?.exact);

        if (isExact) {
          await tx.delete(demoPositionsTable).where(eq(demoPositionsTable.id, position.id));
        } else {
          await tx.update(demoPositionsTable).set({
            quantity: sql`${demoPositionsTable.quantity} - ${quantity}::numeric`,
            updatedAt: new Date(),
          }).where(eq(demoPositionsTable.id, position.id));
        }

        await tx.update(demoAccountsTable).set({
          balance: sql`${demoAccountsTable.balance} + ${cashMovementText}::numeric`,
          updatedAt: new Date(),
        }).where(eq(demoAccountsTable.id, account.id));
      }

      const [order] = await tx.insert(demoOrdersTable).values({
        accountId: account.id,
        symbol,
        side,
        orderType: "market",
        quantity,
        executionPrice: priceText,
        status: "filled",
        feeBreakdown,
      }).returning();

      const [updatedAccount] = await tx.select({
        balance: demoAccountsTable.balance,
        currency: demoAccountsTable.currency,
      }).from(demoAccountsTable).where(eq(demoAccountsTable.id, account.id));

      return { order, account: updatedAccount };
    });

    return res.status(201).json({
      success: true,
      demo: true,
      priceSource: "Yahoo Finance historical daily close",
      priceDate: history.latest.date,
      order: result.order,
      feeBreakdown,
      account: result.account,
    });
  } catch (error) {
    if (error instanceof DemoError) {
      return res.status(error.status).json({ success: false, error: error.message });
    }
    return res.status(502).json({ success: false, error: "Demo order could not be completed. Please retry." });
  }
});

/** Current demo balances and open positions. */
router.get("/demo/portfolio", async (req, res) => {
  try {
    const { db, demoAccountsTable, demoPositionsTable } = await import("@workspace/db");
    const session = await findSession(db, req.cookies?.[DEMO_SESSION_COOKIE]);
    if (!session) return res.status(401).json({ success: false, error: "Demo session required" });

    const market = req.query.market;
    if (market !== undefined && market !== "PSX" && market !== "US") {
      return res.status(400).json({ success: false, error: "Market must be PSX or US" });
    }

    const conditions = [eq(demoAccountsTable.sessionId, session.id)];
    if (market) conditions.push(eq(demoAccountsTable.market, market as "PSX" | "US"));

    const accounts = await db.select().from(demoAccountsTable).where(and(...conditions));
    const portfolio = await Promise.all(accounts.map(async (account: any) => ({
      market: account.market,
      currency: account.currency,
      balance: account.balance,
      positions: await db.select().from(demoPositionsTable)
        .where(eq(demoPositionsTable.accountId, account.id)),
    })));

    return res.json({ success: true, portfolio });
  } catch {
    return res.status(503).json({ success: false, error: "Portfolio is temporarily unavailable" });
  }
});

/** Most recent 100 demo orders. */
router.get("/demo/orders", async (req, res) => {
  try {
    const { db, demoAccountsTable, demoOrdersTable } = await import("@workspace/db");
    const session = await findSession(db, req.cookies?.[DEMO_SESSION_COOKIE]);
    if (!session) return res.status(401).json({ success: false, error: "Demo session required" });

    const accounts = await db.select().from(demoAccountsTable)
      .where(eq(demoAccountsTable.sessionId, session.id));
    const accountIds = accounts.map((account: any) => account.id);
    if (accountIds.length === 0) return res.json({ success: true, orders: [] });

    const { inArray, desc } = await import("drizzle-orm");
    const orders = await db.select().from(demoOrdersTable)
      .where(inArray(demoOrdersTable.accountId, accountIds))
      .orderBy(desc(demoOrdersTable.createdAt))
      .limit(100);

    const marketByAccount = new Map(accounts.map((account: any) => [account.id, account.market]));
    const ordersWithMarket = orders.map((order: any) => ({
      ...order,
      market: marketByAccount.get(order.accountId),
    }));

    return res.json({ success: true, orders: ordersWithMarket });
  } catch {
    return res.status(503).json({ success: false, error: "Order history is temporarily unavailable" });
  }
});

export default router;
