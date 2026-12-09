"use server";

import { and, desc, eq, sum } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { calculateMeterCharge } from "@/lib/billing";
import { getDatabase } from "@/lib/db";
import { charges, payments, rooms, tenants } from "@/lib/schema";

const amountSchema = z
  .string()
  .trim()
  .regex(/^\d+(?:\.\d{1,2})?$/, "Enter an amount with up to 2 decimal places.")
  .transform(Number)
  .pipe(z.number().finite().min(0).max(1_000_000_000));
const rateSchema = z
  .string()
  .trim()
  .regex(/^\d+(?:\.\d{1,4})?$/, "Enter a rate with up to 4 decimal places.")
  .transform(Number)
  .pipe(z.number().finite().min(0).max(1_000_000_000));
const readingSchema = z
  .string()
  .trim()
  .regex(/^\d+(?:\.\d{1,3})?$/, "Enter a reading with up to 3 decimal places.")
  .transform(Number)
  .pipe(z.number().finite().min(0).max(1_000_000_000));
const periodSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);

function formValues(formData: FormData) {
  return Object.fromEntries(formData.entries());
}

function getDueDate(period: string) {
  const [year, month] = period.split("-").map(Number);
  return new Date(Date.UTC(year, month, 10)).toISOString().slice(0, 10);
}

function revalidateDashboard() {
  revalidatePath("/");
}

export async function createRoom(formData: FormData) {
  await requireAdmin();
  const values = z
    .object({
      name: z.string().trim().min(1).max(80),
      monthlyRent: amountSchema,
    })
    .safeParse(formValues(formData));

  if (!values.success) {
    throw new Error("Enter a room name and a valid monthly rent.");
  }

  const db = getDatabase();
  await db.insert(rooms).values({
    name: values.data.name,
    monthlyRent: values.data.monthlyRent.toFixed(2),
  });
  revalidateDashboard();
}

export async function createTenant(formData: FormData) {
  await requireAdmin();
  const values = z
    .object({
      name: z.string().trim().min(2).max(160),
      phone: z.string().trim().min(3).max(40),
      email: z.union([z.literal(""), z.email()]).optional(),
      roomId: z.union([z.literal(""), z.uuid()]).optional(),
      moveInDate: z.iso.date(),
    })
    .safeParse(formValues(formData));

  if (!values.success) {
    throw new Error("Check the tenant details and try again.");
  }

  const db = getDatabase();
  const roomId = values.data.roomId || null;
  if (roomId) {
    const [existingTenant] = await db
      .select({ id: tenants.id })
      .from(tenants)
      .where(eq(tenants.roomId, roomId))
      .limit(1);
    if (existingTenant) {
      throw new Error("That room is already occupied.");
    }
  }

  await db.insert(tenants).values({
    name: values.data.name,
    phone: values.data.phone,
    email: values.data.email || null,
    roomId,
    moveInDate: values.data.moveInDate,
  });
  revalidateDashboard();
}

export async function moveOutTenant(formData: FormData) {
  await requireAdmin();
  const values = z
    .object({ tenantId: z.uuid() })
    .safeParse(formValues(formData));
  if (!values.success) {
    throw new Error("The tenant could not be identified.");
  }

  const db = getDatabase();
  await db
    .update(tenants)
    .set({ roomId: null })
    .where(eq(tenants.id, values.data.tenantId));
  revalidateDashboard();
}

export async function createRentCharge(formData: FormData) {
  await requireAdmin();
  const values = z
    .object({
      tenantId: z.uuid(),
      period: periodSchema,
      dueDate: z.iso.date(),
    })
    .safeParse(formValues(formData));
  if (!values.success) {
    throw new Error("Select a tenant, billing month, and valid due date.");
  }

  const db = getDatabase();
  const [tenant] = await db
    .select({
      tenantId: tenants.id,
      roomId: tenants.roomId,
      monthlyRent: rooms.monthlyRent,
    })
    .from(tenants)
    .innerJoin(rooms, eq(tenants.roomId, rooms.id))
    .where(eq(tenants.id, values.data.tenantId))
    .limit(1);

  if (!tenant?.roomId) {
    throw new Error("The selected tenant does not have an active room.");
  }

  await db.insert(charges).values({
    tenantId: tenant.tenantId,
    roomId: tenant.roomId,
    type: "rent",
    period: values.data.period,
    description: `Rent - ${values.data.period}`,
    amount: tenant.monthlyRent,
    dueDate: values.data.dueDate,
    status: "posted",
  });
  revalidateDashboard();
}

