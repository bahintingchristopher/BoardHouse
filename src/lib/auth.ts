import "server-only";
import { auth } from "@clerk/nextjs/server";

export async function requireAdmin() {
  const adminUserId = process.env.ADMIN_USER_ID;
  if (!adminUserId) {
    throw new Error("ADMIN_USER_ID is not configured.");
  }

  const { userId } = await auth();
  if (!userId || userId !== adminUserId) {
    throw new Error("You are not authorized to perform this action.");
  }
}
