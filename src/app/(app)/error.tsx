"use client";

import { Button } from "@/components/ui/button";

export default function AppError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div role="alert" className="max-w-prose">
      <h1 className="font-heading text-2xl font-semibold">화면을 불러오지 못했습니다</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        인터넷 연결을 확인한 뒤 다시 시도해 주세요.
      </p>
      <Button onClick={reset} variant="outline" className="mt-4">
        다시 시도
      </Button>
    </div>
  );
}
