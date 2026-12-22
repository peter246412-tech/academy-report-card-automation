# WorldPrep

## Git

- 기능 단위로 나누어 Conventional Commits 형식(`feat`, `fix`, `refactor`, `docs`, `chore`, `test` 등)으로 커밋한다.
- lint, 타입 검사, 관련 테스트가 통과한 후 커밋한다.
- 기존 커밋 이력을 수정하거나 삭제하지 않으며 force push하지 않는다.
- 사용자 승인 없이 push하거나 원격 저장소의 공개 여부를 바꾸지 않는다.
- 개인정보, 비밀키, 실제 학원생 자료를 커밋하지 않는다. 테스트 데이터는 가상 데이터만 쓴다.

## Agent skills

### Issue tracker

Issues and specs are tracked as local markdown files under `.scratch/<feature-slug>/`. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default triage roles are used as-is, recorded on each issue's `Status:` line. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
