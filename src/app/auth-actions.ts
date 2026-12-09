"use server";

import { timingSafeEqual } from "node:crypto";
import { APIError } from "better-auth/api";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDatabase } from "@/lib/db";
import { user } from "@/lib/schema";

export type AdminSetupState = { error?: string };

const setupSchema = z.object({
  name: z.string().trim().min(2).max(160),
  email: z.email(),
  password: z.string().min(12).max(128),
  setupToken: z.string().min(1),
});

function matchesToken(provided: string, expected: string) {
  const providedBuffer = Buffer.from(provided);
  const expectedBuffer = Buffer.from(expected);
  return (
    providedBuffer.length === expectedBuffer.length &&
    timingSafeEqual(providedBuffer, expectedBuffer)
  );
}

export async function createAdminAccount(
  _previousState: AdminSetupState,
  formData: FormData,
): Promise<AdminSetupState> {
  const values = setupSchema.safeParse(
    Object.fromEntries(formData.entries()),
  );
  if (!values.success) {
    return { error: "Enter a name, valid email, 12-character password, and setup token." };
  }

  const expectedToken = process.env.ADMIN_SETUP_TOKEN;
  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  if (!expectedToken || !adminEmail) {
    return { error: "Admin setup is not configured on the server." };
  }
  if (!matchesToken(values.data.setupToken, expectedToken)) {
    return { error: "The setup token is incorrect." };
  }
  if (values.data.email.trim().toLowerCase() !== adminEmail) {
    return { error: "Use the admin email configured for this property." };
  }

  const db = getDatabase();
  const [existingUser] = await db
    .select({ id: user.id })
    .from(user)
    .limit(1);
  if (existingUser) {
    return { error: "The admin account already exists. Please sign in." };
  }

  try {
    const { getAuth } = await import("@/lib/auth");
    await getAuth().api.signUpEmail({
      body: {
        name: values.data.name,
        email: adminEmail,
        password: values.data.password,
      },
      headers: await headers(),
    });
  } catch (error) {
    if (error instanceof APIError) {
      return { error: error.message };
    }
    throw error;
  }

  redirect("/");
}
