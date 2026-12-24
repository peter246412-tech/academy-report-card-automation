"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { NativeSelect } from "@/components/ui/native-select";
import { resolveTerm, termLabel, withTerm, type Term } from "@/lib/terms";

export function TermSelect({ terms }: { terms: Term[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const selected = resolveTerm(terms, searchParams.get("term"));

  if (!selected) {
    return <p className="text-sm">아직 분기가 없습니다. 원장님이 홈에서 새 분기를 열어 주세요.</p>;
  }

  function changeTerm(termId: string) {
    // 시험이나 반은 분기마다 다르므로 안쪽 화면에서는 그 기능의 첫 화면으로 간다.
    router.push(withTerm(`/${pathname.split("/")[1]}`, termId));
  }

  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="font-medium">분기</span>
      <NativeSelect
        value={selected.id}
        onChange={(event) => changeTerm(event.target.value)}
        className="w-48"
      >
        {terms.map((term) => (
          <option key={term.id} value={term.id}>
            {termLabel(term)}
            {term.status === "locked" ? " (잠김)" : ""}
          </option>
        ))}
      </NativeSelect>
    </label>
  );
}
