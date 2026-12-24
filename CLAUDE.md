# WorldPrep

## Git

- 기능 단위로 나누어 Conventional Commits 형식(`feat`, `fix`, `refactor`, `docs`, `chore`, `test` 등)으로 커밋한다.
- lint, 타입 검사, 관련 테스트가 통과한 후 커밋한다.
- 기존 커밋 이력을 수정하거나 삭제하지 않으며 force push하지 않는다.
- 사용자 승인 없이 push하거나 원격 저장소의 공개 여부를 바꾸지 않는다.
- 개인정보, 비밀키, 실제 학원생 자료를 커밋하지 않는다. 테스트 데이터는 가상 데이터만 쓴다.

## 작업 방식

- Bash 명령은 항상 프로젝트 루트에서 실행한다. `cd`로 시작하지 않는다.
- Bash 명령 하나에는 한 가지 일만 시킨다. `;`나 `&&`로 여러 명령을 길게 잇지 말고, 필요하면 Bash를 여러 번 나눠서 호출한다.
- 서브셸 `$( )`이나 백틱, 길게 이어지는 파이프는 피한다.
- 파일 읽기와 검색은 Bash보다 Read, Grep, Glob 도구를 먼저 쓴다.

## 개발 도구

### 역할

| 도구 | 사용하는 일 |
| --- | --- |
| Matt Pocock Skills | 요구사항 분석, 도메인 모델링, 아키텍처, TDD, 코드 리뷰 |
| UI UX Pro Max | 초기 디자인 시스템과 UI/UX 설계 |
| Impeccable | 구현된 화면의 개선과 디자인 품질 검토 |
| Context7 | 최신 공식 기술 문서 참조 |
| Playwright MCP | 실제 브라우저 테스트 |
| Vercel React Best Practices | 웹 성능 최적화 |
| Web Design Guidelines | 접근성과 인터페이스 검증 |

### 사용 절차

작업에 필요한 단계만 거친다.

1. **요구사항:** Matt Pocock Skills로 요구사항과 도메인 용어를 정리하고, 필요하면 spec과 ticket으로 나눈다.
2. **설계:** 구조와 모듈 경계는 Matt Pocock Skills로, 새 화면의 디자인 시스템과 구성은 UI UX Pro Max로 정한다.
3. **구현:** 라이브러리 API를 쓰기 전에 Context7로 현재 버전의 문서를 확인한다. 핵심 로직은 TDD로 작성하고, React 코드는 Vercel React Best Practices를 따른다.
4. **화면 개선:** 화면이 동작한 뒤 Impeccable로 다듬는다. 이미 정한 디자인 시스템은 유지하고, 바꿔야 하면 먼저 사용자에게 확인한다. 검수 기준은 `DESIGN.md`이며, Impeccable의 일반 권장보다 우선한다.
5. **검증:** Playwright MCP로 실제 동작과 화면을 확인하고, `DESIGN.md`와 Web Design Guidelines로 접근성과 인터페이스를 점검한다.
6. **리뷰:** Matt Pocock Skills의 `code-review`로 변경 사항을 검토한 뒤 Git 규칙에 따라 커밋한다.

### 외부 전송 제한

- UI UX Pro Max와 Impeccable의 외부 API 기능은 사용자 승인 없이 사용하지 않는다. 로고·아이콘·이미지 생성, impeccable.style 연동, 계정 로그인, 사용 통계 전송이 해당한다.
- 실제 학생의 개인정보(이름, 연락처, 성적, 교사 코멘트 등)를 외부 도구로 보내지 않는다. Context7 검색어, 이미지 생성 프롬프트, 외부 사이트 입력도 포함한다.
- 브라우저 테스트와 화면 예시에는 가상 데이터만 쓴다.

## Agent skills

### Issue tracker

Issues and specs are tracked as local markdown files under `.scratch/<feature-slug>/`. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default triage roles are used as-is, recorded on each issue's `Status:` line. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
