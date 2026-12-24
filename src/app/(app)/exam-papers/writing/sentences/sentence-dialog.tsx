"use client";

import { useState } from "react";
import { DeleteDialog } from "@/components/app/delete-dialog";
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
import { NativeSelect } from "@/components/ui/native-select";
import { leaksAnswer, UNIT_SIZE, type Sentence } from "@/lib/writing/sentences";
import { deleteSentence, saveSentence } from "../actions";

/** 문장을 더하거나 고친다. */
export function SentenceDialog({
  sentence,
  unit: initialUnit,
  units,
}: {
  sentence?: Sentence;
  unit: string;
  units: string[];
}) {
  const [open, setOpen] = useState(false);
  const { pending, error, save } = useSave();
  const [unit, setUnit] = useState(initialUnit || units[0]);
  const [korean, setKorean] = useState(sentence?.korean ?? "");
  const [english, setEnglish] = useState(sentence?.english ?? "");

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {sentence ? (
          <Button variant="outline" aria-label={`${sentence.sort_no}번 문장 고치기`}>
            고치기
          </Button>
        ) : (
          <Button size="lg">문장 추가</Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{sentence ? "문장 고치기" : "문장 추가"}</DialogTitle>
          <DialogDescription>
            정답은 여기 적은 철자와 문장부호 그대로 채점지에 인쇄됩니다.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            save(
              () =>
                saveSentence({
                  id: sentence?.id ?? null,
                  unit,
                  korean,
                  english,
                  // 새 문장은 규칙대로, 있던 문장은 지금 상태를 그대로 둔다.
                  excluded: sentence?.excluded ?? leaksAnswer(korean, english),
                  updatedAt: sentence?.updated_at ?? null,
                }),
              () => {
                setOpen(false);
                if (!sentence) {
                  setKorean("");
                  setEnglish("");
                }
              },
            );
          }}
          className="flex flex-col gap-4"
        >
          {!sentence && (
            <Field label="단원">
              {(id) => (
                <NativeSelect
                  id={id}
                  value={unit}
                  onChange={(event) => setUnit(event.target.value)}
                  className="w-32"
                >
                  {units.map((item) => (
                    <option key={item}>{item}</option>
                  ))}
                </NativeSelect>
              )}
            </Field>
          )}
          <Field
            label="한국어 문제"
            hint={
              !sentence && leaksAnswer(korean, english)
                ? "정답에 쓸 영어 표현이 문제에 있어 출제에서 뺀 상태로 저장됩니다."
                : undefined
            }
          >
            {(id) => (
              <Input
                id={id}
                value={korean}
                onChange={(event) => setKorean(event.target.value)}
                maxLength={300}
                autoComplete="off"
                required
              />
            )}
          </Field>
          <Field label="영어 정답">
            {(id) => (
              <Input
                id={id}
                value={english}
                onChange={(event) => setEnglish(event.target.value)}
                maxLength={300}
                autoComplete="off"
                spellCheck
                required
              />
            )}
          </Field>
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

/** 출제에서 빼거나 다시 넣는다. */
export function ExcludeButton({ sentence }: { sentence: Sentence }) {
  const { pending, error, save } = useSave();
  const label = sentence.excluded ? "출제에 넣기" : "출제에서 빼기";
  return (
    <div>
      <Button
        variant="outline"
        disabled={pending}
        aria-label={`${sentence.sort_no}번 문장 ${label}`}
        onClick={() =>
          save(() =>
            saveSentence({
              id: sentence.id,
              unit: sentence.unit,
              korean: sentence.korean,
              english: sentence.english,
              excluded: !sentence.excluded,
              updatedAt: sentence.updated_at,
            }),
          )
        }
      >
        {pending ? "저장 중" : label}
      </Button>
      <SaveMessage error={error} />
    </div>
  );
}

/** short는 지우고 나면 이 단원만으로 출제할 수 없게 된다는 뜻. */
export function DeleteSentence({ sentence, short }: { sentence: Sentence; short: boolean }) {
  return (
    <DeleteDialog
      ariaLabel={`${sentence.sort_no}번 문장 삭제`}
      title={`${sentence.unit} 단원 ${sentence.sort_no}번 문장을 삭제할까요?`}
      onDelete={() => deleteSentence(sentence.id, sentence.updated_at)}
    >
      문장 은행에서 “{sentence.korean}” 문장을 지웁니다. 이미 만든 시험지는 그대로 남습니다.{" "}
      {short &&
        `낼 수 있는 문장이 ${UNIT_SIZE}개보다 적어져, 범위가 ${sentence.unit} 하나뿐인 학생은 출제할 수 없게 됩니다. `}
      되돌릴 수 없으니, 잠시 안 내려면 [출제에서 빼기]를 눌러 주세요.
    </DeleteDialog>
  );
}
