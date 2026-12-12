import test from "node:test";
import assert from "node:assert/strict";
import { calculateDemoFees } from "../src/lib/fees/demo-fees.ts";

test("PSX and US demo defaults charge zero fees", () => {
  for (const market of ["PSX", "US"]) {
    const result = calculateDemoFees({
      market, side: "buy", quantity: 2, price: 100,
    });
    assert.equal(result.totalCharges, 0);
    assert.equal(result.wosaiFee, 0);
    assert.equal(result.isEstimate, true);
  }
});

test("BUY deducts trade value plus configurable charges", () => {
  const result = calculateDemoFees({
    market: "PSX",
    side: "buy",
    quantity: 10,
    price: 100,
    config: {
      brokerRate: 0.01,
      exchangeRate: 0.002,
      regulatoryRate: 0,
      taxRate: 0.005,
      fixedCharge: 2,
      wosaiRate: 0,
    },
  });
  assert.equal(result.tradeValue, 1000);
  assert.equal(result.totalCharges, 19);
  assert.equal(result.cashMovement, -1019);
  assert.equal(result.currency, "PKR");
});

test("SELL deducts charges from sale proceeds", () => {
  const result = calculateDemoFees({
    market: "US",
    side: "sell",
    quantity: 2,
    price: 100,
    config: {
      brokerRate: 0.01,
      exchangeRate: 0,
      regulatoryRate: 0,
      taxRate: 0,
      fixedCharge: 1,
      wosaiRate: 0,
    },
  });
  assert.equal(result.tradeValue, 200);
  assert.equal(result.totalCharges, 3);
  assert.equal(result.cashMovement, 197);
  assert.equal(result.currency, "USD");
});

test("invalid quantity, price and fee rates are rejected", () => {
  assert.throws(() => calculateDemoFees({
    market: "PSX", side: "buy", quantity: 0, price: 100,
  }));
  assert.throws(() => calculateDemoFees({
    market: "US", side: "sell", quantity: 1, price: -5,
  }));
  assert.throws(() => calculateDemoFees({
    market: "US", side: "buy", quantity: 1, price: 100,
    config: {
      brokerRate: -1, exchangeRate: 0, regulatoryRate: 0,
      taxRate: 0, fixedCharge: 0, wosaiRate: 0,
    },
  }));
});
