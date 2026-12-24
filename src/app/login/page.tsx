import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Brand } from "@/components/app/brand";
import { Button } from "@/components/ui/button";
import { signInWithGoogle } from "@/lib/auth/actions";
import { getViewer } from "@/lib/auth/viewer";
import { isPreview } from "@/lib/supabase/env";

export const metadata: Metadata = { title: "로그인" };

const ERROR_MESSAGES: Record<string, string> = {
  "google-only": "구글 계정으로만 로그인할 수 있습니다. 아래 버튼을 눌러 주세요.",
  failed: "로그인하지 못했습니다. 잠시 후 다시 시도해 주세요.",
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { error } = await searchParams;
  if (!isPreview && (await getViewer()).kind !== "anonymous") redirect("/");

  const message = typeof error === "string" ? ERROR_MESSAGES[error] : undefined;

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center px-6 py-12">
      <Brand />
      <h1 className="mt-8 font-heading text-2xl font-semibold">영어과 업무 시스템</h1>
      <p className="mt-2">
        구글 계정으로 로그인해 주세요. 처음 로그인하면 원장님이 승인한 뒤에 쓸 수 있습니다.
      </p>
      {message && (
        <p
          role="alert"
          className="mt-6 rounded-md bg-notice px-3 py-2 text-sm text-notice-foreground"
        >
          {message}
        </p>
      )}
      <form action={signInWithGoogle} className="mt-6">
        <Button type="submit" className="h-11 w-full">
          구글 계정으로 로그인하기
        </Button>
      </form>
      {isPreview && (
        <p className="mt-4 text-sm">
          연습용 화면입니다. 버튼을 누르면 가상 자료로 둘러볼 수 있습니다.
        </p>
      )}
    </main>
  );
}
