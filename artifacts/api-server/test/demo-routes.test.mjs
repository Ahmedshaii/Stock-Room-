import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import demoRouter from "../src/routes/demo.ts";

test("demo routes enforce trusted origins and validate orders", async () => {
  process.env.DATABASE_URL ||= "postgres://test:test@localhost:5432/test";

  const app = express();
  app.use(express.json());
  app.use("/api", demoRouter);

  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));

  try {
    const address = server.address();
    const base = `http://127.0.0.1:${address.port}/api/demo`;

    const blockedSession = await fetch(`${base}/session`, {
      method: "POST",
      headers: { Origin: "https://evil.example" },
    });
    assert.equal(blockedSession.status, 403);

    const missingOrigin = await fetch(`${base}/session`, {
      method: "POST",
    });
    assert.equal(missingOrigin.status, 403);

    const invalidOrder = await fetch(`${base}/orders`, {
      method: "POST",
      headers: {
        Origin: "https://world-solution-ai-web.vercel.app",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        market: "INVALID",
        side: "buy",
        symbol: "AAPL",
        quantity: "1",
      }),
    });
    assert.equal(invalidOrder.status, 400);
    const body = await invalidOrder.json();
    assert.equal(body.success, false);
    assert.equal(body.error, "Market must be PSX or US");
  } finally {
    await new Promise((resolve, reject) =>
      server.close((error) => error ? reject(error) : resolve())
    );
  }
});
