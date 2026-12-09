import {
  date,
  decimal,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

export * from "./auth-schema";

export const chargeType = pgEnum("charge_type", ["rent", "water", "electric"]);
export const chargeStatus = pgEnum("charge_status", [
  "posted",
  "needs_review",
]);

export const rooms = pgTable(
  "rooms",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: varchar("name", { length: 80 }).notNull(),
    monthlyRent: decimal("monthly_rent", { precision: 12, scale: 2 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [uniqueIndex("rooms_name_unique").on(table.name)],
);

export const tenants = pgTable(
  "tenants",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: varchar("name", { length: 160 }).notNull(),
    phone: varchar("phone", { length: 40 }).notNull(),
    email: varchar("email", { length: 254 }),
    roomId: uuid("room_id").references(() => rooms.id, {
      onDelete: "set null",
    }),
    moveInDate: date("move_in_date").notNull(),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [uniqueIndex("tenants_active_room_unique").on(table.roomId)],
);

export const charges = pgTable(
  "charges",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    roomId: uuid("room_id").references(() => rooms.id, {
      onDelete: "set null",
    }),
    type: chargeType("type").notNull(),
    period: varchar("period", { length: 7 }).notNull(),
    description: text("description").notNull(),
    amount: decimal("amount", { precision: 12, scale: 2 }),
    dueDate: date("due_date").notNull(),
    status: chargeStatus("status").notNull().default("posted"),
    previousReading: decimal("previous_reading", {
      precision: 12,
      scale: 3,
    }),
    currentReading: decimal("current_reading", {
      precision: 12,
      scale: 3,
    }),
    rate: decimal("rate", { precision: 12, scale: 4 }),
    usage: decimal("usage", { precision: 12, scale: 3 }),
    reviewNote: text("review_note"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("charges_tenant_type_period_unique").on(
      table.tenantId,
      table.type,
      table.period,
    ),
  ],
);

export const payments = pgTable("payments", {
  id: uuid("id").defaultRandom().primaryKey(),
  chargeId: uuid("charge_id")
    .notNull()
    .references(() => charges.id, { onDelete: "cascade" }),
  amount: decimal("amount", { precision: 12, scale: 2 }).notNull(),
  paidAt: date("paid_at").notNull(),
  note: varchar("note", { length: 160 }),
});
