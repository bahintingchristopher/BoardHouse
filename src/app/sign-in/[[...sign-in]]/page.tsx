import { SignIn } from "@clerk/nextjs";

export default function SignInPage() {
  if (
    !process.env.CLERK_SECRET_KEY ||
    !process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY
  ) {
    return (
      <main className="setup-page">
        <div className="setup-card">
          <div className="brand-mark">S</div>
          <p className="eyebrow">ADMIN ACCESS</p>
          <h1>Connect Clerk to enable sign-in.</h1>
          <p className="muted">
            Add the Clerk keys from <code>.env.example</code> to{" "}
            <code>.env.local</code>, then restart the development server.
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
      <SignIn />
    </main>
  );
}
