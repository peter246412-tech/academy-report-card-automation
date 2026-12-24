import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Brand } from "@/components/app/brand";
import { Button, buttonVariants } from "@/components/ui/button";
import { requestApproval, signOut } from "@/lib/auth/actions";
import { getViewer } from "@/lib/auth/viewer";

export const metadata: Metadata = { title: "승인 대기" };

export default async function NotApprovedPage() {
  const viewer = await getViewer();
  if (viewer.kind === "anonymous") redirect("/login");
  if (viewer.kind === "staff") redirect("/");

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-6 py-12">
      <Brand />
      <h1 className="mt-8 font-heading text-2xl font-semibold">
        {viewer.waiting ? "승인을 기다리고 있습니다" : "아직 쓸 수 없는 계정입니다"}
      </h1>
      <p className="mt-3">
        {viewer.email && (
          <>
            <strong className="font-semibold break-all">{viewer.email}</strong> 계정으로
            로그인했습니다.{" "}
          </>
        )}
        {viewer.waiting
          ? "원장님이 승인하면 바로 쓸 수 있습니다. 승인을 받았다면 아래 버튼을 눌러 주세요."
          : "아래 버튼을 눌러 원장님께 승인을 요청해 주세요."}
      </p>
      {viewer.waiting ? (
        <Link
          href="/"
          prefetch={false}
          className={buttonVariants({ size: "lg", className: "mt-6 w-full" })}
        >
          승인됐는지 확인하기
        </Link>
      ) : (
        <form action={requestApproval} className="mt-6">
          <Button type="submit" size="lg" className="w-full">
            승인 요청 보내기
          </Button>
        </form>
      )}
      <form action={signOut} className="mt-3">
        <Button type="submit" variant="outline" size="lg" className="w-full">
          다른 계정으로 로그인하기
        </Button>
      </form>
    </main>
  );
}
