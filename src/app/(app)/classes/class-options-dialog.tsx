"use client";

import { useState, type SubmitEvent } from "react";
import { Field, formValues, SaveMessage, useSave } from "@/components/app/form";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { saveClassOptions } from "./teacher-actions";

export function ClassOptionsDialog({ days, timeSlots }: { days: string[]; timeSlots: string[] }) {
  const [open, setOpen] = useState(false);
  const { pending, error, save } = useSave();

  function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = formValues(event.currentTarget);
    save(
      () =>
        saveClassOptions({
          days: value("days"),
          timeSlots: value("timeSlots"),
          expectedDays: days,
          expectedTimeSlots: timeSlots,
        }),
      () => setOpen(false),
    );
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="lg">
          요일·시간 선택지
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>요일·시간 선택지</DialogTitle>
          <DialogDescription>
            한 줄에 하나씩, 보여줄 순서대로 적어 주세요. 이미 만든 반의 요일과 시간은 바뀌지
            않습니다.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-4">
            {(
              [
                ["days", "요일", days],
                ["timeSlots", "시간", timeSlots],
              ] as const
            ).map(([name, label, choices]) => (
              <Field key={name} label={label}>
                {(id) => (
                  <textarea
                    id={id}
                    name={name}
                    defaultValue={choices.join("\n")}
                    rows={Math.max(6, choices.length + 1)}
                    spellCheck={false}
                    className="w-full rounded-lg border border-input bg-card px-3.5 py-2 text-base tabular-nums outline-none focus-visible:border-gold focus-visible:ring-3 focus-visible:ring-gold/30 md:text-sm"
                  />
                )}
              </Field>
            ))}
          </div>
          <SaveMessage error={error} />
          <div className="flex justify-end">
            <Button type="submit" disabled={pending}>
              {pending ? "저장 중" : "저장하기"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
