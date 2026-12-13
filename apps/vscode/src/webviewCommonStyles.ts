export function renderWebviewCommonStyles(): string {
  return `
    /* Hallmark · pre-emit critique: P5 H5 E4 S5 R5 V4 */
    :root { color-scheme: light dark; }
    html, body { overflow-x: clip; }
    body.vscode-dark, body.vscode-high-contrast { color-scheme: dark; }
    body.vscode-light, body.vscode-high-contrast-light { color-scheme: light; }
    input, textarea, select, button { color-scheme: inherit; font: inherit; }
    input::placeholder, textarea::placeholder {
      color: var(--vscode-input-placeholderForeground, var(--vscode-descriptionForeground));
    }
    input[type="checkbox"], input[type="radio"] {
      accent-color: var(--vscode-focusBorder, var(--vscode-checkbox-background));
    }
    select {
      background-color: var(--vscode-dropdown-background, var(--vscode-input-background));
      color: var(--vscode-dropdown-foreground, var(--vscode-foreground));
      border: 1px solid var(--vscode-dropdown-border, var(--vscode-input-border, var(--vscode-panel-border)));
    }
    select option, select optgroup {
      background-color: var(--vscode-dropdown-listBackground, var(--vscode-dropdown-background, var(--vscode-editor-background)));
      color: var(--vscode-dropdown-foreground, var(--vscode-foreground));
    }
    .sb-root {
      --sb-accent: var(--vscode-focusBorder, var(--vscode-button-background));
      --sb-success: var(--vscode-charts-green, var(--vscode-testing-iconPassed));
      --sb-warning: var(--vscode-editorWarning-foreground, var(--vscode-charts-yellow));
      --sb-danger: var(--vscode-errorForeground, var(--vscode-charts-red));
      --sb-menu-bg: var(--vscode-menu-background, var(--vscode-dropdown-listBackground, var(--vscode-editorWidget-background, var(--vscode-editor-background))));
      --sb-menu-fg: var(--vscode-menu-foreground, var(--vscode-dropdown-foreground, var(--vscode-foreground)));
      --sb-radius: 7px;
      height: 100vh;
      min-height: 0;
      box-sizing: border-box;
      color: var(--vscode-foreground);
      background: var(--vscode-editor-background);
      font-family: var(--vscode-font-family);
    }
    .sb-root *, .sb-root *::before, .sb-root *::after { box-sizing: border-box; }
    .sb-topbar, .sb-toolbar {
      min-width: 0;
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
      flex: 0 0 auto;
    }
    .sb-topbar { justify-content: space-between; }
    .sb-panel {
      min-height: 0;
      border: 1px solid var(--vscode-panel-border);
      border-radius: var(--sb-radius);
      background: color-mix(in oklab, var(--vscode-editor-background) 97%, var(--vscode-editor-foreground) 3%);
      overflow: hidden;
    }
    .sb-panel-head {
      min-width: 0;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      padding: 6px 8px;
      border-bottom: 1px solid var(--vscode-panel-border);
      background: var(--vscode-sideBar-background);
    }
    .sb-table-wrap {
      min-height: 0;
      overflow: auto;
      scrollbar-gutter: stable;
    }
    .sb-status-bar {
      min-width: 0;
      flex: 0 0 auto;
      border: 1px solid var(--vscode-panel-border);
      border-radius: 6px;
      padding: 4px 7px;
      color: var(--vscode-descriptionForeground);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .sb-status-bar.info { border-color: var(--vscode-panel-border); color: var(--vscode-descriptionForeground); }
    .sb-status-bar.warn { border-color: var(--sb-warning); color: var(--sb-warning); }
    .sb-status-bar.error { border-color: var(--sb-danger); color: var(--sb-danger); }
    .sb-button {
      max-width: 100%;
      min-height: 28px;
      border: 1px solid var(--vscode-panel-border);
      border-radius: var(--sb-radius);
      padding: 3px 10px;
      font: inherit;
      color: var(--vscode-button-secondaryForeground, var(--vscode-foreground));
      background: var(--vscode-button-secondaryBackground, var(--vscode-input-background));
      cursor: pointer;
    }
    .sb-button:disabled { opacity: .55; cursor: not-allowed; }
    .sb-button:hover:not(:disabled) { background: var(--vscode-button-secondaryHoverBackground, var(--vscode-list-hoverBackground)); }
    .sb-button:focus-visible, .sb-chip:focus-visible, .sb-dropdown > summary:focus-visible {
      outline: 2px solid var(--sb-accent);
      outline-offset: 1px;
    }
    .sb-button-primary {
      border-color: var(--vscode-button-background);
      color: var(--vscode-button-foreground);
      background: var(--vscode-button-background);
    }
    .sb-button-primary:hover:not(:disabled) { background: var(--vscode-button-hoverBackground); }
    .sb-button-danger {
      border-color: var(--sb-danger);
      color: var(--sb-danger);
    }
    .sb-button-ghost {
      background: transparent;
      color: var(--vscode-descriptionForeground);
    }
    .sb-button-ghost:hover:not(:disabled) {
      color: var(--vscode-foreground);
      background: var(--vscode-toolbar-hoverBackground, var(--vscode-list-hoverBackground));
    }
    .sb-badge, .sb-chip {
      display: inline-flex;
      align-items: center;
      min-height: 20px;
      border: 1px solid var(--vscode-panel-border);
      border-radius: 999px;
      padding: 1px 8px;
      font-size: 11px;
      white-space: nowrap;
      background: color-mix(in oklab, var(--vscode-badge-background, var(--vscode-editor-background)) 82%, var(--vscode-foreground) 18%);
      color: var(--vscode-badge-foreground, var(--vscode-foreground));
    }
    .sb-chip {
      min-height: 24px;
      color: var(--vscode-descriptionForeground);
      background: color-mix(in oklab, var(--vscode-editor-background) 88%, var(--vscode-foreground) 12%);
    }
    .sb-chip.active {
      border-color: var(--sb-accent);
      color: var(--vscode-foreground);
      background: color-mix(in oklab, var(--sb-accent) 16%, var(--vscode-editor-background) 84%);
      box-shadow: inset 0 0 0 1px var(--sb-accent);
    }
    .sb-muted {
      color: var(--vscode-descriptionForeground);
      font-size: 12px;
    }
    .sb-empty {
      padding: 14px;
      color: var(--vscode-descriptionForeground);
      font-size: 12px;
    }
    .sb-sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      padding: 0;
      margin: -1px;
      overflow: hidden;
      clip: rect(0, 0, 0, 0);
      white-space: nowrap;
      border: 0;
    }
    .sb-dropdown { position: relative; display: inline-flex; max-width: 100%; }
    .sb-dropdown > summary {
      list-style: none;
      display: inline-flex;
      align-items: center;
      gap: 8px;
      min-height: 28px;
      max-width: 100%;
      padding: 3px 10px;
      border: 1px solid var(--vscode-dropdown-border, var(--vscode-input-border, var(--vscode-panel-border)));
      border-radius: var(--sb-radius);
      background: var(--vscode-dropdown-background, var(--vscode-input-background));
      color: var(--vscode-dropdown-foreground, var(--vscode-foreground));
      cursor: pointer;
    }
    .sb-dropdown > summary::-webkit-details-marker { display: none; }
    .sb-dropdown > summary::after {
      content: "";
      width: 0;
      height: 0;
      border-inline-start: 4px solid transparent;
      border-inline-end: 4px solid transparent;
      border-top: 5px solid currentColor;
      opacity: .65;
      flex: 0 0 auto;
    }
    .sb-dropdown-menu, .sb-menu-panel {
      display: none;
      min-width: max(100%, 168px);
      padding: 4px;
      border: 1px solid var(--vscode-menu-border, var(--vscode-dropdown-border, var(--vscode-panel-border)));
      border-radius: 8px;
      background: var(--sb-menu-bg);
      color: var(--sb-menu-fg);
      box-shadow: 0 8px 24px var(--vscode-widget-shadow);
    }
    .sb-dropdown[open] > .sb-dropdown-menu {
      position: absolute;
      top: calc(100% + 4px);
      left: 0;
      z-index: 20;
      display: grid;
      gap: 2px;
    }
    .sb-dropdown-menu button, .sb-menu-panel button {
      display: block;
      width: 100%;
      min-height: 26px;
      padding: 4px 8px;
      border: 0;
      border-radius: 6px;
      background: transparent;
      color: inherit;
      font: inherit;
      text-align: left;
      cursor: pointer;
    }
    .sb-dropdown-menu button:hover, .sb-menu-panel button:hover:not(:disabled) {
      background: var(--vscode-menu-selectionBackground, var(--vscode-list-hoverBackground));
      color: var(--vscode-menu-selectionForeground, var(--vscode-foreground));
    }
    .sb-dropdown-menu button[aria-selected="true"] {
      background: var(--vscode-list-activeSelectionBackground);
      color: var(--vscode-list-activeSelectionForeground);
    }
    @media (pointer: coarse) {
      .sb-button, .sb-dropdown > summary { min-height: 36px; }
    }
    @media (max-width: 640px) {
      .sb-status-bar { white-space: normal; }
      .sb-toolbar > input, .sb-toolbar > select { flex: 1 1 180px; min-width: 0; }
    }
    .sb-root[data-height="short"], .sb-root[data-height="tiny"] { gap: 4px; }
    .sb-root[data-width="narrow"] .sb-toolbar { align-items: stretch; }
  `;
}
