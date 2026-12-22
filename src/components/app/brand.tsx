/** 골드 테두리 WP와 학원 이름. 글자색은 놓이는 배경을 따른다. */
export function Brand() {
  return (
    <span className="flex items-center gap-3">
      <span
        aria-hidden
        className="flex size-10 shrink-0 items-center justify-center rounded-md border border-gold font-heading text-base font-semibold text-gold"
      >
        WP
      </span>
      <span className="flex flex-col">
        <span className="font-heading text-base leading-tight font-semibold">월드프렙학원</span>
        <span className="mt-0.5 text-xs tracking-widest opacity-70">WORLD PREP</span>
      </span>
    </span>
  );
}
