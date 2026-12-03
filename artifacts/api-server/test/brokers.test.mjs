import assert from "node:assert/strict";
import test from "node:test";
import { PaperBroker } from "../src/lib/brokers/paper-broker.ts";

for (const market of ["PSX", "US"]) {
  test(`${market}: paper buy and sell`, async () => {
    const broker = new PaperBroker(market);
    const initial = broker.getVirtualBalance();

    const buy = await broker.placeOrder({
      symbol: "TEST", side: "buy", type: "market",
      quantity: 2, referencePrice: 100,
    });

    assert.equal(buy.status, "filled");
    assert.equal(broker.getVirtualBalance(), initial - 200);
    assert.equal((await broker.getPositions())[0].quantity, 2);

    const sell = await broker.placeOrder({
      symbol: "TEST", side: "sell", type: "market",
      quantity: 1, referencePrice: 110,
    });

    assert.equal(sell.status, "filled");
    assert.equal(broker.getVirtualBalance(), initial - 90);
    assert.equal((await broker.getPositions())[0].quantity, 1);
  });

  test(`${market}: rejects insufficient balance and overselling`, async () => {
    const broker = new PaperBroker(market, 100);

    await assert.rejects(
      () => broker.placeOrder({
        symbol: "TEST", side: "buy", type: "market",
        quantity: 2, referencePrice: 100,
      }),
      /Insufficient paper balance/
    );

    await assert.rejects(
      () => broker.placeOrder({
        symbol: "TEST", side: "sell", type: "market",
        quantity: 1, referencePrice: 10,
      }),
      /Insufficient paper position/
    );

    assert.equal(broker.getVirtualBalance(), 100);
    assert.deepEqual(await broker.getPositions(), []);
  });
}
