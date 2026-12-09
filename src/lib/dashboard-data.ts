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

  const tenantByRoom = new Map<string, (typeof tenantRows)[number]>();
  for (const tenant of tenantRows) {
    if (tenant.roomId) {
      tenantByRoom.set(tenant.roomId, tenant);
    }
  }
  const paidByCharge = new Map<string, number>();
  const currentMonth = new Date().toISOString().slice(0, 7);
  let paidThisMonthCents = 0;

  for (const payment of paymentRows) {
    const amountCents = Math.round(Number(payment.amount) * 100);
    paidByCharge.set(
      payment.chargeId,
      (paidByCharge.get(payment.chargeId) ?? 0) + amountCents,
    );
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
      tenantName: tenantRows.find((tenant) => tenant.id === charge.tenantId)?.name ?? "Tenant",
      roomName: charge.roomId
        ? roomRows.find((room) => room.id === charge.roomId)?.name ?? "Former room"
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
    tenants: tenantRows.map((tenant) => ({
      id: tenant.id,
      name: tenant.name,
      phone: tenant.phone,
      email: tenant.email,
      roomId: tenant.roomId,
      roomName: tenant.roomId
        ? roomRows.find((room) => room.id === tenant.roomId)?.name ?? null
        : null,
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
      tenantCount: tenantRows.filter((tenant) => tenant.roomId).length,
      openBalance: openBalanceCents / 100,
      dueThisMonth: dueThisMonthCents / 100,
      paidThisMonth: paidThisMonthCents / 100,
      reviewCount: chargeRows.filter((charge) => charge.status === "needs_review")
        .length,
    },
  };
}
