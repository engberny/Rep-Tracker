import type { Metadata } from "next";

import { SetupNotice } from "@/components/setup-notice";
import { isSupabaseConfigured } from "@/lib/supabase/env";

import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <div className="max-w-md space-y-4">
      <h1 className="text-2xl font-semibold">Sign in</h1>
      <p className="text-black/70 dark:text-white/70">
        An account is optional. It lets you follow officials and save your districts. We
        email you a sign-in link, so there is no password to remember.
      </p>
      {isSupabaseConfigured ? <LoginForm /> : <SetupNotice />}
    </div>
  );
}
