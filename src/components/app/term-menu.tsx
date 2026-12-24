"use client";

import { useRouter } from "next/navigation";
import { DropdownMenu } from "radix-ui";
import { useState, type SubmitEvent } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { deleteTerm, lockTerm, openTerm, unlockTerm } from "@/lib/term-actions";
import { nextTerm, QUARTERS, quarterDates, termLabel, type Term } from "@/lib/terms";
import { Field, formValues, SaveMessage, useSave } from "./form";

const LOCK_WARNING =
  "잠그면 이 분기 성적·계획표를 고칠 수 없습니다. 평균도 지금 값으로 고정됩니다. 원장님이 잠금을 풀면 다시 고칠 수 있습니다.";
const ITEM =
  "flex h-11 cursor-pointer items-center rounded-md px-3 text-sm outline-none data-highlighted:bg-muted md:h-10";

type Task = "open" | "lock" | "unlock" | "delete";

/** 분기 열기와 잠금. 원장에게만 보이며, 권한은 DB에서도 확인한다. */
export function TermMenu({
  terms,
  term,
  today,
}: {
  terms: Term[];
  term: Term | null;
  today: string;
}) {
  const [task, setTask] = useState<Task | null>(null);
  const close = () => setTask(null);

  return (
    <>
      <DropdownMenu.Root>
        <DropdownMenu.Trigger asChild>
          <Button variant="outline">분기 관리</Button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content
            align="start"
            sideOffset={4}
            className="z-50 min-w-44 rounded-lg border bg-popover p-1 text-popover-foreground"
          >
            <DropdownMenu.Item className={ITEM} onSelect={() => setTask("open")}>
              새 분기 열기
            </DropdownMenu.Item>
            {term?.status === "open" && (
              <DropdownMenu.Item className={ITEM} onSelect={() => setTask("lock")}>
                {termLabel(term)} 잠그기
              </DropdownMenu.Item>
            )}
            {term?.status === "open" && (
              <DropdownMenu.Item className={ITEM} onSelect={() => setTask("delete")}>
                {termLabel(term)} 삭제
              </DropdownMenu.Item>
            )}
            {term?.status === "locked" && (
              <DropdownMenu.Item className={ITEM} onSelect={() => setTask("unlock")}>
                {termLabel(term)} 잠금 풀기
              </DropdownMenu.Item>
            )}
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>

      <Dialog open={task !== null} onOpenChange={(open) => !open && close()}>
        <DialogContent>
          {task === "open" && <OpenTerm terms={terms} today={today} onDone={close} />}
          {task === "lock" && term && <LockTerm term={term} onDone={close} />}
          {task === "delete" && term && <DeleteTerm term={term} onDone={close} />}
          {task === "unlock" && term && <UnlockTerm term={term} onDone={close} />}
        </DialogContent>
      </Dialog>
    </>
  );
}

