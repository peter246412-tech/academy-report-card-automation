"use client";

import { useState, type ReactElement, type ReactNode } from "react";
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

/** 되돌리기 어려운 동작 전에 무엇이 어떻게 되는지 문장으로 보여주고 한 번 더 묻는다. */
export function ConfirmDialog({
  trigger,
  title,
  children,
  confirmLabel,
  onConfirm,
}: {
  /** 확인창을 여는 버튼. */
  trigger: ReactElement;
  title: string;
  /** 실행하면 생기는 결과. */
  children: ReactNode;
  confirmLabel: string;
  onConfirm: () => Promise<ActionResult>;
}) {
  const [open, setOpen] = useState(false);
  const { pending, error, save } = useSave();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{children}</DialogDescription>
        </DialogHeader>
        <SaveMessage error={error} />
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={() => setOpen(false)}>
            취소
          </Button>
          <Button disabled={pending} onClick={() => save(onConfirm, () => setOpen(false))}>
            {pending ? "저장 중" : confirmLabel}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
