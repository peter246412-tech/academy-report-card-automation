import { TermLink } from "@/components/app/term-link";

export default function NotFound() {
  return (
    <>
      <h1 className="font-heading text-2xl font-semibold">찾을 수 없는 화면입니다</h1>
      <p className="mt-2 text-sm">
        <TermLink href="/">홈으로 이동</TermLink>
      </p>
    </>
  );
}
