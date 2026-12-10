import "server-only";
import { desc } from "drizzle-orm";
import { requireAdmin } from "@/lib/auth";
import { getDatabase } from "@/lib/db";
import { charges, payments, rooms, tenants } from "@/lib/schema";

export async function getDashboardData() {
  await requireAdmin();
  const db = getDatabase();
  const [roomRows, tenantRows, chargeRows, paymentRows] = await Promise.all([
    db.select().from(rooms).orderBy(rooms.name),
    db.select().from(tenants).orderBy(tenants.name),
    db
      .select()
      .from(charges)
      .orderBy(desc(charges.period), desc(charges.createdAt)),
    db.select().from(payments).orderBy(desc(payments.paidAt)),
  ]);
  const activeTenantRows = tenantRows.filter((tenant) => !tenant.archivedAt);
  const archivedTenantRows = tenantRows.filter((tenant) => tenant.archivedAt);

  const tenantByRoom = new Map<string, (typeof tenantRows)[number]>();
  for (const tenant of activeTenantRows) {
    if (tenant.roomId) {
      tenantByRoom.set(tenant.roomId, tenant);
    }
  }
  const tenantById = new Map(tenantRows.map((tenant) => [tenant.id, tenant]));
  const roomById = new Map(roomRows.map((room) => [room.id, room]));
  const paidByCharge = new Map<string, number>();
  const paymentsByCharge = new Map<
    string,
    Array<{
      id: string;
      amount: number;
      paidAt: string;
      note: string | null;
    }>
  >();
  const currentMonth = new Date().toISOString().slice(0, 7);
  let paidThisMonthCents = 0;

  for (const payment of paymentRows) {
    const amountCents = Math.round(Number(payment.amount) * 100);
    paidByCharge.set(
      payment.chargeId,
      (paidByCharge.get(payment.chargeId) ?? 0) + amountCents,
    );
    const chargePayments = paymentsByCharge.get(payment.chargeId) ?? [];
    chargePayments.push({
      id: payment.id,
      amount: Number(payment.amount),
      paidAt: payment.paidAt,
      note: payment.note,
    });
    paymentsByCharge.set(payment.chargeId, chargePayments);
    if (payment.paidAt.startsWith(currentMonth)) {
      paidThisMonthCents += amountCents;
    }
  }

  const chargeSummaries = chargeRows.map((charge) => {
    const amountCents =
      charge.amount === null ? 0 : Math.round(Number(charge.amount) * 100);
    const paidCents = paidByCharge.get(charge.id) ?? 0;
    const balanceCents = Math.max(0, amountCents - paidCents);
    const amount = amountCents / 100;
    const paid = paidCents / 100;
    const balance = balanceCents / 100;
    const status =
      charge.status === "needs_review"
        ? "needs_review"
        : balance <= 0
          ? "paid"
          : paid > 0
            ? "partial"
            : charge.dueDate < new Date().toISOString().slice(0, 10)
              ? "overdue"
              : "due";

    return {
      id: charge.id,
      tenantId: charge.tenantId,
      tenantName: tenantById.get(charge.tenantId)?.name ?? "Tenant",
      createdAt: charge.createdAt.toISOString().slice(0, 10),
      roomName: charge.roomId
        ? roomById.get(charge.roomId)?.name ?? "Former room"
        : "Former room",
      type: charge.type,
      period: charge.period,
      description: charge.description,
      amount,
      paid,
      balance,
      dueDate: charge.dueDate,
      status,
      previousReading:
        charge.previousReading === null ? null : Number(charge.previousReading),
      currentReading:
        charge.currentReading === null ? null : Number(charge.currentReading),
      rate: charge.rate === null ? null : Number(charge.rate),
      usage: charge.usage === null ? null : Number(charge.usage),
      payments: paymentsByCharge.get(charge.id) ?? [],
    };
  });

  const latestReadings = new Map<string, number>();
  for (const charge of chargeRows) {
    if (
      charge.status === "posted" &&
      charge.roomId &&
      (charge.type === "water" || charge.type === "electric")
    ) {
      const key = `${charge.roomId}:${charge.type}`;
      if (!latestReadings.has(key) && charge.currentReading !== null) {
        latestReadings.set(key, Number(charge.currentReading));
      }
    }
  }

  const openCharges = chargeSummaries.filter(
    (charge) => charge.status !== "needs_review" && charge.balance > 0,
  );
  const openBalanceCents = openCharges.reduce(
    (total, charge) => total + Math.round(charge.balance * 100),
    0,
  );
  const dueThisMonthCents = openCharges
    .filter((charge) => charge.dueDate.startsWith(currentMonth))
    .reduce((total, charge) => total + Math.round(charge.balance * 100), 0);

  return {
    rooms: roomRows.map((room) => ({
      id: room.id,
      name: room.name,
      monthlyRent: Number(room.monthlyRent),
      tenant: tenantByRoom.get(room.id) ?? null,
    })),
    tenants: activeTenantRows.map((tenant) => ({
      id: tenant.id,
      name: tenant.name,
      phone: tenant.phone,
      email: tenant.email,
      roomId: tenant.roomId,
      roomName: tenant.roomId
        ? roomById.get(tenant.roomId)?.name ?? null
        : null,
      moveInDate: tenant.moveInDate,
    })),
    archivedTenants: archivedTenantRows.map((tenant) => ({
      id: tenant.id,
      name: tenant.name,
      phone: tenant.phone,
      email: tenant.email,
      roomId: tenant.roomId,
      roomName: null,
      moveInDate: tenant.moveInDate,
    })),
    charges: chargeSummaries,
    latestReadings: Array.from(latestReadings, ([key, reading]) => ({
      key,
      reading,
    })),
    stats: {
      roomCount: roomRows.length,
      occupiedCount: tenantByRoom.size,
      tenantCount: activeTenantRows.filter((tenant) => tenant.roomId).length,
      openBalance: openBalanceCents / 100,
      dueThisMonth: dueThisMonthCents / 100,
      paidThisMonth: paidThisMonthCents / 100,
      reviewCount: chargeRows.filter((charge) => charge.status === "needs_review")
        .length,
    },
  };
}
