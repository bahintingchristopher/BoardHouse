"use server";

import { and, eq, isNotNull, isNull, ne, sum } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { calculateMeterCharge } from "@/lib/billing";
import { getDatabase } from "@/lib/db";
import type { ActionResult, ActionState } from "@/lib/action-state";
import { charges, payments, rooms, tenants } from "@/lib/schema";

class FormActionError extends Error {}

async function runFormAction(
  action: () => Promise<void>,
  successMessage: string,
): Promise<ActionResult> {
  try {
    await action();
    return { status: "success", message: successMessage };
  } catch (error) {
    if (error instanceof FormActionError) {
      return { status: "error", message: error.message };
    }

    console.error("Dashboard form submission failed", error);
    return {
      status: "error",
      message: "We couldn't save your changes. Please try again.",
    };
  }
}

const amountSchema = z
  .string()
  .trim()
  .regex(/^\d+(?:\.\d{1,2})?$/, "Enter an amount with up to 2 decimal places.")
  .transform(Number)
  .pipe(z.number().finite().min(0).max(9_999_999_999.99));
const rateSchema = z
  .string()
  .trim()
  .regex(/^\d+(?:\.\d{1,4})?$/, "Enter a rate with up to 4 decimal places.")
  .transform(Number)
  .pipe(z.number().finite().min(0).max(99_999_999.9999));
const readingSchema = z
  .string()
  .trim()
  .regex(/^\d+(?:\.\d{1,3})?$/, "Enter a reading with up to 3 decimal places.")
  .transform(Number)
  .pipe(z.number().finite().min(0).max(9_999_999_999.999));
const periodSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);

function formValues(formData: FormData) {
  return Object.fromEntries(formData.entries());
}

function getDueDate(period: string) {
  const [year, month] = period.split("-").map(Number);
  return new Date(Date.UTC(year, month, 10)).toISOString().slice(0, 10);
}

function validateChargeAmount(amount: number) {
  if (amount > 9_999_999_999.99) {
    throw new FormActionError(
      "The calculated utility charge exceeds the supported billing amount.",
    );
  }
}

function revalidateDashboard() {
  for (const path of ["/", "/rooms", "/tenants", "/utilities", "/ledger"]) {
    revalidatePath(path);
  }
}

async function createRoomAction(formData: FormData) {
  const values = z
    .object({
      name: z.string().trim().min(1).max(80),
      monthlyRent: amountSchema,
    })
    .safeParse(formValues(formData));

  if (!values.success) {
    throw new FormActionError("Enter a room name and a valid monthly rent.");
  }

  const db = getDatabase();
  const [duplicate] = await db
    .select({ id: rooms.id })
    .from(rooms)
    .where(eq(rooms.name, values.data.name))
    .limit(1);
  if (duplicate) {
    throw new FormActionError("A room with that name already exists.");
  }

  await db.insert(rooms).values({
    name: values.data.name,
    monthlyRent: values.data.monthlyRent.toFixed(2),
  });
  revalidateDashboard();
}

async function updateRoomAction(formData: FormData) {
  const values = z
    .object({
      roomId: z.uuid(),
      name: z.string().trim().min(1).max(80),
      monthlyRent: amountSchema,
    })
    .safeParse(formValues(formData));
  if (!values.success) {
    throw new FormActionError("Enter a room name and a valid monthly rent.");
  }

  const db = getDatabase();
  const [duplicate] = await db
    .select({ id: rooms.id })
    .from(rooms)
    .where(and(eq(rooms.name, values.data.name), ne(rooms.id, values.data.roomId)))
    .limit(1);
  if (duplicate) {
    throw new FormActionError("A room with that name already exists.");
  }

  const [room] = await db
    .update(rooms)
    .set({
      name: values.data.name,
      monthlyRent: values.data.monthlyRent.toFixed(2),
    })
    .where(eq(rooms.id, values.data.roomId))
    .returning({ id: rooms.id });
  if (!room) {
    throw new FormActionError("The room could not be found.");
  }
  revalidateDashboard();
}

