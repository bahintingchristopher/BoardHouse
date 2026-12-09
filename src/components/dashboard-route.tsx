import { connection } from "next/server";
import { Suspense } from "react";
import type { DashboardPage } from "@/components/dashboard";

const requiredEnvironment = [
  ["DATABASE_URL", "Neon database connection string"],
  ["BETTER_AUTH_SECRET", "Secret used to secure admin sessions"],
  ["BETTER_AUTH_URL", "Public base URL of this app"],
  ["ADMIN_EMAIL", "Email address allowed to administer this property"],
] as const;

function SetupScreen() {
  const missing = requiredEnvironment.filter(([key]) => !process.env[key]);

  return (
    <main className="setup-page">
      <div className="setup-card">
        <div className="brand-mark">S</div>
        <p className="eyebrow">STAYLEDGER · FIRST-TIME SETUP</p>
        <h1>Your rental dashboard is ready to connect.</h1>
        <p className="muted">
          Add the database and authentication settings to{" "}
          <code>.env.local</code> to enable secure sign-in and save your
          property data.
        </p>
        <div className="setup-list">
          {requiredEnvironment.map(([key, description]) => (
            <div className="setup-row" key={key}>
              <span
                className={
                  missing.some(([missingKey]) => missingKey === key)
                    ? "setup-dot pending"
                    : "setup-dot"
                }
              />
              <div>
                <div className="setup-label">
                  <code>{key}</code>
                  <span
                    className={
                      missing.some(([missingKey]) => missingKey === key)
                        ? "setup-status pending"
                        : "setup-status"
                    }
                  >
                    {missing.some(([missingKey]) => missingKey === key)
                      ? "Missing"
                      : "Ready"}
                  </span>
                </div>
                <p>{description}</p>
              </div>
            </div>
          ))}
        </div>
        <p className="setup-note">
          The dashboard appears after all required values are configured and
          the database tables are created. Start with <code>.env.example</code>,
          then run <code>npm run db:push</code>. The one-time{" "}
          <code>ADMIN_SETUP_TOKEN</code> is only needed to create the first
          admin account. Never commit <code>.env.local</code>.
        </p>
      </div>
    </main>
  );
}

async function DashboardContent({ page }: { page: DashboardPage }) {
  await connection();
  if (!requiredEnvironment.every(([key]) => process.env[key])) {
    return <SetupScreen />;
  }

  const [{ getDashboardData }, { Dashboard }] = await Promise.all([
    import("@/lib/dashboard-data"),
    import("@/components/dashboard"),
  ]);
  const data = await getDashboardData();
  return <Dashboard data={data} page={page} />;
}

export function DashboardRoute({ page }: { page: DashboardPage }) {
  return (
    <Suspense
      fallback={
        <main className="setup-page">
          <div className="setup-card">Loading StayLedger…</div>
        </main>
      }
    >
      <DashboardContent page={page} />
    </Suspense>
  );
}
