import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { signOut } from "@/lib/auth/actions";
import { getViewer } from "@/lib/auth/viewer";

export const metadata: Metadata = { title: "승인 필요" };

export default async function NotApprovedPage() {
  const viewer = await getViewer();
  if (viewer.kind === "anonymous") redirect("/login");
  if (viewer.kind === "staff") redirect("/");

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center px-6 py-12">
      <h1 className="font-heading text-2xl font-semibold">승인되지 않은 계정입니다</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {viewer.email && (
          <>
            <span className="break-all text-foreground">{viewer.email}</span> 계정은 아직 직원으로
            등록되지 않았습니다.{" "}
          </>
        )}
        원장님께 이메일 등록을 요청하거나 다른 계정으로 로그인해 주세요.
      </p>
      <form action={signOut} className="mt-6">
        <Button type="submit" variant="outline" className="h-11 w-full">
          다른 계정으로 로그인
        </Button>
      </form>
    </main>
  );
}