async function createTenantAction(formData: FormData) {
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
    throw new FormActionError("Check the tenant details and try again.");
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
      throw new FormActionError("That room is already occupied.");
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

async function updateTenantAction(formData: FormData) {
  const values = z
    .object({
      tenantId: z.uuid(),
      name: z.string().trim().min(2).max(160),
      phone: z.string().trim().min(3).max(40),
      email: z.union([z.literal(""), z.email()]).optional(),
      moveInDate: z.iso.date(),
      roomId: z.union([z.literal(""), z.uuid()]).optional(),
    })
    .safeParse(formValues(formData));
  if (!values.success) {
    throw new FormActionError(
      "Check the tenant details and select an available room.",
    );
  }

  const db = getDatabase();
  const roomId =
    values.data.roomId === undefined
      ? undefined
      : values.data.roomId || null;
  if (roomId) {
    const [room] = await db
      .select({ id: rooms.id })
      .from(rooms)
      .where(eq(rooms.id, roomId))
      .limit(1);
    if (!room) {
      throw new FormActionError("The selected room could not be found.");
    }

    const [existingTenant] = await db
      .select({ id: tenants.id })
      .from(tenants)
      .where(
        and(eq(tenants.roomId, roomId), isNull(tenants.archivedAt)),
      )
      .limit(1);
    if (existingTenant && existingTenant.id !== values.data.tenantId) {
      throw new FormActionError("That room is already occupied.");
    }
  }

  const [tenant] = await db
    .update(tenants)
    .set({
      name: values.data.name,
      phone: values.data.phone,
      email: values.data.email || null,
      moveInDate: values.data.moveInDate,
      ...(roomId === undefined ? {} : { roomId }),
    })
    .where(
      and(eq(tenants.id, values.data.tenantId), isNull(tenants.archivedAt)),
    )
    .returning({ id: tenants.id });
  if (!tenant) {
    throw new FormActionError("The active tenant could not be found.");
  }
  revalidateDashboard();
}

async function archiveTenantAction(formData: FormData) {
  const values = z
    .object({ tenantId: z.uuid() })
    .safeParse(formValues(formData));
  if (!values.success) {
    throw new FormActionError("The tenant could not be identified.");
  }

  const db = getDatabase();
  const [tenant] = await db
    .update(tenants)
    .set({ archivedAt: new Date(), roomId: null })
    .where(
      and(eq(tenants.id, values.data.tenantId), isNull(tenants.archivedAt)),
    )
    .returning({ id: tenants.id });
  if (!tenant) {
    throw new FormActionError("The active tenant could not be found.");
  }
  revalidateDashboard();
}

async function restoreTenantAction(formData: FormData) {
  const values = z
    .object({ tenantId: z.uuid() })
    .safeParse(formValues(formData));
  if (!values.success) {
    throw new FormActionError("The tenant could not be identified.");
  }

  const db = getDatabase();
  const [tenant] = await db
    .update(tenants)
    .set({ archivedAt: null })
    .where(
      and(eq(tenants.id, values.data.tenantId), isNotNull(tenants.archivedAt)),
    )
    .returning({ id: tenants.id });
  if (!tenant) {
    throw new FormActionError("The archived tenant could not be found.");
  }
  revalidateDashboard();
}

async function deleteArchivedTenantAction(formData: FormData) {
  const values = z
    .object({ tenantId: z.uuid() })
    .safeParse(formValues(formData));
  if (!values.success) {
    throw new FormActionError("The tenant could not be identified.");
  }

  const db = getDatabase();
  const [tenant] = await db
    .delete(tenants)
    .where(
      and(eq(tenants.id, values.data.tenantId), isNotNull(tenants.archivedAt)),
    )
    .returning({ id: tenants.id });
  if (!tenant) {
    throw new FormActionError("The archived tenant could not be found.");
  }
  revalidateDashboard();
}

async function moveOutTenantAction(formData: FormData) {
  const values = z
    .object({ tenantId: z.uuid() })
    .safeParse(formValues(formData));
  if (!values.success) {
    throw new FormActionError("The tenant could not be identified.");
  }

  const db = getDatabase();
  const [tenant] = await db
    .update(tenants)
    .set({ roomId: null })
    .where(
      and(eq(tenants.id, values.data.tenantId), isNull(tenants.archivedAt)),
    )
    .returning({ id: tenants.id });
  if (!tenant) {
    throw new FormActionError("The active tenant could not be found.");
  }
  revalidateDashboard();
}

async function assignTenantRoomAction(formData: FormData) {
  const values = z
    .object({
      tenantId: z.uuid(),
      roomId: z.uuid(),
    })
    .safeParse(formValues(formData));
  if (!values.success) {
    throw new FormActionError("Select a tenant and an available room.");
  }

  const db = getDatabase();
  const [tenant] = await db
    .select({ id: tenants.id })
    .from(tenants)
    .where(
      and(
        eq(tenants.id, values.data.tenantId),
        isNull(tenants.archivedAt),
      ),
    )
    .limit(1);
  if (!tenant) {
    throw new FormActionError("The tenant could not be found.");
  }

  const [room] = await db
    .select({ id: rooms.id })
    .from(rooms)
    .where(eq(rooms.id, values.data.roomId))
    .limit(1);
  if (!room) {
    throw new FormActionError("The selected room could not be found.");
  }

  const [existingTenant] = await db
    .select({ id: tenants.id })
    .from(tenants)
    .where(
      and(
        eq(tenants.roomId, values.data.roomId),
        isNull(tenants.archivedAt),
      ),
    )
    .limit(1);
  if (existingTenant && existingTenant.id !== tenant.id) {
    throw new FormActionError("That room is already occupied.");
  }

  await db
    .update(tenants)
    .set({ roomId: values.data.roomId })
    .where(eq(tenants.id, tenant.id));
  revalidateDashboard();
}

async function createRentChargeAction(formData: FormData) {
  const values = z
    .object({
      tenantId: z.uuid(),
      period: periodSchema,
      dueDate: z.iso.date(),
    })
    .safeParse(formValues(formData));
  if (!values.success) {
    throw new FormActionError("Select a tenant, billing month, and valid due date.");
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
    .where(
      and(
        eq(tenants.id, values.data.tenantId),
        isNull(tenants.archivedAt),
      ),
    )
    .limit(1);

  if (!tenant?.roomId) {
    throw new FormActionError("The selected tenant does not have an active room.");
  }

  const [existingCharge] = await db
    .select({ id: charges.id })
    .from(charges)
    .where(
      and(
        eq(charges.tenantId, tenant.tenantId),
        eq(charges.type, "rent"),
        eq(charges.period, values.data.period),
      ),
    )
    .limit(1);
  if (existingCharge) {
    throw new FormActionError("A rent charge already exists for that tenant and month.");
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

async function createUtilityChargeAction(formData: FormData) {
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
    throw new FormActionError("Enter valid meter readings, rate, room, and billing month.");
  }

  const db = getDatabase();
  const [tenant] = await db
    .select({ id: tenants.id })
    .from(tenants)
    .where(
      and(
        eq(tenants.roomId, values.data.roomId),
        isNull(tenants.archivedAt),
      ),
    )
    .limit(1);

  if (!tenant) {
    throw new FormActionError("Choose an occupied room before recording a meter reading.");
  }

  const [existingCharge] = await db
    .select({ id: charges.id })
    .from(charges)
    .where(
      and(
        eq(charges.tenantId, tenant.id),
        eq(charges.type, values.data.utility),
        eq(charges.period, values.data.period),
      ),
    )
    .limit(1);
  if (existingCharge) {
    throw new FormActionError("A reading already exists for this utility and month.");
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
    throw new FormActionError(
      "Resolve the earlier meter reading before adding another month for this room and utility.",
    );
  }

  const calculation = calculateMeterCharge(
    values.data.previousReading,
    values.data.currentReading,
    values.data.rate,
  );
  if (calculation.status === "posted") {
    validateChargeAmount(calculation.amount);
  }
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

async function resolveMeterReviewAction(formData: FormData) {
  const values = z
    .object({
      chargeId: z.uuid(),
      previousReading: readingSchema,
      currentReading: readingSchema,
      rate: rateSchema,
    })
    .safeParse(formValues(formData));
  if (!values.success) {
    throw new FormActionError("Enter valid corrected readings and rate.");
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
    throw new FormActionError("This meter reading is no longer awaiting review.");
  }

  const calculation = calculateMeterCharge(
    values.data.previousReading,
    values.data.currentReading,
    values.data.rate,
  );
  if (calculation.status === "needs_review") {
    throw new FormActionError("The corrected current reading must not be below the previous reading.");
  }
  validateChargeAmount(calculation.amount);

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

async function updateChargeAction(formData: FormData) {
  const values = z
    .object({
      chargeId: z.uuid(),
      description: z.string().trim().min(1).max(500),
      period: periodSchema,
      amount: amountSchema.optional(),
      dueDate: z.iso.date(),
      previousReading: readingSchema.optional(),
      currentReading: readingSchema.optional(),
      rate: rateSchema.optional(),
    })
    .safeParse(formValues(formData));
  if (!values.success) {
    throw new FormActionError("Check the charge details and try again.");
  }

  const db = getDatabase();
  const [charge] = await db
    .select()
    .from(charges)
    .where(eq(charges.id, values.data.chargeId))
    .limit(1);
  if (!charge) {
    throw new FormActionError("The charge could not be found.");
  }

  const [duplicate] = await db
    .select({ id: charges.id })
    .from(charges)
    .where(
      and(
        eq(charges.tenantId, charge.tenantId),
        eq(charges.type, charge.type),
        eq(charges.period, values.data.period),
        ne(charges.id, charge.id),
      ),
    )
    .limit(1);
  if (duplicate) {
    throw new FormActionError("A charge of this type already exists for that tenant and month.");
  }

  let amount: string | null;
  let status: "posted" | "needs_review" = "posted";
  let previousReading: string | null = null;
  let currentReading: string | null = null;
  let rate: string | null = null;
  let usage: string | null = null;
  let reviewNote: string | null = null;

  if (charge.type === "rent") {
    if (values.data.amount === undefined) {
      throw new FormActionError("Enter a valid rent amount.");
    }
    amount = values.data.amount.toFixed(2);
  } else {
    const previousValue = values.data.previousReading;
    const currentValue = values.data.currentReading;
    const rateValue = values.data.rate;
    if (
      previousValue === undefined ||
      currentValue === undefined ||
      rateValue === undefined
    ) {
      throw new FormActionError("Enter valid meter readings and rate.");
    }

    const calculation = calculateMeterCharge(
      previousValue,
      currentValue,
      rateValue,
    );
    if (calculation.status === "posted") {
      validateChargeAmount(calculation.amount);
      amount = calculation.amount.toFixed(2);
      usage = calculation.usage.toFixed(3);
    } else {
      amount = null;
      status = "needs_review";
      reviewNote =
        "Current reading is below the previous reading. Confirm the meter reset or correct the readings before billing.";
    }
    previousReading = previousValue.toFixed(3);
    currentReading = currentValue.toFixed(3);
    rate = rateValue.toFixed(4);
  }

  const [paid] = await db
    .select({ total: sum(payments.amount) })
    .from(payments)
    .where(eq(payments.chargeId, charge.id));
  if (
    amount !== null &&
    Math.round(Number(paid?.total ?? "0") * 100) >
      Math.round(Number(amount) * 100)
  ) {
    throw new FormActionError("The charge amount cannot be lower than its recorded payments.");
  }

  await db
    .update(charges)
    .set({
      description: values.data.description,
      period: values.data.period,
      amount,
      dueDate: values.data.dueDate,
      status,
      previousReading,
      currentReading,
      rate,
      usage,
      reviewNote,
    })
    .where(eq(charges.id, charge.id));
  revalidateDashboard();
}

async function recordPaymentAction(formData: FormData) {
  const values = z
    .object({
      chargeId: z.uuid(),
      amount: amountSchema.refine((amount) => amount > 0),
      paidAt: z.iso.date(),
      note: z.string().trim().max(160).optional(),
    })
    .safeParse(formValues(formData));
  if (!values.success) {
    throw new FormActionError("Enter a valid payment amount and payment date.");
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
    throw new FormActionError("This charge is not ready to accept a payment.");
  }

  const [paid] = await db
    .select({ total: sum(payments.amount) })
    .from(payments)
    .where(eq(payments.chargeId, charge.id));
  const balanceCents =
    Math.round(Number(charge.amount) * 100) -
    Math.round(Number(paid?.total ?? "0") * 100);
  if (Math.round(values.data.amount * 100) > balanceCents) {
    throw new FormActionError("Payment cannot exceed the remaining balance.");
  }

  await db.insert(payments).values({
    chargeId: charge.id,
    amount: values.data.amount.toFixed(2),
    paidAt: values.data.paidAt,
    note: values.data.note || null,
  });
  revalidateDashboard();
}

async function updatePaymentAction(formData: FormData) {
  const values = z
    .object({
      paymentId: z.uuid(),
      amount: amountSchema.refine((amount) => amount > 0),
      paidAt: z.iso.date(),
      note: z.string().trim().max(160).optional(),
    })
    .safeParse(formValues(formData));
  if (!values.success) {
    throw new FormActionError("Enter a valid payment amount and payment date.");
  }

  const db = getDatabase();
  const [payment] = await db
    .select({
      id: payments.id,
      chargeId: charges.id,
      chargeAmount: charges.amount,
      chargeStatus: charges.status,
    })
    .from(payments)
    .innerJoin(charges, eq(payments.chargeId, charges.id))
    .where(eq(payments.id, values.data.paymentId))
    .limit(1);
  if (!payment || !payment.chargeAmount || payment.chargeStatus !== "posted") {
    throw new FormActionError("The payment could not be found on a posted charge.");
  }

  const [otherPayments] = await db
    .select({ total: sum(payments.amount) })
    .from(payments)
    .where(
      and(
        eq(payments.chargeId, payment.chargeId),
        ne(payments.id, payment.id),
      ),
    );
  const totalCents =
    Math.round(Number(otherPayments?.total ?? "0") * 100) +
    Math.round(values.data.amount * 100);
  if (totalCents > Math.round(Number(payment.chargeAmount) * 100)) {
    throw new FormActionError("Payments cannot exceed the charge amount.");
  }

  await db
    .update(payments)
    .set({
      amount: values.data.amount.toFixed(2),
      paidAt: values.data.paidAt,
      note: values.data.note || null,
    })
    .where(eq(payments.id, payment.id));
  revalidateDashboard();
}

export async function createRoom(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionResult> {
  await requireAdmin();
  return runFormAction(() => createRoomAction(formData), "Room added.");
}

export async function updateRoom(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionResult> {
  await requireAdmin();
  return runFormAction(() => updateRoomAction(formData), "Room updated.");
}

export async function createTenant(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionResult> {
  await requireAdmin();
  return runFormAction(() => createTenantAction(formData), "Tenant added.");
}

export async function updateTenant(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionResult> {
  await requireAdmin();
  return runFormAction(
    () => updateTenantAction(formData),
    "Tenant details and room assignment updated.",
  );
}

export async function archiveTenant(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionResult> {
  await requireAdmin();
  return runFormAction(
    () => archiveTenantAction(formData),
    "Tenant archived. Their billing history is preserved.",
  );
}

export async function restoreTenant(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionResult> {
  await requireAdmin();
  return runFormAction(() => restoreTenantAction(formData), "Tenant restored.");
}

export async function deleteArchivedTenant(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionResult> {
  await requireAdmin();
  return runFormAction(
    () => deleteArchivedTenantAction(formData),
    "Tenant and billing history permanently deleted.",
  );
}

export async function moveOutTenant(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionResult> {
  await requireAdmin();
  return runFormAction(
    () => moveOutTenantAction(formData),
    "Tenant moved out and room released.",
  );
}

export async function assignTenantRoom(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionResult> {
  await requireAdmin();
  return runFormAction(
    () => assignTenantRoomAction(formData),
    "Room assignment updated.",
  );
}

export async function createRentCharge(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionResult> {
  await requireAdmin();
  return runFormAction(
    () => createRentChargeAction(formData),
    "Rent charge created.",
  );
}

export async function createUtilityCharge(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionResult> {
  await requireAdmin();
  return runFormAction(
    () => createUtilityChargeAction(formData),
    "Meter reading saved.",
  );
}

export async function resolveMeterReview(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionResult> {
  await requireAdmin();
  return runFormAction(
    () => resolveMeterReviewAction(formData),
    "Corrected meter reading confirmed and charge posted.",
  );
}

export async function updateCharge(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionResult> {
  await requireAdmin();
  return runFormAction(() => updateChargeAction(formData), "Charge updated.");
}

export async function recordPayment(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionResult> {
  await requireAdmin();
  return runFormAction(() => recordPaymentAction(formData), "Payment recorded.");
}

export async function updatePayment(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionResult> {
  await requireAdmin();
  return runFormAction(() => updatePaymentAction(formData), "Payment updated.");
}
