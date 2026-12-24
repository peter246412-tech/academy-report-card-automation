"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import type { ActionResult } from "@/lib/action-result";
import { SaveMessage, useSave } from "./form";

/** 삭제 버튼과 확인창. 무엇이 함께 지워지는지 children에 문장으로 적는다. */
export function DeleteDialog({
  label = "삭제",
  ariaLabel,
  size = "default",
  title,
  children,
  blocked = false,
  onDelete,
  next,
}: {
  label?: string;
  ariaLabel?: string;
  size?: "default" | "lg";
  title: string;
  children: ReactNode;
  /** 지금은 지울 수 없다. children에 이유와 대신 할 일을 적는다. */
  blocked?: boolean;
  onDelete: () => Promise<ActionResult>;
  /** 지운 뒤 옮겨 갈 주소. 없으면 이 화면에 남는다. */
  next?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const { pending, error, save } = useSave();

  async function remove() {
    const result = await onDelete();
    if (result.ok && next) router.replace(next);
    return result;
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size={size} aria-label={ariaLabel}>
          {label}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{children}</DialogDescription>
        </DialogHeader>
        <SaveMessage error={error} />
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={() => setOpen(false)}>
            {blocked ? "닫기" : "취소"}
          </Button>
          {!blocked && (
            <Button disabled={pending} onClick={() => save(remove, () => setOpen(false))}>
              {pending ? "삭제 중" : "삭제하기"}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
