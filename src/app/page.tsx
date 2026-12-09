import { getDashboardData } from "@/lib/dashboard-data";
import { Dashboard } from "@/components/dashboard";
import { connection } from "next/server";
import { Suspense } from "react";

const requiredEnvironment = [
  ["DATABASE_URL", "Neon database connection string"],
  ["NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "Clerk publishable key"],
  ["CLERK_SECRET_KEY", "Clerk secret key"],
  ["ADMIN_USER_ID", "Clerk user ID allowed to administer this property"],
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
          Add the service keys to a local <code>.env.local</code> file to turn
          on secure sign-in and save your property data.
        </p>
        <div className="setup-list">
          {requiredEnvironment.map(([key, description]) => (
            <div className="setup-row" key={key}>
              <span className={missing.some(([missingKey]) => missingKey === key) ? "setup-dot pending" : "setup-dot"} />
              <div>
                <code>{key}</code>
                <p>{description}</p>
              </div>
            </div>
          ))}
        </div>
        <p className="setup-note">
          Start with <code>.env.example</code>, then create the database tables
          with <code>npm run db:push</code>. Never commit <code>.env.local</code>.
        </p>
      </div>
    </main>
  );
}

async function HomeContent() {
  await connection();
  const configured = requiredEnvironment.every(([key]) => process.env[key]);
  if (!configured) {
    return <SetupScreen />;
  }

  const data = await getDashboardData();
  return <Dashboard data={data} />;
}

export default function Home() {
  return (
    <Suspense
      fallback={
        <main className="setup-page">
          <div className="setup-card">Loading StayLedger…</div>
        </main>
      }
    >
      <HomeContent />
    </Suspense>
  );
}
