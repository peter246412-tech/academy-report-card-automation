export const STAFF_ROLES = ["admin", "teacher", "desk", "assistant"] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

export const STAFF_ROLE_LABELS: Record<StaffRole, string> = {
  admin: "원장",
  teacher: "선생님",
  desk: "데스크실장",
  assistant: "조교",
};

/** 역할을 고를 때 보여주는 설명. */
export const STAFF_ROLE_DESCRIPTIONS: Record<StaffRole, string> = {
  admin: "모든 일을 할 수 있고, 직원 승인과 분기 잠금을 맡습니다.",
  teacher: "성적, 코멘트, 시상을 맡고 반을 담당합니다.",
  desk: "학생 정보, 연락처, 반 배정, 반 만들기를 맡습니다.",
  assistant: "선생님과 같은 일을 할 수 있습니다.",
};

/** "홍길동 · 조교" */
export const nameWithRole = (name: string, role: StaffRole): string =>
  `${name} · ${STAFF_ROLE_LABELS[role]}`;

const HONORIFICS: Record<StaffRole, string> = {
  admin: "원장님",
  teacher: "선생님",
  desk: "실장님",
  assistant: "조교",
};
/** "홍길동 선생님", "홍길동 조교" */
export const nameWithTitle = (name: string, role: StaffRole): string =>
  `${name} ${HONORIFICS[role]}`;

/** 이름만 등록한 담당에게 정할 수 있는 역할. */
export const TEACHER_ROLES = ["teacher", "assistant"] as const satisfies readonly StaffRole[];

/**
 * 일마다 할 수 있는 역할. 화면의 버튼과 서버에서 함께 쓴다.
 * 실제로 막는 것은 DB(20261224010000부터의 migration)이므로 바꿀 때 함께 고친다.
 */
const PERMISSIONS = {
  /** 직원 승인, 역할 변경, 허용 이메일 */
  staff: ["admin"],
  /** 분기 열기, 잠그기, 잠금 풀기 */
  terms: ["admin"],
  /** 출력 설정 */
  settings: ["admin"],
  /** 반 만들기와 수정, 담당 목록, 담당 지정, 요일·시간 선택지 */
  classes: ["admin", "desk"],
  /** 학생 정보, 연락처, 반 배정 */
  students: ["admin", "desk"],
  /** 성적표 생성과 삭제, 점수, 평가, 코멘트, 시상, 성적 가져오기 */
  grades: ["admin", "teacher", "assistant"],
  /** 교재, 문장 은행, 시험지 만들기 */
  papers: ["admin", "teacher", "assistant"],
} as const satisfies Record<string, readonly StaffRole[]>;
export type Permission = keyof typeof PERMISSIONS;

export function can(role: StaffRole, permission: Permission): boolean {
  return (PERMISSIONS[permission] as readonly StaffRole[]).includes(role);
}

/** "원장·데스크실장" */
export function permittedRoles(permission: Permission): string {
  return PERMISSIONS[permission].map((role) => STAFF_ROLE_LABELS[role]).join("·");
}
