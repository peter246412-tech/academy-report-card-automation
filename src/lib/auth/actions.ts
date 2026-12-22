"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { isPreview } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

export async function signInWithGoogle() {
  if (isPreview) redirect("/");

  const origin = (await headers()).get("origin");
  if (!origin) redirect("/login?error=failed");

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${origin}/auth/callback`,
      queryParams: { prompt: "select_account" },
    },
  });
  if (error || !data.url) redirect("/login?error=failed");
  redirect(data.url);
}

export async function signOut() {
  if (!isPreview) {
    const supabase = await createClient();
    await supabase.auth.signOut({ scope: "local" });
  }
  redirect("/login");
}
