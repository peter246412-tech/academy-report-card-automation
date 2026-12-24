"use client";

import { useId, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";

/** 자주 쓰지 않는 버튼을 접어 둔다. */
export function MoreActions({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <>
      <div id={id} className={open ? "contents" : "hidden"}>
        {children}
      </div>
      <Button
        variant="outline"
        size="lg"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
      >
        {open ? "접기" : "더 보기"}
      </Button>
    </>
  );
}
