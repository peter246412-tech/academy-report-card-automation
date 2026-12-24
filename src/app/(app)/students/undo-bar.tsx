"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

const VISIBLE_MS = 10_000;

/** 방금 한 일을 몇 초 동안 되돌릴 수 있게 한다. 마우스나 초점이 있으면 사라지지 않는다. */
export function UndoBar({
  message,
  pending,
  onUndo,
  onClose,
}: {
  message: string;
  pending: boolean;
  onUndo: () => void;
  onClose: () => void;
}) {
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (held || pending) return;
    const timer = setTimeout(onClose, VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [held, pending, onClose]);

  return (
    <div
      role="status"
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
      className="fixed inset-x-4 bottom-5 z-40 mx-auto flex w-fit max-w-[calc(100%-2rem)] flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-primary bg-primary py-2.5 pr-3 pl-5 text-primary-foreground"
    >
      <p>{message}</p>
      <Button
        variant="outline"
        disabled={pending}
        onClick={onUndo}
        className="border-gold text-foreground"
      >
        {pending ? "되돌리는 중" : "되돌리기"}
      </Button>
    </div>
  );
}
