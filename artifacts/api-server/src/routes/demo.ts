import { Router } from "express";
import { and, eq, gt } from "drizzle-orm";
import {
  createDemoSessionToken,
  DEMO_SESSION_COOKIE,
  DEMO_SESSION_MAX_AGE,
  demoSessionCookieOptions,
  hashDemoSessionToken,
} from "../lib/demo-session.js";

const router = Router();

router.post("/demo/session", async (req, res) => {
  if (!process.env.DATABASE_URL) {
    return res.status(503).json({ success: false, error: "Demo service is temporarily unavailable" });
  }

  try {
    const { db, demoSessionsTable, demoAccountsTable } = await import("@workspace/db");
    const rawToken = req.cookies?.[DEMO_SESSION_COOKIE];
    const validToken =
      typeof rawToken === "string" && /^[A-Za-z0-9_-]{43}$/.test(rawToken)
        ? rawToken
        : null;

    if (validToken) {
      const tokenHash = hashDemoSessionToken(validToken);
      const [session] = await db
        .select()
        .from(demoSessionsTable)
        .where(and(
          eq(demoSessionsTable.tokenHash, tokenHash),
          gt(demoSessionsTable.expiresAt, new Date()),
        ))
        .limit(1);

      if (session) {
        await db.update(demoSessionsTable)
          .set({ lastSeenAt: new Date() })
          .where(eq(demoSessionsTable.id, session.id));

        const accounts = await db.select({
          market: demoAccountsTable.market,
          currency: demoAccountsTable.currency,
          balance: demoAccountsTable.balance,
        }).from(demoAccountsTable)
          .where(eq(demoAccountsTable.sessionId, session.id));

        return res.status(200).json({ success: true, accounts });
      }
    }

    const { token, tokenHash } = createDemoSessionToken();
    const expiresAt = new Date(Date.now() + DEMO_SESSION_MAX_AGE);

    const accounts = await db.transaction(async (tx) => {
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
      }).from(demoAccountsTable)
        .where(eq(demoAccountsTable.sessionId, session.id));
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

export default router;
