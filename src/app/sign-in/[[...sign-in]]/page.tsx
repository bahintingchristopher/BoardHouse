import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { SignInForm } from "@/components/sign-in-form";

async function SignInContent() {
  await connection();

  if (
    !process.env.DATABASE_URL ||
    !process.env.BETTER_AUTH_SECRET ||
    !process.env.BETTER_AUTH_URL ||
    !process.env.ADMIN_EMAIL
  ) {
    return (
      <main className="setup-page">
        <div className="setup-card">
          <div className="brand-mark">S</div>
          <p className="eyebrow">ADMIN ACCESS</p>
          <h1>Finish authentication setup.</h1>
          <p className="muted">
            Add <code>DATABASE_URL</code>, <code>BETTER_AUTH_SECRET</code>,{" "}
            <code>BETTER_AUTH_URL</code>, and <code>ADMIN_EMAIL</code> from{" "}
            <code>.env.example</code> to <code>.env.local</code>, then restart
            the development server.
          </p>
        </div>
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
        <p className="eyebrow">ADMIN ACCESS</p>
        <h1>Sign in to StayLedger</h1>
        <p className="muted">Manage your rooms, tenants, and billing ledger.</p>
        <SignInForm />
        <p className="auth-footnote">
          First time here? <Link href="/setup-account">Create the admin account</Link>
        </p>
      </section>
    </main>
  );
}

export default function SignInPage() {
  return (
    <Suspense
      fallback={
        <main className="setup-page">
          <div className="setup-card">Loading sign-in…</div>
        </main>
      }
    >
      <SignInContent />
    </Suspense>
  );
}
