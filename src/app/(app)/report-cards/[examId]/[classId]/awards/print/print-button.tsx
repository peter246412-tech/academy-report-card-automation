"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

/** 글꼴과 이미지를 다 불러온 뒤에만 인쇄할 수 있다. */
export function PrintButton({ count }: { count: number }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let cancelled = false;
    const images = [...document.querySelectorAll<HTMLImageElement>("[data-paper] img")];
    void Promise.all([
      document.fonts.ready,
      ...images.map((image) => image.decode().catch(() => {})),
    ]).then(() => {
      if (!cancelled) setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return (
    <Button size="lg" disabled={!ready} onClick={() => window.print()}>
      {ready ? `${count}장 인쇄하기` : "준비 중"}
    </Button>
  );
}
