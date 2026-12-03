import {
  pgEnum,
  pgTable,
  uuid,
  text,
  numeric,
  timestamp,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";

export const demoMarketEnum = pgEnum("demo_market", ["PSX", "US"]);
export const demoSideEnum = pgEnum("demo_order_side", ["buy", "sell"]);
export const demoOrderTypeEnum = pgEnum("demo_order_type", ["market", "limit"]);

export const demoSessionsTable = pgTable("demo_sessions", {
  id: uuid("id").defaultRandom().primaryKey(),
  tokenHash: text("token_hash").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).defaultNow().notNull(),
});

export const demoAccountsTable = pgTable("demo_accounts", {
  id: uuid("id").defaultRandom().primaryKey(),
  sessionId: uuid("session_id").notNull().references(() => demoSessionsTable.id, { onDelete: "cascade" }),
  market: demoMarketEnum("market").notNull(),
  currency: text("currency").notNull(),
  balance: numeric("balance", { precision: 20, scale: 4 }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  uniqueIndex("demo_accounts_session_market_unique").on(table.sessionId, table.market),
]);

export const demoOrdersTable = pgTable("demo_orders", {
  id: uuid("id").defaultRandom().primaryKey(),
  accountId: uuid("account_id").notNull().references(() => demoAccountsTable.id, { onDelete: "cascade" }),
  symbol: text("symbol").notNull(),
  side: demoSideEnum("side").notNull(),
  orderType: demoOrderTypeEnum("order_type").notNull(),
  quantity: numeric("quantity", { precision: 20, scale: 8 }).notNull(),
  executionPrice: numeric("execution_price", { precision: 20, scale: 8 }).notNull(),
  status: text("status").notNull().default("filled"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  index("demo_orders_account_created_idx").on(table.accountId, table.createdAt),
]);

export const demoPositionsTable = pgTable("demo_positions", {
  id: uuid("id").defaultRandom().primaryKey(),
  accountId: uuid("account_id").notNull().references(() => demoAccountsTable.id, { onDelete: "cascade" }),
  symbol: text("symbol").notNull(),
  quantity: numeric("quantity", { precision: 20, scale: 8 }).notNull(),
  averagePrice: numeric("average_price", { precision: 20, scale: 8 }).notNull(),
  currency: text("currency").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  uniqueIndex("demo_positions_account_symbol_unique").on(table.accountId, table.symbol),
]);
