import type { Metadata } from "next";
import Image from "next/image";
import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { signInWithGoogle } from "@/lib/auth/actions";
import { getViewer } from "@/lib/auth/viewer";
import { isPreview } from "@/lib/supabase/env";

export const metadata: Metadata = { title: "로그인" };

const ERROR_MESSAGES: Record<string, string> = {
  "not-approved": "승인되지 않은 계정입니다. 원장님께 이메일 등록을 요청해 주세요.",
  failed: "로그인하지 못했습니다. 잠시 후 다시 시도해 주세요.",
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { error } = await searchParams;
  if (!isPreview && (await getViewer()).kind !== "anonymous") redirect("/");

  const message = typeof error === "string" ? ERROR_MESSAGES[error] : undefined;

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center px-6 py-12">
      {/* 로고 파일 왼쪽에 있는 여백만큼 당겨 글자와 맞춘다. */}
      <Image
        src="/logo.jpg"
        alt="월드프렙학원"
        width={192}
        height={68}
        preload
        className="-ml-4.5"
      />
      <h1 className="mt-4 text-xl font-semibold">영어과 업무 시스템</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        등록된 학원 직원 계정으로 로그인해 주세요.
      </p>
      {message && (
        <p
          role="alert"
          className="mt-6 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive"
        >
          {message}
        </p>
      )}
      <form action={signInWithGoogle} className="mt-6">
        <Button type="submit" className="h-11 w-full">
          Google 계정으로 로그인
        </Button>
      </form>
      {isPreview && (
        <p className="mt-4 text-sm text-muted-foreground">
          Supabase 연결 전 미리보기입니다. 버튼을 누르면 가상 데이터로 화면을 볼 수 있습니다.
        </p>
      )}
    </main>
  );
}