function OpenTerm({ terms, today, onDone }: { terms: Term[]; today: string; onDone: () => void }) {
  const [value, setValue] = useState(() => {
    const { year, quarter, startDate, endDate } = nextTerm(terms, today);
    return { year: String(year), quarter: String(quarter), startDate, endDate };
  });
  const { pending, error, save } = useSave();
  const router = useRouter();
  const open = terms.filter((term) => term.status === "open");

  // 연도나 분기를 바꾸면 기간도 그 분기에 맞춘다.
  function changeQuarter(year: string, quarter: string) {
    const dates = /^\d{4}$/.test(year) ? quarterDates(Number(year), Number(quarter)) : {};
    setValue({ ...value, year, quarter, ...dates });
  }

  function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    save(
      () => openTerm(value),
      () => {
        onDone();
        // 분기를 지정하지 않으면 방금 연 분기가 기본으로 선택된다.
        router.replace("/");
      },
    );
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>새 분기 열기</DialogTitle>
        <DialogDescription>
          {open.length > 0
            ? `열려 있는 ${open.map(termLabel).join(", ")}는 잠깁니다. ${LOCK_WARNING}`
            : "연 분기에 성적과 계획표를 기록합니다."}
        </DialogDescription>
      </DialogHeader>
      <div className="grid grid-cols-2 gap-4">
        <Field label="연도">
          {(id) => (
            <Input
              id={id}
              type="number"
              min={2020}
              max={2100}
              value={value.year}
              onChange={(event) => changeQuarter(event.target.value, value.quarter)}
              required
            />
          )}
        </Field>
        <Field label="분기">
          {(id) => (
            <NativeSelect
              id={id}
              value={value.quarter}
              onChange={(event) => changeQuarter(value.year, event.target.value)}
              className="w-full"
            >
              {QUARTERS.map((quarter) => (
                <option key={quarter} value={quarter}>
                  {quarter}분기
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>
        <Field label="시작일">
          {(id) => (
            <Input
              id={id}
              type="date"
              value={value.startDate}
              onChange={(event) => setValue({ ...value, startDate: event.target.value })}
              required
            />
          )}
        </Field>
        <Field label="종료일">
          {(id) => (
            <Input
              id={id}
              type="date"
              value={value.endDate}
              onChange={(event) => setValue({ ...value, endDate: event.target.value })}
              required
            />
          )}
        </Field>
      </div>
      <SaveMessage error={error} />
      <Buttons pending={pending} label="새 분기 열기" onCancel={onDone} />
    </form>
  );
}

function LockTerm({ term, onDone }: { term: Term; onDone: () => void }) {
  const { pending, error, save } = useSave();
  function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    save(() => lockTerm(term.id), onDone);
  }
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>{termLabel(term)}를 잠글까요?</DialogTitle>
        <DialogDescription>{LOCK_WARNING}</DialogDescription>
      </DialogHeader>
      <SaveMessage error={error} />
      <Buttons pending={pending} label="분기 잠그기" onCancel={onDone} />
    </form>
  );
}

/** 잘못 연 분기를 지운다. */
function DeleteTerm({ term, onDone }: { term: Term; onDone: () => void }) {
  const { pending, error, save } = useSave();
  const router = useRouter();
  function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    save(
      () => deleteTerm(term.id),
      () => {
        onDone();
        router.replace("/");
      },
    );
  }
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>{termLabel(term)}를 삭제할까요?</DialogTitle>
        <DialogDescription>
          잘못 연 분기를 지울 때 씁니다. 성적표나 시험지가 있는 분기는 삭제할 수 없으니 먼저 그
          기록을 삭제해 주세요. 학생과 반은 그대로 남습니다.
        </DialogDescription>
      </DialogHeader>
      <SaveMessage error={error} />
      <Buttons pending={pending} label="분기 삭제하기" onCancel={onDone} />
    </form>
  );
}

function UnlockTerm({ term, onDone }: { term: Term; onDone: () => void }) {
  const { pending, error, save } = useSave();
  function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = formValues(event.currentTarget);
    save(() => unlockTerm(term.id, value("reason")), onDone);
  }
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>{termLabel(term)} 잠금을 풀까요?</DialogTitle>
        <DialogDescription>
          성적과 계획표를 다시 고칠 수 있습니다. 푼 사람과 이유를 기록합니다.
        </DialogDescription>
      </DialogHeader>
      <Field label="이유">
        {(id) => <Input id={id} name="reason" maxLength={100} autoComplete="off" required />}
      </Field>
      <SaveMessage error={error} />
      <Buttons pending={pending} label="잠금 풀기" onCancel={onDone} />
    </form>
  );
}

function Buttons({
  pending,
  label,
  onCancel,
}: {
  pending: boolean;
  label: string;
  onCancel: () => void;
}) {
  return (
    <div className="flex justify-end gap-2">
      <Button type="button" variant="outline" onClick={onCancel}>
        취소
      </Button>
      <Button type="submit" disabled={pending}>
        {pending ? "저장 중" : label}
      </Button>
    </div>
  );
}
