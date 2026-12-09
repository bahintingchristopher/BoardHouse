"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";

export function AccountMenu() {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function signOut() {
    setPending(true);
    try {
      await authClient.signOut();
      router.replace("/sign-in");
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <button className="button secondary" disabled={pending} onClick={signOut}>
      {pending ? "Signing out…" : "Sign out"}
    </button>
  );
}
