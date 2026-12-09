import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { AdminSetupForm } from "@/components/admin-setup-form";
import { getDatabase } from "@/lib/db";
import { user } from "@/lib/schema";

const requiredEnvironment = [
  "DATABASE_URL",
  "BETTER_AUTH_SECRET",
  "BETTER_AUTH_URL",
  "ADMIN_EMAIL",
];

async function SetupAccountContent() {
  await connection();

  if (requiredEnvironment.some((key) => !process.env[key])) {
    return (
      <main className="setup-page">
        <section className="setup-card">
          <p className="eyebrow">FIRST-TIME SETUP</p>
          <h1>Finish authentication setup first.</h1>
          <p className="muted">
            Configure the required values in <code>.env.local</code> using{" "}
            <code>.env.example</code>, then restart the app.
          </p>
        </section>
      </main>
    );
  }

  const [existingUser] = await getDatabase()
    .select({ id: user.id })
    .from(user)
    .limit(1);
  if (existingUser) {
    redirect("/sign-in");
  }

  if (!process.env.ADMIN_SETUP_TOKEN) {
    return (
      <main className="setup-page">
        <section className="setup-card">
          <p className="eyebrow">FIRST-TIME SETUP</p>
          <h1>Admin registration is not open.</h1>
          <p className="muted">
            Set a temporary <code>ADMIN_SETUP_TOKEN</code> in your local
            environment or Vercel, then reload this page. Remove it after
            creating the account.
          </p>
          <Link className="auth-back-link" href="/sign-in">Back to sign in</Link>
        </section>
      </main>
    );
  }

  return (
    <main className="sign-in-page">
      <div>
        <div className="brand-mark">S</div>
        <p className="eyebrow">STAYLEDGER</p>
      </div>
      <section className="auth-card">
        <p className="eyebrow">ONE-TIME ADMIN SETUP</p>
        <h1>Create your admin account</h1>
        <p className="muted">
          Registration closes automatically after the first account is created.
        </p>
        <AdminSetupForm />
        <p className="auth-footnote">
          Already set up? <Link href="/sign-in">Sign in</Link>
        </p>
      </section>
    </main>
  );
}

export default function SetupAccountPage() {
  return (
    <Suspense
      fallback={
        <main className="setup-page">
          <div className="setup-card">Loading account setup…</div>
        </main>
      }
    >
      <SetupAccountContent />
    </Suspense>
  );
}
