# Changelog

Skill Bridge VS Code extension. This file is shown on the Visual Studio Marketplace changelog tab.

## 0.2.40 — 2026-12-13

### Fixed
- Change Review respects individual file selections and warns when selected items are hidden by a filter. Refresh preserves an empty selection.
- Review overwrites before applying changes. Skill Bridge checks for changes during review and keeps the previous skill folder until a replacement is ready.
- Git operations push only when explicitly requested and preserve Unicode filenames in status reports.

### Improved
- Reuse file comparisons across views and compare large files in chunks.
- Keep the Apply button visible in narrow editor groups and retain keyboard focus when toggling a checkbox.

## 0.2.39 — 2026-08-29

### Added
- Copy a Central skill or group into a specific Workspace agent, including the same agent name (for example Central `agents` → Workspace `.agents`). Same-side copy is unchanged. Workspace → Central copy is not included in this release.

### Improved
- Applying selected groups with skills from Group Overview asks for confirmation once, then opens a single Change Review tab. Empty groups are skipped together. Group-info-only batch apply also confirms once, then mirrors. Applying one group still uses that group's confirm and review.

---

## Marketplace copy (English)

Paste this into the Visual Studio Marketplace update notes if the publisher UI asks for a short “What’s New”:

**0.2.39** — Copy Central skills and groups into a Workspace agent. Applying several selected groups opens one confirm dialog and one Change Review, then mirrors the groups.

---

## 마켓플레이스 복사 문구 (한국어)

Visual Studio Marketplace 업데이트 설명에 붙여 넣을 수 있습니다.

**0.2.39**

- 중앙 스킬/그룹을 작업공간의 특정 에이전트로 복사할 수 있습니다. 같은 에이전트 이름(예: 중앙 `agents` → 작업공간 `.agents`)도 됩니다. 같은 쪽 복사는 그대로입니다.
- 그룹 개요에서 여러 그룹+스킬을 반영하면 확인이 한 번, 변경 검토가 한 탭입니다. 스킬이 없는 그룹은 한꺼번에 건너뜁니다. 그룹 정보만 반영하는 일괄 동작도 확인 한 번 뒤에 미러합니다.

---

## 0.2.38 — 2026-08-29

### Fixed
- Change Review status filter now follows the VS Code theme. Dark theme no longer opens a white dropdown with unreadable text.
- Diff and compare views use theme colors instead of fixed green, red, and orange.

### Improved
- Group Overview and Change Review adapt as the panel changes size: wide, medium, or narrow, and tall, regular, short, or compact.
- Tall narrow panels give the group list more height instead of leaving a small strip at the top.
- Short or small panels hide extra chrome so the table and detail stay usable.
- Group Overview actions are more compact. The primary apply button stays visible; secondary actions sit in **More actions**.
- You can select all skills in a group at once.
- Badges, risk chips, and dropdowns use VS Code color tokens so they stay readable in light, dark, and high-contrast themes.

### Added
- Copy a group or skill to another agent from the Workspace/Central trees and from Group Overview.

---

## Marketplace copy (English)

Paste this into the Visual Studio Marketplace update notes if the publisher UI asks for a short “What’s New”:

**0.2.38** — Theme-aware Change Review and Group Overview. Status filters stay readable in dark theme. Layouts adapt when the webview is tall, short, or narrow. Group Overview is more compact, with select-all skills and copy-to-another-agent from the tree and overview.

---

## 마켓플레이스 복사 문구 (한국어)

Visual Studio Marketplace 업데이트 설명에 붙여 넣을 수 있습니다.

**0.2.38**

- 변경 검토의 상태 필터가 다크/라이트/고대비 테마를 따릅니다. 어두운 테마에서 목록이 하얗게 떠 글자가 안 보이던 문제를 고쳤습니다.
- 그룹 개요와 변경 검토가 패널 너비·높이에 맞춰 바뀝니다. 세로로 긴 화면에서는 목록을 더 쓰고, 작은 영역에서는 부가 UI를 접습니다.
- 그룹 개요 버튼 배치를 단순화했습니다. 기본 반영은 그대로 두고, 부가 작업은 **추가 작업**으로 모았습니다.
- 그룹 안 스킬을 한 번에 선택할 수 있습니다.
- 그룹/스킬을 같은 쪽에서 다른 에이전트로 복사하는 동작을 트리와 그룹 개요에 넣었습니다.
- 배지, 위험 표시, diff 색이 VS Code 테마 색을 사용합니다.