export async function createUtilityCharge(formData: FormData) {
  await requireAdmin();
  const values = z
    .object({
      roomId: z.uuid(),
      utility: z.enum(["water", "electric"]),
      period: periodSchema,
      previousReading: readingSchema,
      currentReading: readingSchema,
      rate: rateSchema,
    })
    .safeParse(formValues(formData));

  if (!values.success) {
    throw new Error("Enter valid meter readings, rate, room, and billing month.");
  }

  const db = getDatabase();
  const [tenant] = await db
    .select({ id: tenants.id })
    .from(tenants)
    .where(eq(tenants.roomId, values.data.roomId))
    .limit(1);

  if (!tenant) {
    throw new Error("Choose an occupied room before recording a meter reading.");
  }

  const [unresolvedReading] = await db
    .select({ id: charges.id })
    .from(charges)
    .where(
      and(
        eq(charges.roomId, values.data.roomId),
        eq(charges.type, values.data.utility),
        eq(charges.status, "needs_review"),
      ),
    )
    .limit(1);
  if (unresolvedReading) {
    throw new Error(
      "Resolve the earlier meter reading before adding another month for this room and utility.",
    );
  }

  const calculation = calculateMeterCharge(
    values.data.previousReading,
    values.data.currentReading,
    values.data.rate,
  );
  const isReview = calculation.status === "needs_review";

  await db.insert(charges).values({
    tenantId: tenant.id,
    roomId: values.data.roomId,
    type: values.data.utility,
    period: values.data.period,
    description: `${values.data.utility === "water" ? "Water" : "Electricity"} - ${values.data.period}`,
    amount:
      calculation.status === "posted"
        ? calculation.amount.toFixed(2)
        : null,
    dueDate: getDueDate(values.data.period),
    status: calculation.status,
    previousReading: values.data.previousReading.toFixed(3),
    currentReading: values.data.currentReading.toFixed(3),
    rate: values.data.rate.toFixed(4),
    usage:
      calculation.status === "posted" ? calculation.usage.toFixed(3) : null,
    reviewNote: isReview
      ? "Current reading is below the previous reading. Confirm the meter reset or correct the readings before billing."
      : null,
  });

  revalidateDashboard();
}

export async function resolveMeterReview(formData: FormData) {
  await requireAdmin();
  const values = z
    .object({
      chargeId: z.uuid(),
      previousReading: readingSchema,
      currentReading: readingSchema,
      rate: rateSchema,
    })
    .safeParse(formValues(formData));
  if (!values.success) {
    throw new Error("Enter valid corrected readings and rate.");
  }

  const db = getDatabase();
  const [charge] = await db
    .select()
    .from(charges)
    .where(
      and(
        eq(charges.id, values.data.chargeId),
        eq(charges.status, "needs_review"),
      ),
    )
    .limit(1);
  if (!charge) {
    throw new Error("This meter reading is no longer awaiting review.");
  }

  const calculation = calculateMeterCharge(
    values.data.previousReading,
    values.data.currentReading,
    values.data.rate,
  );
  if (calculation.status === "needs_review") {
    throw new Error("The corrected current reading must not be below the previous reading.");
  }

  await db
    .update(charges)
    .set({
      previousReading: values.data.previousReading.toFixed(3),
      currentReading: values.data.currentReading.toFixed(3),
      rate: values.data.rate.toFixed(4),
      usage: calculation.usage.toFixed(3),
      amount: calculation.amount.toFixed(2),
      status: "posted",
      reviewNote: null,
    })
    .where(eq(charges.id, charge.id));
  revalidateDashboard();
}

export async function recordPayment(formData: FormData) {
  await requireAdmin();
  const values = z
    .object({
      chargeId: z.uuid(),
      amount: amountSchema.refine((amount) => amount > 0),
      paidAt: z.iso.date(),
      note: z.string().trim().max(160).optional(),
    })
    .safeParse(formValues(formData));
  if (!values.success) {
    throw new Error("Enter a valid payment amount and payment date.");
  }

  const db = getDatabase();
  const [charge] = await db
    .select()
    .from(charges)
    .where(
      and(eq(charges.id, values.data.chargeId), eq(charges.status, "posted")),
    )
    .limit(1);
  if (!charge?.amount) {
    throw new Error("This charge is not ready to accept a payment.");
  }

  const [paid] = await db
    .select({ total: sum(payments.amount) })
    .from(payments)
    .where(eq(payments.chargeId, charge.id));
  const balanceCents =
    Math.round(Number(charge.amount) * 100) -
    Math.round(Number(paid?.total ?? "0") * 100);
  if (Math.round(values.data.amount * 100) > balanceCents) {
    throw new Error("Payment cannot exceed the remaining balance.");
  }

  await db.insert(payments).values({
    chargeId: charge.id,
    amount: values.data.amount.toFixed(2),
    paidAt: values.data.paidAt,
    note: values.data.note || null,
  });
  revalidateDashboard();
}

export async function getLatestMeterReading(
  roomId: string,
  utility: "water" | "electric",
) {
  await requireAdmin();
  const db = getDatabase();
  const [latest] = await db
    .select({ reading: charges.currentReading })
    .from(charges)
    .where(
      and(
        eq(charges.roomId, roomId),
        eq(charges.type, utility),
        eq(charges.status, "posted"),
      ),
    )
    .orderBy(desc(charges.period))
    .limit(1);
  return latest?.reading ?? "0";
}
