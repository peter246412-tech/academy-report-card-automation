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

/** 거절되었거나 삭제된 계정이 원장에게 다시 승인을 요청한다. */
export async function requestApproval() {
  if (!isPreview) {
    const supabase = await createClient();
    const { error } = await supabase.rpc("request_approval");
    if (error) throw new Error(error.message);
  }
  redirect("/not-approved");
}
