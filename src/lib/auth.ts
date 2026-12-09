import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { nextCookies } from "better-auth/next-js";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDatabase } from "@/lib/db";
import { account, session, user, verification } from "@/lib/schema";

const authSchema = { user, session, account, verification };

function createAuth() {
  return betterAuth({
    appName: "StayLedger",
    baseURL: process.env.BETTER_AUTH_URL,
    secret: process.env.BETTER_AUTH_SECRET,
    database: drizzleAdapter(getDatabase(), {
      provider: "pg",
      schema: authSchema,
    }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 12,
      maxPasswordLength: 128,
    },
    databaseHooks: {
      user: {
        create: {
          before: async (newUser) => {
            const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
            if (!adminEmail || newUser.email.toLowerCase() !== adminEmail) {
              throw new APIError("FORBIDDEN", {
                message: "Only the configured admin account can be created.",
              });
            }

            const [existingUser] = await getDatabase()
              .select({ id: user.id })
              .from(user)
              .limit(1);
            if (existingUser) {
              throw new APIError("FORBIDDEN", {
                message: "Admin registration is closed.",
              });
            }

            return { data: newUser };
          },
        },
      },
    },
    plugins: [nextCookies()],
  });
}

let authInstance: ReturnType<typeof createAuth> | undefined;

export function getAuth() {
  if (!authInstance) {
    authInstance = createAuth();
  }
  return authInstance;
}

export async function requireAdmin() {
  const currentSession = await getAuth().api.getSession({
    headers: await headers(),
  });
  if (!currentSession) {
    redirect("/sign-in");
  }
  return currentSession.user;
}
