"use client";

import { useState } from "react";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { Field, SaveMessage, useSave } from "@/components/app/form";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { redrawStudent, removeStudent } from "../actions";

/** 한 학생의 범위를 바꾸거나, 다시 출제하거나, 시험지에서 뺀다. */
export function StudentDialog({
  id,
  name,
  range: saved,
  updatedAt,
}: {
  id: string;
  name: string;
  range: string;
  updatedAt: string;
}) {
  const [open, setOpen] = useState(false);
  const [range, setRange] = useState(saved);
  const { pending, error, save } = useSave();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" aria-label={`${name} 고치기`}>
          고치기
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{name} 고치기</DialogTitle>
          <DialogDescription>
            다시 출제하면 이 학생의 25문항이 모두 새로 바뀝니다. 다른 학생은 그대로입니다.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            save(
              () => redrawStudent(id, updatedAt, range),
              () => setOpen(false),
            );
          }}
          className="flex flex-col gap-4"
        >
          <Field label="범위">
            {(field) => (
              <Input
                id={field}
                value={range}
                onChange={(event) => setRange(event.target.value)}
                autoComplete="off"
              />
            )}
          </Field>
          <SaveMessage error={error} />
          <div className="flex flex-wrap justify-between gap-2">
            <ConfirmDialog
              trigger={
                <Button type="button" variant="outline">
                  시험지에서 빼기
                </Button>
              }
              title={`${name} 학생을 시험지에서 뺄까요?`}
              confirmLabel="빼기"
              onConfirm={() => removeStudent(id)}
            >
              이 학생의 문제와 채점지가 지워집니다. 학생 명단에서는 지워지지 않습니다.
            </ConfirmDialog>
            <Button type="submit" disabled={pending}>
              {pending ? "출제하는 중" : "이 범위로 다시 출제하기"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
