"use client";

import { useActionState } from "react";
import { createAdminAccount, type AdminSetupState } from "@/app/auth-actions";

const initialState: AdminSetupState = {};

export function AdminSetupForm() {
  const [state, action, pending] = useActionState(
    createAdminAccount,
    initialState,
  );

  return (
    <form action={action} className="auth-form">
      <div className="field">
        <label htmlFor="admin-name">Name</label>
        <input id="admin-name" name="name" autoComplete="name" required />
      </div>
      <div className="field">
        <label htmlFor="admin-email">Admin email</label>
        <input
          id="admin-email"
          name="email"
          type="email"
          autoComplete="email"
          required
        />
      </div>
      <div className="field">
        <label htmlFor="admin-password">Password</label>
        <input
          id="admin-password"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={12}
          maxLength={128}
          required
        />
        <span className="auth-hint">Use at least 12 characters.</span>
      </div>
      <div className="field">
        <label htmlFor="admin-setup-token">One-time setup token</label>
        <input
          id="admin-setup-token"
          name="setupToken"
          type="password"
          autoComplete="off"
          required
        />
      </div>
      {state.error && <p className="auth-error" role="alert">{state.error}</p>}
      <button className="button auth-submit" disabled={pending}>
        {pending ? "Creating account…" : "Create admin account"}
      </button>
    </form>
  );
}
