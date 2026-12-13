export function renderGroupOverviewStyles(): string {
  return `
    /* Hallmark · pre-emit critique: P5 H5 E5 S5 R5 V4 */
    *, *::before, *::after { box-sizing: border-box; }
    body { margin: 0; height: 100vh; overflow: hidden; font-family: var(--vscode-font-family); color: var(--vscode-foreground); background: var(--vscode-editor-background); }
    .wrap {
      height: 100vh;
      min-height: 0;
      display: grid;
      grid-template-rows: auto auto auto minmax(0, 1fr) auto;
      gap: 8px;
      padding: 8px 10px;
      overflow: hidden;
      container-type: size;
      container-name: overview;
    }
    .top { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; min-width: 0; }
    .top-actions, .toolbar, .toolbar-aux, .agent-filter, .actions, .action-buttons, .meta, .folder-summary, .batch-actions, .skill-toolbar { min-width: 0; display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
    .top-actions, .actions { justify-content: flex-end; }
    h1, h2, h3 { margin: 0; font-weight: 650; font-style: normal; }
    h1 { min-width: 0; font-size: 15px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    h2 { font-size: 13px; }
    h3 { font-size: 13px; }
    .summary { color: var(--vscode-descriptionForeground); font-size: 12px; white-space: nowrap; }
    .controls { min-height: 0; display: grid; gap: 6px; }
    .batch-actions { display: none; align-items: center; gap: 6px; }
    .wrap[data-selection-mode="multiple"] .batch-actions { display: flex; }
    .selection-count {
      display: inline-flex;
      align-items: center;
      min-height: 24px;
      padding: 0 8px;
      border-radius: 999px;
      background: color-mix(in oklab, var(--vscode-editor-background) 86%, var(--vscode-foreground) 14%);
      color: var(--vscode-foreground);
      font-size: 11px;
    }
    input, textarea, button { font: inherit; border: 1px solid var(--vscode-panel-border); border-radius: var(--sb-radius, 7px); }
    input, textarea { background: var(--vscode-input-background); color: var(--vscode-input-foreground); padding: 5px 8px; }
    #search { width: min(520px, 100%); min-width: 0; flex: 1 1 220px; }
    button { min-height: 28px; background: var(--vscode-button-secondaryBackground); color: var(--vscode-button-secondaryForeground); padding: 3px 10px; cursor: pointer; white-space: nowrap; }
    button:disabled { opacity: .55; cursor: not-allowed; }
    button.primary { background: var(--vscode-button-background); color: var(--vscode-button-foreground); border-color: var(--vscode-button-background); }
    .toolbar-aux { flex: 0 0 auto; }
    .toolbar-aux .sb-button { min-height: 28px; }
    .chip { min-height: 24px; border: 1px solid var(--vscode-panel-border); border-radius: 999px; padding: 2px 9px; background: color-mix(in oklab, var(--vscode-editor-background) 88%, var(--vscode-foreground) 12%); color: var(--vscode-descriptionForeground); }
    .chip.active { border-color: var(--sb-accent); color: var(--vscode-foreground); background: color-mix(in oklab, var(--sb-accent) 16%, var(--vscode-editor-background) 84%); box-shadow: inset 0 0 0 1px var(--sb-accent); }
    .agent-filter { max-height: 42px; overflow: auto; padding-right: 2px; scrollbar-gutter: stable; }
    .content { min-height: 0; min-width: 0; display: grid; grid-template-rows: minmax(112px, min(28vh, 230px)) minmax(0, 1fr); gap: 8px; }
    .single-group-view .controls,
    .single-group-view .agent-filter,
    .single-group-view .group-list,
    .single-group-view #summary { display: none; }
    .single-group-view .content { grid-template-rows: minmax(0, 1fr); }
    .single-group-view .detail-shell { border: 0; border-radius: 0; background: transparent; }
    .single-group-view .group-detail { padding: 2px 0 0; }
    .group-list, .detail-shell { min-height: 0; border: 1px solid var(--vscode-panel-border); border-radius: var(--sb-radius, 7px); overflow: hidden; background: color-mix(in oklab, var(--vscode-editor-background) 97%, var(--vscode-editor-foreground) 3%); }
    .group-list, .detail-shell, .skill-section, .skill-folders { scrollbar-gutter: stable; }
    .group-list { overflow: auto; }
    .detail-shell { overflow: hidden; }
    .group-list table { min-width: 720px; }
    .filtered-agent-view .group-list table { min-width: 620px; }
    .filtered-agent-view .group-list th:first-child,
    .filtered-agent-view .group-list td:first-child { display: none; }
    .group-row { cursor: pointer; }
    .group-row:hover { background: var(--vscode-list-hoverBackground); }
    .group-row.active { background: var(--vscode-list-activeSelectionBackground); color: var(--vscode-list-activeSelectionForeground); }
    .group-row:focus-visible { outline: 2px solid var(--vscode-focusBorder); outline-offset: -2px; }
    .group-check { width: 34px; }
    .group-check input { width: 14px; height: 14px; min-height: 14px; margin: 0; padding: 0; }
    .group-name { font-weight: 700; color: var(--vscode-foreground); }
    .group-title-line { min-width: 0; display: flex; align-items: baseline; gap: 6px; }
    .group-compact-meta { display: none; flex: 0 0 auto; color: var(--vscode-descriptionForeground); font-size: 11px; font-weight: 400; }
    .group-desc { max-width: 560px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--vscode-descriptionForeground); }
    .agent-label { color: var(--vscode-foreground); font-weight: 650; }
    .badge {
      display: inline-flex;
      align-items: center;
      min-height: 20px;
      border-radius: 999px;
      border: 1px solid color-mix(in oklab, var(--vscode-panel-border) 70%, var(--vscode-foreground) 30%);
      padding: 1px 7px;
      font-size: 11px;
      white-space: nowrap;
      background: color-mix(in oklab, var(--vscode-editor-background) 82%, var(--vscode-foreground) 18%);
      color: var(--vscode-foreground);
    }
    .badge.workspace, .badge.manual {
      color: var(--vscode-foreground);
      background: color-mix(in oklab, var(--sb-accent) 18%, var(--vscode-editor-background) 82%);
      border-color: color-mix(in oklab, var(--sb-accent) 42%, var(--vscode-panel-border) 58%);
    }
    .badge.central, .badge.npx {
      color: var(--vscode-foreground);
      background: color-mix(in oklab, var(--sb-success) 18%, var(--vscode-editor-background) 82%);
      border-color: color-mix(in oklab, var(--sb-success) 42%, var(--vscode-panel-border) 58%);
    }
    .badge.mixed, .badge.different, .badge.needsDescription {
      color: var(--vscode-foreground);
      background: color-mix(in oklab, var(--sb-warning) 18%, var(--vscode-editor-background) 82%);
      border-color: color-mix(in oklab, var(--sb-warning) 42%, var(--vscode-panel-border) 58%);
    }
    .badge.brokenTargets {
      color: var(--vscode-foreground);
      background: color-mix(in oklab, var(--sb-danger) 18%, var(--vscode-editor-background) 82%);
      border-color: color-mix(in oklab, var(--sb-danger) 42%, var(--vscode-panel-border) 58%);
    }
    .badge.same { color: var(--vscode-foreground); }
    .actions { flex-direction: column; align-items: flex-end; gap: 4px; }
    .action-buttons { justify-content: flex-end; }
    .action-buttons > .primary, .action-buttons > .sb-button, .batch-actions > .primary, .batch-actions > .sb-button {
      flex: 0 1 auto;
      width: auto;
      max-width: 100%;
    }
    .more-actions { position: relative; z-index: 4; }
    .more-actions > summary {
      list-style: none;
      min-height: 28px;
      display: inline-flex;
      align-items: center;
      padding: 3px 10px;
      border: 1px solid var(--vscode-panel-border);
      border-radius: var(--sb-radius, 7px);
      background: transparent;
      color: var(--vscode-descriptionForeground);
      cursor: pointer;
    }
    .more-actions > summary::-webkit-details-marker { display: none; }
    .more-actions > summary:hover { color: var(--vscode-foreground); background: var(--vscode-toolbar-hoverBackground, var(--vscode-list-hoverBackground)); }
    .more-actions[open] > .more-actions-panel {
      position: absolute;
      top: calc(100% + 4px);
      right: 0;
      z-index: 5;
      width: max-content;
      min-width: 220px;
      max-width: min(320px, 86vw);
      display: grid;
      gap: 2px;
    }
    .group-source-detail { max-width: min(640px, 72vw); margin-top: 4px; overflow: hidden; color: var(--vscode-textLink-foreground); font-size: 11px; text-overflow: ellipsis; white-space: nowrap; }
    .group-facts { display: flex; align-items: center; gap: 0; margin-top: 5px; flex-wrap: wrap; font-size: 11px; }
    .group-facts > span + span::before { content: "·"; margin: 0 6px; color: var(--vscode-descriptionForeground); }
    .group-detail { height: 100%; min-height: 0; display: grid; grid-template-rows: auto auto minmax(0, 1fr); gap: 8px; padding: 10px; overflow: hidden; }
    .group-detail.hidden { display: none; }
    .group-head { min-height: 0; display: grid; grid-template-columns: minmax(180px, 1fr) auto; gap: 10px; align-items: start; }
    .pill { border: 1px solid var(--vscode-panel-border); border-radius: 999px; padding: 1px 7px; white-space: nowrap; }
    .meta { font-size: 11px; gap: 4px; }
    .transfer-help { max-width: 280px; font-size: 11px; text-align: right; }
    .meta-inline { margin-left: 4px; color: var(--vscode-descriptionForeground); font-size: 11px; font-weight: 400; }
    .group-edit > summary { color: var(--vscode-descriptionForeground); cursor: pointer; font-size: 12px; }
    .group-edit[open] > summary { margin-bottom: 8px; }
    .edit { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 8px 12px; align-items: end; padding: 0 2px 4px; }
    .edit-field { min-width: 0; display: grid; gap: 4px; color: var(--vscode-descriptionForeground); font-size: 11px; }
    .edit-field > input, .edit-field > textarea { width: 100%; color: var(--vscode-input-foreground); font-size: 12px; }
    .edit-name { grid-column: 1; }
    .edit-actions { grid-column: 2; display: flex; align-items: flex-end; }
    .edit-description { grid-column: 1 / -1; }
    .edit-description textarea { min-height: 88px; max-height: 220px; padding: 8px; line-height: 1.45; resize: vertical; }
    .edit-help { min-height: 1lh; line-height: 1.35; }
    .skill-section { min-height: 0; overflow: auto; }
    .skill-section > summary { position: sticky; top: 0; z-index: 2; padding: 4px 0; background: var(--vscode-editor-background); cursor: pointer; }
    .skill-toolbar { padding: 2px 0 6px; gap: 8px; }
    .skill-select-all { display: inline-flex; align-items: center; gap: 6px; color: var(--vscode-descriptionForeground); font-size: 12px; cursor: pointer; }
    .skill-select-all input { width: 14px; height: 14px; min-height: 14px; margin: 0; padding: 0; }
    .skill-folders { display: grid; gap: 0; padding-top: 2px; }
    .skill-folder { border-top: 1px solid var(--vscode-panel-border); overflow: hidden; background: transparent; }
    .skill-folder:last-child { border-bottom: 1px solid var(--vscode-panel-border); }
    .skill-folder > summary { display: flex; gap: 7px; align-items: center; padding: 7px 4px; cursor: pointer; background: transparent; }
    .skill-folder > summary:hover { background: var(--vscode-list-hoverBackground); }
    .skill-folder[open] > summary { background: color-mix(in oklab, var(--vscode-editor-background) 94%, var(--vscode-editor-foreground) 6%); }
    .skill-folder input[type="checkbox"] { flex: 0 0 auto; }
    .folder-name, .folder-path, .path, .group-desc { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .folder-name { font-weight: 700; }
    .folder-path { color: var(--vscode-descriptionForeground); font-size: 11px; }
    .folder-summary { padding: 6px 4px; border-top: 1px solid var(--vscode-panel-border); }
    .skill-file-structure { border-top: 1px solid var(--vscode-panel-border); }
    .main-skill-file { display: grid; gap: 5px; padding: 9px 6px; background: color-mix(in oklab, var(--vscode-editor-background) 96%, var(--vscode-editor-foreground) 4%); }
    .main-file-heading, .main-file-meta { min-width: 0; display: flex; align-items: center; gap: 7px; flex-wrap: wrap; }
    .main-file-name { font-weight: 700; }
    .main-file-description { max-width: 78ch; display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 2; color: var(--vscode-foreground); line-height: 1.45; }
    .main-file-meta, .file-history { color: var(--vscode-descriptionForeground); font-size: 11px; }
    .missing-main { color: var(--sb-warning); }
    .file-directory { border-top: 1px solid var(--vscode-panel-border); }
    .file-directory > summary { min-height: 30px; display: flex; align-items: center; gap: 5px; padding: 5px 6px; cursor: pointer; }
    .file-directory > summary:hover { background: var(--vscode-list-hoverBackground); }
    .file-directory-name { font-weight: 600; }
    .file-table { table-layout: fixed; }
    .file-table th:nth-child(1) { width: 34%; }
    .file-table th:nth-child(2) { width: 190px; }
    .file-table .skill-desc { display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; table-layout: fixed; }
    thead { position: sticky; top: 0; z-index: 1; background: var(--vscode-sideBar-background); }
    th, td { text-align: left; padding: 5px 7px; border-top: 1px solid var(--vscode-panel-border); vertical-align: top; }
    th { color: var(--vscode-descriptionForeground); font-weight: 500; }
    .path { max-width: 360px; }
    .skill-folder .file-table { min-width: 0; table-layout: fixed; }
    .skill-desc { max-width: 420px; overflow: hidden; text-overflow: ellipsis; }
    .empty { padding: 12px; border: 1px solid var(--vscode-panel-border); border-radius: 6px; }
    .hidden { display: none; }
    .wrap[data-width="wide"] .multi-group-view .content { grid-template-columns: minmax(360px, .78fr) minmax(420px, 1.22fr); grid-template-rows: minmax(0, 1fr); gap: 8px; }
    .wrap[data-width="wide"].filtered-agent-view.multi-group-view .content { grid-template-columns: minmax(300px, .68fr) minmax(420px, 1.32fr); }
    .wrap[data-width="wide"] .multi-group-view .group-list table { min-width: 0; }
    .wrap[data-width="wide"] .multi-group-view .group-list th:nth-child(4),
    .wrap[data-width="wide"] .multi-group-view .group-list td:nth-child(4),
    .wrap[data-width="wide"] .multi-group-view .group-list th:nth-child(6),
    .wrap[data-width="wide"] .multi-group-view .group-list td:nth-child(6),
    .wrap[data-width="wide"] .multi-group-view .group-list th:nth-child(7),
    .wrap[data-width="wide"] .multi-group-view .group-list td:nth-child(7),
    .wrap[data-width="narrow"] .group-list th:nth-child(4),
    .wrap[data-width="narrow"] .group-list td:nth-child(4),
    .wrap[data-width="narrow"] .group-list th:nth-child(6),
    .wrap[data-width="narrow"] .group-list td:nth-child(6),
    .wrap[data-width="narrow"] .group-list th:nth-child(7),
    .wrap[data-width="narrow"] .group-list td:nth-child(7) { display: none; }
    .wrap[data-width="wide"] .multi-group-view .group-compact-meta,
    .wrap[data-width="narrow"] .group-compact-meta { display: inline; }
    .wrap[data-width="wide"] .multi-group-view .group-desc { max-width: 280px; }
    .wrap[data-width="medium"] #search, .wrap[data-width="narrow"] #search { flex-basis: 100%; }
    .wrap[data-width="narrow"] { gap: 6px; padding: 6px 8px; }
    .wrap[data-width="narrow"] .top { align-items: flex-start; flex-wrap: wrap; }
    .wrap[data-width="narrow"] .top-actions, .wrap[data-width="narrow"] .actions { justify-content: flex-start; }
    .wrap[data-width="narrow"] .group-head { grid-template-columns: 1fr; }
    .wrap[data-width="narrow"] .actions { align-items: flex-start; }
    .wrap[data-width="narrow"] .action-buttons { justify-content: flex-start; }
    .wrap[data-width="narrow"] .transfer-help { display: none; }
    .wrap[data-width="narrow"] .folder-path { display: none; }
    .wrap[data-width="narrow"] .path { max-width: 68vw; }
    .wrap[data-width="narrow"] .group-list table,
    .wrap[data-width="narrow"].filtered-agent-view .group-list table { min-width: 0; }
    .wrap[data-height="tall"]:not([data-width="wide"]) .multi-group-view .content {
      grid-template-rows: minmax(220px, 0.42fr) minmax(0, 0.58fr);
    }
    .wrap[data-height="short"], .wrap[data-height="tiny"] { gap: 4px; padding: 6px 8px; }
    .wrap[data-height="short"] .transfer-help,
    .wrap[data-height="tiny"] .transfer-help,
    .wrap[data-height="short"] .group-source-detail,
    .wrap[data-height="tiny"] .group-source-detail,
    .wrap[data-height="short"] .group-facts,
    .wrap[data-height="tiny"] .group-facts { display: none; }
    .wrap[data-height="short"] .toolbar-aux, .wrap[data-height="tiny"] .toolbar-aux { display: none; }
    .wrap[data-height="short"] .agent-filter { max-height: 28px; }
    .wrap[data-height="tiny"] .agent-filter { display: none; }
    .wrap[data-height="short"] h1, .wrap[data-height="tiny"] h1 { font-size: 13px; }
    .wrap[data-height="short"] .content,
    .wrap[data-height="tiny"] .content { grid-template-rows: minmax(72px, 28%) minmax(0, 1fr); }
    .wrap[data-height="short"] .group-detail, .wrap[data-height="tiny"] .group-detail { padding: 6px; gap: 6px; }
    .wrap[data-height="tiny"] .group-edit:not([open]) { display: none; }
    .wrap[data-height="short"] .edit-description textarea, .wrap[data-height="tiny"] .edit-description textarea { min-height: 56px; max-height: 120px; }
    .wrap[data-width="narrow"][data-height="short"] .action-buttons > .primary,
    .wrap[data-width="narrow"][data-height="tiny"] .action-buttons > .primary { flex: 1 1 auto; }
    .wrap[data-width="narrow"] .edit { grid-template-columns: minmax(0, 1fr); }
    .wrap[data-width="narrow"] .edit-name, .wrap[data-width="narrow"] .edit-actions, .wrap[data-width="narrow"] .edit-description { grid-column: 1; }
    .wrap[data-width="narrow"] .edit-actions { justify-content: flex-end; }
    @media (pointer: coarse) {
      button, .more-actions > summary { min-height: 36px; }
    }
  `;
}
