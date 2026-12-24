import type { BookField, BookNames } from "@/lib/textbooks/areas";

/** 교재 칸의 list 속성에 넣는다. 목록에 없는 이름도 직접 적을 수 있다. */
export const bookListId = (field: BookField) => `books-${field}`;

/** 교재관리에 등록한 이름을 교재 칸에서 고를 수 있게 한다. 화면마다 한 번만 넣는다. */
export function BookLists({ names }: { names: BookNames }) {
  return (Object.keys(names) as BookField[]).map((field) => (
    <datalist key={field} id={bookListId(field)}>
      {names[field].map((name) => (
        <option key={name} value={name} />
      ))}
    </datalist>
  ));
}
