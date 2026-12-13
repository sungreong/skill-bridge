import type * as vscode from "vscode";
import { buildTransferReviewMeta } from "./reviewPrompt";
import type { TransferPlan } from "./types";
import { localize, type UiLanguage } from "./uiLanguage";
import { createWebviewNonce, renderWebviewL10nRuntime } from "./webviewCommon";
import { renderWebviewClientCommonScript } from "./webviewClientCommon";
import { renderWebviewCommonStyles } from "./webviewCommonStyles";

export function renderTransferManagerHtml(webview: vscode.Webview, plan: TransferPlan, language: UiLanguage = "en"): string {
  void webview;
  const nonce = createWebviewNonce();
  const initial = JSON.stringify(plan).replace(/</g, "\\u003c");
  const reviewInitial = JSON.stringify(buildTransferReviewMeta(plan)).replace(/</g, "\\u003c");
  const isKo = language === "ko";
  return `<!doctype html>
<html lang="${language}">
<head>
  <meta charset="UTF-8" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}';" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${localize("Review Changes")}</title>
  <style>
    ${renderWebviewCommonStyles()}
    html, body { height: 100%; overflow: clip; }
    body { font-family: var(--vscode-font-family); color: var(--vscode-foreground); background: var(--vscode-editor-background); margin: 0; }
    .wrap { padding: 8px 10px; display: grid; gap: 6px; height: 100vh; height: 100dvh; box-sizing: border-box; grid-template-columns: minmax(0, 1fr); grid-template-areas: "head" "direction" "review" "toolbar" "table" "foot"; grid-template-rows: auto auto auto auto minmax(0, 1fr) auto; container-type: size; container-name: review; }
    .head { grid-area: head; }
    .direction-panel { grid-area: direction; }
    .review-panel { grid-area: review; }
    .toolbar { grid-area: toolbar; }
    .table-wrap { grid-area: table; }
    .foot { grid-area: foot; }
    .head { min-width: 0; display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; }
    .head h2 { min-width: 0; font-size: 17px; line-height: 1.2; overflow-wrap: anywhere; }
    .meta { font-size: 11px; opacity: 0.9; display: flex; gap: 8px; flex-wrap: wrap; }
    .direction-panel { min-width: 0; border: 1px solid var(--sb-accent); border-radius: 6px; padding: 6px 8px; display: grid; grid-template-columns: minmax(180px, auto) minmax(0, 1fr) auto auto; gap: 7px; align-items: center; background: var(--vscode-sideBar-background); }
    .direction-panel.import { background: var(--vscode-sideBar-background); }
    .direction-title { font-weight: 800; font-size: 13px; white-space: nowrap; }
    .direction-title .arrow { padding: 0 6px; color: var(--sb-accent); }
    .direction-panel.import .direction-title .arrow { color: var(--sb-accent); }
    .scope-line { min-width: 0; display: flex; flex-wrap: wrap; gap: 4px; align-items: center; color: var(--vscode-descriptionForeground); font-size: 11px; }
    .scope-chip { border: 1px solid var(--vscode-panel-border); border-radius: 999px; padding: 2px 7px; color: var(--vscode-foreground); background: var(--vscode-sideBar-background); max-width: min(620px, 60vw); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .scope-chip.locked { border-color: var(--sb-accent); color: var(--vscode-foreground); }
    .direction-panel.import .scope-chip.locked { border-color: var(--sb-accent); color: var(--vscode-foreground); }
    .scope-action, .compact-button { min-height: 26px; padding-block: 2px; font-size: 12px; white-space: nowrap; }
    .change-summary { display: inline-flex; align-items: center; gap: 0; color: var(--vscode-descriptionForeground); font-size: 11px; white-space: nowrap; font-variant-numeric: tabular-nums; }
    .change-summary span { padding-inline: 7px; }
    .change-summary span + span { border-inline-start: 1px solid var(--vscode-panel-border); }
    .change-summary b { color: var(--vscode-foreground); font-size: 12px; }
    .review-panel { border-block: 1px solid var(--vscode-panel-border); padding-block: 5px; display: grid; gap: 4px; }
    .review-row, .review-strip { display: flex; flex-wrap: wrap; gap: 5px; align-items: center; min-width: 0; font-size: 12px; }
    .review-row > .review-strip { flex: 1 1 420px; }
    .review-strip strong { margin-right: 2px; }
    .review-note { color: var(--vscode-descriptionForeground); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 180px; flex: 1 1 240px; }
    .risk-chip { display: inline-flex; align-items: center; gap: 4px; border-radius: 999px; border: 1px solid var(--vscode-panel-border); padding: 1px 7px; font-size: 11px; white-space: nowrap; background: color-mix(in oklab, var(--vscode-editor-background) 84%, var(--vscode-foreground) 16%); color: var(--vscode-foreground); }
    .risk-high { border-color: color-mix(in oklab, var(--sb-danger) 42%, var(--vscode-panel-border) 58%); background: color-mix(in oklab, var(--sb-danger) 18%, var(--vscode-editor-background) 82%); }
    .risk-medium { border-color: color-mix(in oklab, var(--sb-warning) 42%, var(--vscode-panel-border) 58%); background: color-mix(in oklab, var(--sb-warning) 18%, var(--vscode-editor-background) 82%); }
    .risk-low { border-color: color-mix(in oklab, var(--sb-success) 42%, var(--vscode-panel-border) 58%); background: color-mix(in oklab, var(--sb-success) 18%, var(--vscode-editor-background) 82%); }
    .risk-tags { display: flex; flex-wrap: wrap; gap: 4px; max-width: 360px; }
    .asset-details { border-top: 1px solid var(--vscode-panel-border); padding-top: 4px; }
    .asset-details summary { cursor: pointer; color: var(--vscode-descriptionForeground); font-size: 12px; user-select: none; }
    .asset-details summary:hover { color: var(--vscode-foreground); }
    .asset-details summary:active { color: var(--sb-accent); }
    .asset-details summary:focus-visible { outline: 2px solid var(--sb-accent); outline-offset: 1px; }
    .asset-strip { display: grid; margin-top: 5px; max-height: 112px; overflow: auto; }
    .asset-row { min-width: 0; display: grid; grid-template-columns: minmax(160px, 1fr) auto auto; gap: 8px; align-items: center; padding: 5px 2px; border-top: 1px solid var(--vscode-panel-border); }
    .asset-row:first-child { border-top: 0; }
    .asset-row .name { font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .asset-row .line { display: flex; flex-wrap: wrap; gap: 5px; align-items: center; font-size: 11px; }
    .asset-empty { color: var(--vscode-descriptionForeground); font-size: 12px; padding: 4px 0; }
    .recommend-apply { color: var(--vscode-foreground); border-color: color-mix(in oklab, var(--sb-success) 42%, var(--vscode-panel-border) 58%); background: color-mix(in oklab, var(--sb-success) 18%, var(--vscode-editor-background) 82%); }
    .recommend-inspect { color: var(--vscode-foreground); border-color: color-mix(in oklab, var(--sb-warning) 42%, var(--vscode-panel-border) 58%); background: color-mix(in oklab, var(--sb-warning) 18%, var(--vscode-editor-background) 82%); }
    .recommend-skip { color: var(--vscode-foreground); border-color: color-mix(in oklab, var(--sb-danger) 42%, var(--vscode-panel-border) 58%); background: color-mix(in oklab, var(--sb-danger) 18%, var(--vscode-editor-background) 82%); }
    .toolbar { display: flex; flex-wrap: wrap; gap: 5px; align-items: center; }
    .toolbar input { background: var(--vscode-input-background); color: var(--vscode-input-foreground); border: 1px solid var(--vscode-input-border, var(--vscode-panel-border)); border-radius: var(--sb-radius, 7px); padding: 4px 8px; min-height: 28px; font: inherit; }
    .toolbar input:hover { border-color: var(--vscode-focusBorder, var(--vscode-input-border)); }
    .toolbar input:focus-visible, .sb-dropdown > summary:focus-visible, input[type="checkbox"]:focus-visible { outline: 2px solid var(--sb-accent); outline-offset: 1px; }
    .toolbar input:disabled { opacity: .55; cursor: not-allowed; }
    .toolbar input { flex: 1 1 280px; min-width: 200px; }
    .toolbar .sb-dropdown { flex: 0 0 auto; }
    .selection-count { margin-inline-start: auto; color: var(--vscode-descriptionForeground); font-size: 12px; white-space: nowrap; font-variant-numeric: tabular-nums; }
    .selection-count b { color: var(--vscode-foreground); }
    .table-wrap { border: 1px solid var(--vscode-panel-border); border-radius: 6px; overflow: auto; min-height: 0; scrollbar-gutter: stable; }
    table { width: max-content; min-width: 100%; border-collapse: collapse; font-size: 12px; }
    thead { background: var(--vscode-sideBar-background); }
    thead th { position: sticky; top: 0; z-index: 1; background: var(--vscode-sideBar-background); white-space: nowrap; }
    th, td { padding: 5px 7px; border-bottom: 1px solid var(--vscode-panel-border); text-align: left; }
    tbody tr:hover { background: var(--vscode-list-hoverBackground); }
    .status-added { color: var(--sb-success); }
    .status-removed { color: var(--sb-danger); }
    .status-modified { color: var(--sb-warning); }
    .status-typeChanged { color: var(--sb-danger); }
    .status-same { color: var(--vscode-descriptionForeground); }
    .change-code { font-weight: 800; font-size: 13px; }
    .path-main { max-width: 420px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; display: inline-block; vertical-align: bottom; }
    .path-sub { opacity: 0.85; font-size: 11px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; display: block; max-width: 580px; }
    .time-cell { white-space: nowrap; font-variant-numeric: tabular-nums; }
    .row-action { min-height: 26px; padding-block: 2px; font-size: 12px; white-space: nowrap; }
    .action-empty { display: inline-block; min-width: 32px; color: var(--vscode-descriptionForeground); text-align: center; }
    .foot { position: sticky; bottom: 0; display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 10px; align-items: center; padding: 7px 2px 0; border-top: 1px solid var(--vscode-panel-border); background: var(--vscode-editor-background); }
    .foot-copy { min-width: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 3px; }
    .impact-summary { color: var(--vscode-foreground); font-size: 12px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-variant-numeric: tabular-nums; }
    .feedback.sb-status-bar { border: 0; border-radius: 0; padding: 0; font-size: 11px; }
    .feedback.warn { color: var(--sb-warning); }
    .feedback.info { color: var(--vscode-descriptionForeground); }
    .foot-actions { display: inline-flex; justify-content: flex-end; gap: 8px; align-items: center; }
    .foot-actions .sb-button { padding-inline: 12px; font-weight: 700; white-space: nowrap; }
    .sb-button:active:not(:disabled) { background: var(--vscode-button-secondaryHoverBackground, var(--vscode-list-activeSelectionBackground)); }
    .sb-button-primary:active:not(:disabled) { background: var(--vscode-button-hoverBackground); }
    .wrap[data-height="short"], .wrap[data-height="tiny"] { gap: 4px; padding: 6px 8px; }
    .wrap[data-height="short"] .review-note, .wrap[data-height="tiny"] .review-note,
    .wrap[data-height="short"] .meta, .wrap[data-height="tiny"] .meta { display: none; }
    .wrap[data-height="short"] .direction-panel, .wrap[data-height="tiny"] .direction-panel { padding: 4px 6px; gap: 4px; }
    .wrap[data-height="short"] .head h2, .wrap[data-height="tiny"] .head h2 { font-size: 14px; }
    .wrap[data-height="short"] .asset-strip { max-height: 72px; }
    .wrap[data-height="tiny"] .asset-details { display: none; }
    .wrap[data-height="tiny"] .review-panel { padding-block: 2px; }
    .wrap[data-height="tiny"] .selection-count { display: none; }
    .wrap[data-width="narrow"][data-height="short"] .foot,
    .wrap[data-width="narrow"][data-height="tiny"] .foot { grid-template-columns: minmax(0, 1fr); }
    @media (pointer: coarse) {
      .sb-button, .toolbar input, .sb-dropdown > summary { min-height: 44px; }
    }
    @media (max-width: 60rem) {
      .direction-panel { grid-template-columns: minmax(0, 1fr) auto; align-items: start; }
      .direction-title { white-space: normal; }
      .scope-chip { max-width: 100%; }
      .scope-line { grid-column: 1 / -1; }
      .change-summary { justify-self: start; }
      .foot { grid-template-columns: minmax(0, 1fr); }
      .foot-actions { justify-content: stretch; }
      .foot-actions .sb-button { flex: 1 1 0; }
    }
    @media (max-width: 40rem) {
      .wrap { padding: 6px; }
      .meta { display: none; }
      .direction-panel { grid-template-columns: minmax(0, 1fr) auto; }
      .scope-line, .change-summary { grid-column: 1 / -1; }
      .asset-row { grid-template-columns: minmax(0, 1fr); gap: 4px; }
      .review-note { min-width: 100%; white-space: normal; }
      .toolbar input { min-width: 100%; }
      .selection-count { margin-inline-start: 0; flex: 1 1 100%; }
      .toolbar .sb-button { flex: 0 1 auto; }
      table, tbody { display: block; width: 100%; min-width: 0; }
      thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
      tbody { display: grid; gap: 6px; padding: 6px; }
      tbody tr { display: grid; grid-template-columns: 24px minmax(0, 1fr) auto; grid-template-areas: "select item action" ". status action" ". review review" ". source source" ". target target"; gap: 4px 8px; padding: 7px; border: 1px solid var(--vscode-panel-border); border-radius: 5px; }
      tbody tr:hover { background: var(--vscode-list-hoverBackground); }
      tbody td { min-width: 0; padding: 0; border-bottom: 0; }
      .row-select { grid-area: select; }
      .item-cell { grid-area: item; }
      .status-cell { grid-area: status; }
      .review-cell { grid-area: review; }
      .source-time { grid-area: source; }
      .target-time { grid-area: target; }
      .action-cell { grid-area: action; align-self: start; }
      .status-cell::before, .review-cell::before, .time-cell::before { content: attr(data-label) ": "; color: var(--vscode-descriptionForeground); font-weight: 400; }
      .path-main, .path-sub { max-width: 100%; }
      .risk-tags { display: inline-flex; max-width: 100%; vertical-align: middle; }
      .foot-actions { min-width: 0; display: grid; grid-template-columns: auto minmax(0, 1fr); }
      .foot-actions .sb-button { min-width: 0; width: auto; }
      .impact-summary { white-space: normal; }
    }
    .table-wrap, .foot, .review-panel, .toolbar { min-width: 0; }
    .table-wrap:focus-visible, select:focus-visible { outline: 1px solid var(--sb-accent); outline-offset: -1px; }
    .toolbar select { padding: 3px 6px; min-height: 28px; border-radius: var(--sb-radius); }
    tbody tr:has(input:checked) { background: var(--vscode-list-inactiveSelectionBackground); color: var(--vscode-list-inactiveSelectionForeground, var(--vscode-foreground)); }
    tbody tr:focus-within { outline: 1px solid var(--sb-accent); outline-offset: -1px; }
    .row-select input { width: 16px; height: 16px; margin: 0; vertical-align: middle; }
    .feedback.sb-status-bar { overflow-wrap: anywhere; }
    .feedback.error { white-space: normal; }
    .empty-row { display: table-row; }
    .empty-row td { padding: 16px; color: var(--vscode-descriptionForeground); }
    @media (min-width: 641px) and (max-width: 1120px) {
      .time-cell, th.source-time, th.target-time { display: none; }
      .path-main, .path-sub { max-width: 32vw; }
      .risk-tags { max-width: 20vw; }
    }
    @media (max-width: 640px), (max-height: 520px) {
      .wrap { gap: 4px; padding: 5px 7px; }
      .head, .review-note, .meta { display: none; }
      .direction-panel { display: flex; flex-wrap: wrap; padding: 4px 6px; gap: 4px; }
      .direction-title { flex: 1 1 auto; font-weight: 650; }
      .scope-line { order: 2; flex: 1 1 100%; flex-wrap: nowrap; white-space: nowrap; }
      .scope-chip { min-width: 0; }
      .toolbar input, .toolbar select { min-width: 0; flex: 1 1 38%; }
      .toolbar .sb-button { padding-inline: 6px; font-size: 12px; }
      .selection-count, .wrap[data-height="tiny"] .selection-count { display: inline; flex: 0 0 auto; }
      .foot { padding-top: 4px; gap: 4px; }
      .foot-actions .sb-button { min-height: 28px; padding-inline: 6px; }
      .review-row > .review-strip { flex: 1 1 auto; }
      .review-strip strong { display: none; }
      .review-panel { padding-block: 3px; }
      .asset-strip { max-height: 12vh; }
      .path-sub { white-space: normal; }
      .risk-chip { white-space: normal; overflow-wrap: anywhere; }
    }
    @media (max-height: 480px) {
      .review-panel, .change-summary { display: none; }
      .feedback.sb-status-bar:not(.error):not(.warn) { white-space: nowrap; }
      .impact-summary { white-space: nowrap; }
    }
    @media (max-width: 450px) {
      .change-summary { display: none; }
      .review-row { justify-content: space-between; }
      .risk-chip { padding-inline: 4px; }
      .toolbar { gap: 3px; }
      .toolbar .sb-button { flex: 1 1 auto; }
      .path-main { white-space: normal; overflow-wrap: anywhere; }
      .foot-actions .sb-button { white-space: normal; }
    }
  </style>
</head>
<body>
  <div class="wrap sb-root" data-width="medium" data-height="regular">
    <div class="head sb-topbar">
      <h2 style="margin:0;">${localize("Review Changes")}</h2>
      <div class="meta">
        <span id="groupLabel"></span>
        <span id="repoLabel"></span>
      </div>
    </div>
    <div id="directionPanel" class="direction-panel">
      <div id="directionTitle" class="direction-title"></div>
      <div class="scope-line">
        <span>${localize("Current scope")}</span>
        <span id="scopeLabel" class="scope-chip"></span>
        <span id="scopeCount"></span>
      </div>
      <div class="change-summary" aria-label="${localize("Change summary")}">
        <span>${localize("New")} <b id="sumAdded">0</b></span>
        <span>${localize("Changed")} <b id="sumChanged">0</b></span>
      </div>
      <button id="expandScopeBtn" class="scope-action sb-button sb-button-ghost">${localize("Show All")}</button>
    </div>
    <div class="review-panel">
      <div class="review-row">
        <div id="reviewStrip" class="review-strip">${localize("Calculating review summary…")}</div>
        <button id="copyReviewPrompt" class="compact-button sb-button sb-button-ghost">${localize("Copy for AI Review")}</button>
      </div>
      <details id="assetDetails" class="asset-details">
        <summary id="assetSummary">${localize("Show per-skill review hints")}</summary>
        <div id="assetStrip" class="asset-strip"></div>
      </details>
    </div>
    <div class="toolbar sb-toolbar">
      <input type="search" id="search" aria-label="${localize("Search skill or file path")}" placeholder="${localize("Search skill or file path…")}" />
      <select id="statusFilter" aria-label="${localize("Change status filter")}">
        <option value="">${localize("All statuses")}</option>
        <option value="added">${localize("New")}</option>
        <option value="removed">${localize("Delete")}</option>
        <option value="modified">${localize("Modified")}</option>
        <option value="typeChanged">${localize("Type conflict")}</option>
      </select>
      <span class="selection-count">${localize("Selected")} <b id="sumSelectedApply">0</b></span>
      <button id="bulkSelectAll" class="sb-button">${localize("Select visible")}</button>
      <button id="bulkConflict" class="sb-button">${localize("Select Changes")}</button>
      <button id="refreshPlan" class="sb-button sb-button-ghost">${localize("Refresh")}</button>
    </div>
    <div class="table-wrap" role="region" tabindex="0" aria-label="${localize("Review Changes")}">
      <table>
        <thead>
          <tr>
            <th><input id="toggleAllRows" type="checkbox" aria-label="${localize("Select or clear all visible rows")}" title="${localize("Select or clear all visible rows")}"></th>
            <th>${localize("Item and change")}</th>
            <th>${localize("Status")}</th>
            <th>${localize("Review hint")}</th>
            <th class="source-time">${localize("Source modified")}</th>
            <th class="target-time">${localize("Target modified")}</th>
            <th>${localize("Action")}</th>
          </tr>
        </thead>
        <tbody id="rows"></tbody>
      </table>
    </div>
    <div class="foot">
      <div class="foot-copy">
        <div class="impact-summary" id="predictText">${localize("Expected result: create 0 / overwrite 0 / delete 0")}</div>
        <div id="feedback" role="status" class="feedback status-bar sb-status-bar info" aria-live="polite">${localize("Select changes, then review the expected result.")}</div>
      </div>
      <div class="foot-actions">
        <button id="cancelBtn" class="sb-button sb-button-ghost">${localize("Cancel")}</button>
        <button id="applyBtn" class="sb-button sb-button-primary">${localize("Apply Selected Changes")}</button>
      </div>
    </div>
  </div>
  <script nonce="${nonce}">
    ${renderWebviewClientCommonScript()}
    const vscode = acquireVsCodeApi();
    const state = ${initial};
    const reviewMeta = ${reviewInitial};
    const language = ${JSON.stringify(language)};
    const root = document.querySelector(".sb-root");
    const canSelect = it => !it.summaryOnly && it.status !== "same";
    const itemsByKey = new Map(state.items.map(it => [it.key, it]));
    state.items.forEach(it => { if (!canSelect(it)) it.selected = false; });
    function request(type, payload) {
      if (window.SkillBridgeWebview.postOnceWhileBusy(vscode, { type, payload }, { root })) {
        setFeedback(t("Working..."), "info");
      }
    }
    const ui = {
      rows: document.getElementById("rows"),
      search: document.getElementById("search"),
      status: document.getElementById("statusFilter"),
      sumAdded: document.getElementById("sumAdded"),
      sumChanged: document.getElementById("sumChanged"),
      sumSelectedApply: document.getElementById("sumSelectedApply"),
      reviewStrip: document.getElementById("reviewStrip"),
      assetSummary: document.getElementById("assetSummary"),
      assetStrip: document.getElementById("assetStrip"),
      directionPanel: document.getElementById("directionPanel"),
      directionTitle: document.getElementById("directionTitle"),
      scopeLabel: document.getElementById("scopeLabel"),
      scopeCount: document.getElementById("scopeCount"),
      expandScopeBtn: document.getElementById("expandScopeBtn"),
      groupLabel: document.getElementById("groupLabel"),
      repoLabel: document.getElementById("repoLabel"),
      feedback: document.getElementById("feedback"),
      predictText: document.getElementById("predictText")
    };
    ${renderWebviewL10nRuntime()}
    function fmtDate(v){
      if (!v) return "-";
      const d = new Date(v);
      if (Number.isNaN(d.getTime())) return String(v);
      const p = (n) => String(n).padStart(2, "0");
      return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + " " + p(d.getHours()) + ":" + p(d.getMinutes()) + ":" + p(d.getSeconds());
    }
    function esc(v){ return String(v ?? "").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;"); }
    function getSkillFolderName(rel){
      const normalized = String(rel || "").replaceAll("\\\\", "/");
      const parts = normalized.split("/").filter(Boolean);
      const idx = parts.indexOf("skills");
      if (idx >= 0 && parts[idx + 1]) return parts[idx + 1];
      return normalized;
    }
    function getDisplayPath(it){
      const parts = String(it.relativePath).split("/");
      return [it.tool, ...parts.slice(parts[0] === "skills" ? 1 : 0)].join(" / ");
    }
    function getEntryKindLabel(kind){
      if (kind === "folder") return t("folder");
      if (kind === "file") return t("file");
      return String(kind || "");
    }
    function getStatusLabel(status){
      if (status === "added") return t("New");
      if (status === "removed") return t("Delete");
      if (status === "modified") return t("Modified");
      if (status === "typeChanged") return t("Type conflict");
      return t("Same");
    }
    function getStatusClass(status){
      if (status === "added") return "status-added";
      if (status === "removed") return "status-removed";
      if (status === "modified") return "status-modified";
      if (status === "typeChanged") return "status-typeChanged";
      return "status-same";
    }
    function getReview(it){
      return reviewMeta.items[it.key] || { severity: "low", tags: [t("General change")], notes: [], checklist: [] };
    }
    function getRiskCounts(items){
      return items.reduce((acc, it) => {
        const sev = getReview(it).severity;
        acc[sev] = (acc[sev] || 0) + 1;
        return acc;
      }, { high: 0, medium: 0, low: 0 });
    }
    function renderRiskTags(it){
      const review = getReview(it);
      const tags = Array.isArray(review.tags) && review.tags.length > 0 ? review.tags : [t("General change")];
      const severityLabel = review.severity === "high"
        ? t("High")
        : review.severity === "medium"
          ? t("Medium")
          : t("Low");
      return '<div class="risk-tags"><span class="risk-chip risk-' + esc(review.severity) + '">' + esc(severityLabel) + '</span>' + tags.slice(0, 3).map(tag => '<span class="risk-chip">' + esc(tag) + '</span>').join("") + '</div>';
    }
    function getSourceTargetLabels(){
      if (state.mode === "workspaceToCentral") {
        return { source: t("Workspace (current)"), target: t("Central (after apply)") };
      }
      return { source: t("Central (current)"), target: t("Workspace (after apply)") };
    }
    function getDecisionText(it){
      const labels = getSourceTargetLabels();
      if (it.status === "added") return labels.source + t(" exists; ") + labels.target + t(" is missing");
      if (it.status === "removed") return labels.source + t(" is missing; ") + labels.target + t(" exists");
      if (it.status === "modified") return t("Both sides exist; content differs");
      if (it.status === "typeChanged") return t("Type mismatch (file/folder)");
      return t("Both sides match");
    }
    function buildAssetSummaries(items){
      const groups = new Map();
      for (const it of items) {
        const folder = getSkillFolderName(it.relativePath);
        const key = it.tool + "::" + folder;
        const bucket = groups.get(key) || { tool: it.tool, folder, items: [] };
        bucket.items.push(it);
        groups.set(key, bucket);
      }
      return Array.from(groups.values()).map(group => {
        const changed = group.items.filter(it => it.status !== "same");
        const statuses = new Set(changed.map(it => it.status));
        const reviewItems = group.items.map(it => getReview(it));
        const hasHigh = reviewItems.some(item => item.severity === "high");
        const hasMedium = reviewItems.some(item => item.severity === "medium");
        let status = t("Same");
        if (statuses.has("typeChanged")) status = t("Type conflict");
        else if (statuses.has("removed")) status = t("Delete candidate");
        else if (statuses.has("modified")) status = t("Modified");
        else if (statuses.has("added")) status = t("New skill");
        let recommendation = t("Safe to apply");
        let recommendClass = "recommend-apply";
        if (statuses.has("removed")) {
          recommendation = t("Skip recommended");
          recommendClass = "recommend-skip";
        } else if (statuses.has("typeChanged") || hasHigh || hasMedium) {
          recommendation = t("Inspect diff first");
          recommendClass = "recommend-inspect";
        }
        return {
          key: group.tool + "/" + group.folder,
          tool: group.tool,
          folder: group.folder,
          status,
          changedCount: changed.length,
          highCount: reviewItems.filter(item => item.severity === "high").length,
          mediumCount: reviewItems.filter(item => item.severity === "medium").length,
          recommendation,
          recommendClass
        };
      }).sort((a, b) => {
        const rank = (item) => item.highCount > 0 ? 0 : item.mediumCount > 0 ? 1 : item.changedCount > 0 ? 2 : 3;
        const diff = rank(a) - rank(b);
        if (diff !== 0) return diff;
        return a.key.localeCompare(b.key);
      });
    }
    function syncMasterToggle(visible){
      const master = document.getElementById("toggleAllRows");
      if (!(master instanceof HTMLInputElement)) return;
      master.disabled = visible.length === 0;
      if (visible.length === 0) {
        master.checked = false;
        master.indeterminate = false;
        return;
      }
      const selected = visible.filter(it => it.selected).length;
      master.checked = selected === visible.length;
      master.indeterminate = selected > 0 && selected < visible.length;
    }
    function filtered(){
      const q = ui.search.value.trim().toLowerCase();
      const s = ui.status.value;
      return state.items.filter(it => {
        if (s && it.status !== s) return false;
        const displayPath = getDisplayPath(it).toLowerCase();
        if (q && !(displayPath.includes(q) || it.relativePath.toLowerCase().includes(q))) return false;
        return true;
      });
    }
    function setFeedback(message, tone){
      ui.feedback.textContent = message;
      ui.feedback.title = message;
      ui.feedback.className = "feedback status-bar sb-status-bar " + (tone || "info");
    }
    function renderHeader(){
      const isExport = state.mode === "workspaceToCentral";
      ui.directionPanel.className = "direction-panel" + (isExport ? "" : " import");
      const directionArrow = '<span class="arrow">→</span>';
      ui.directionTitle.innerHTML = isExport
        ? t("Workspace {0} Save to Central", directionArrow)
        : t("Central {0} Bring to Workspace", directionArrow);
      const scope = state.scopeContext || { type: "all", label: isExport ? t("All Workspace") : t("All Central"), count: 0, expandable: false };
      ui.scopeLabel.textContent = scope.label || (isExport ? t("All Workspace") : t("All Central"));
      ui.scopeLabel.className = "scope-chip" + (scope.type === "all" ? "" : " locked");
      ui.scopeCount.textContent = scope.count ? t("Targets ") + scope.count : t("Full scope");
      ui.expandScopeBtn.style.display = scope.expandable ? "" : "none";
      ui.groupLabel.textContent = state.groupContext ? (t("Group: ") + state.groupContext.name) : "";
      ui.repoLabel.textContent = state.repoContext ? (t("Repo: ") + state.repoContext.repo) : "";
      ui.scopeLabel.title = ui.scopeLabel.textContent;
      const baseSummaryItems = state.items.filter(canSelect);
      const added = baseSummaryItems.filter(it => it.status === "added").length;
      const modified = baseSummaryItems.filter(it => it.status === "modified").length;
      const typeChanged = baseSummaryItems.filter(it => it.status === "typeChanged").length;
      ui.sumAdded.textContent = String(added);
      ui.sumChanged.textContent = String(modified + typeChanged);
    }
    function renderSelection(list){
      const selectedItems = state.items.filter(it => it.selected);
      const selectedCount = selectedItems.length;
      const predictedCreate = selectedItems.filter(it => it.status === "added").length;
      const predictedOverwrite = selectedItems.filter(it => it.status === "modified" || it.status === "typeChanged").length;
      const predictedDelete = selectedItems.filter(it => it.status === "removed").length;
      const riskCounts = getRiskCounts(selectedItems);
      ui.sumSelectedApply.textContent = String(selectedCount);
      ui.reviewStrip.innerHTML = '<strong>' + esc(t("Change risk summary")) + '</strong>'
        + '<span class="risk-chip risk-high">' + esc(t("High ")) + riskCounts.high + '</span>'
        + '<span class="risk-chip risk-medium">' + esc(t("Medium ")) + riskCounts.medium + '</span>'
        + '<span class="risk-chip risk-low">' + esc(t("Low ")) + riskCounts.low + '</span>'
        + '<span class="review-note">' + esc(t("Based on selected rows. The AI review copy excludes file contents and absolute paths.")) + '</span>';
      const allAssetSummaries = buildAssetSummaries(selectedItems);
      const assetSummaries = allAssetSummaries.slice(0, 8);
      ui.assetSummary.textContent = t("Per-skill review hints ") + allAssetSummaries.length + (allAssetSummaries.length > 8 ? t(" (showing top 8)") : "");
      ui.assetStrip.innerHTML = assetSummaries.length
        ? assetSummaries.map(asset => '<div class="asset-row"><div class="name" title="' + esc(asset.key) + '">' + esc(asset.tool) + ' / ' + esc(asset.folder) + '</div><div class="line"><span class="risk-chip">' + esc(asset.status) + '</span><span class="risk-chip risk-high">' + esc(t("High ")) + asset.highCount + '</span><span class="risk-chip risk-medium">' + esc(t("Medium ")) + asset.mediumCount + '</span></div><div class="line"><span class="risk-chip ' + esc(asset.recommendClass) + '">' + esc(asset.recommendation) + '</span><span class="risk-chip">' + esc(t("Changed ")) + asset.changedCount + '</span></div></div>').join("")
        : '<div class="asset-empty">' + esc(t("No selected items.")) + '</div>';
      ui.predictText.textContent = t("Expected result: create ") + predictedCreate + t(" · overwrite ") + predictedOverwrite + t(" · delete ") + predictedDelete + t(" (hard to undo after apply)");
      const promptButton = document.getElementById("copyReviewPrompt");
      if (promptButton instanceof HTMLButtonElement) promptButton.disabled = selectedCount === 0;
      const applyButton = document.getElementById("applyBtn");
      if (applyButton instanceof HTMLButtonElement) {
        applyButton.disabled = selectedCount === 0;
        applyButton.title = selectedCount === 0 ? t("Select items to apply first.") : t("Apply selected changes.");
      }
      const hidden = selectedCount - list.filter(it => it.selected).length;
      if (hidden) {
        setFeedback(t("{0} selected items are hidden by filters and will also be applied.", hidden), "warn");
      } else if (!selectedCount) {
        setFeedback(t("No rows selected. Nothing will be copied in the current state."), "warn");
      } else {
        setFeedback(selectedCount + t(" selected rows will be applied. Check the expected result before applying."), "info");
      }
      const visible = list.filter(canSelect);
      syncMasterToggle(visible);
      const bulk = document.getElementById("bulkSelectAll");
      bulk.disabled = !visible.length;
      bulk.textContent = visible.length && visible.every(it => it.selected) ? t("Clear visible") : t("Select visible");
      document.getElementById("bulkConflict").disabled = !visible.length;
    }
    function render(){
      const list = filtered();
      renderSelection(list);
      ui.rows.innerHTML = list.map(it => {
        const checked = it.selected ? "checked" : "";
        const isSame = it.status === "same";
        const displayPath = getDisplayPath(it);
        const statusLabel = getStatusLabel(it.status);
        const statusClass = getStatusClass(it.status);
        const actionKind = it.summaryOnly ? "diff-folder-summary" : "diff";
        const diffLabel = it.summaryOnly ? t("Summary Diff") : t("View Diff");
        const actionHtml = isSame
          ? '<span class="action-empty" title="' + esc(t("No differences")) + '">—</span>'
          : '<button class="row-action sb-button" data-kind="' + esc(actionKind) + '" data-key="' + esc(it.key) + '">' + esc(diffLabel) + '</button>';
        return \`<tr>
          <td class="row-select">\${canSelect(it) ? '<input type="checkbox" aria-label="' + esc(displayPath + t(" select")) + '" data-kind="toggle" data-key="' + esc(it.key) + '" ' + checked + '>' : ''}</td>
          <td class="item-cell" title="\${esc(it.relativePath)} | \${esc(it.src)} -> \${esc(it.dst)}"><span class="path-main">\${esc(displayPath)}</span> <small>[\${esc(getEntryKindLabel(it.entryKind))}]</small><span class="path-sub">\${esc(getDecisionText(it))}</span></td>
          <td class="status-cell change-code \${esc(statusClass)}" data-label="\${esc(t("Status"))}" title="\${esc(it.status)}">\${esc(statusLabel)}</td>
          <td class="review-cell" data-label="\${esc(t("Review"))}">\${renderRiskTags(it)}</td>
          <td class="time-cell source-time" data-label="\${esc(t("Source"))}" title="\${esc(it.srcMtime ?? "-")}">\${esc(fmtDate(it.srcMtime))}</td>
          <td class="time-cell target-time" data-label="\${esc(t("Target"))}" title="\${esc(it.dstMtime ?? "-")}">\${esc(fmtDate(it.dstMtime))}</td>
          <td class="action-cell">\${actionHtml}</td>
        </tr>\`;
      }).join("");
      if (!list.length) ui.rows.innerHTML = '<tr class="empty-row"><td colspan="7">' + esc(t("No items match the current filters.")) + '</td></tr>';
    }
    function setBulk(kind){
      const visible = filtered().filter(canSelect);
      const select = !visible.every(it => it.selected);
      for (const item of visible) item.selected = kind === "selectAll" ? select : item.status !== "removed";
      render();
    }
    ui.search.addEventListener("input", render);
    ui.status.addEventListener("change", render);
    document.getElementById("bulkSelectAll").addEventListener("click", () => setBulk("selectAll"));
    document.getElementById("bulkConflict").addEventListener("click", () => setBulk("conflict"));
    document.getElementById("copyReviewPrompt").addEventListener("click", () => {
      const keys = state.items.filter(it => it.selected).map(it => it.key);
      if (keys.length === 0) {
        setFeedback(t("There are no items to include in the review prompt."), "warn");
        return;
      }
      request("copyReviewPrompt", { selectedKeys: keys });
    });
    document.getElementById("refreshPlan").addEventListener("click", () => {
      const keys = state.items.filter(it => it.selected).map(it => it.key);
      setFeedback(t("Checking file state again..."), "info");
      request("refreshPlan", { selectedKeys: keys });
    });
    document.getElementById("expandScopeBtn").addEventListener("click", () => {
      setFeedback(t("Removing the scope filter and loading the full apply plan..."), "info");
      request("expandScope", { selectedKeys: state.items.filter(it => it.selected).map(it => it.key) });
    });
    document.getElementById("cancelBtn").addEventListener("click", () => vscode.postMessage({ type: "cancel" }));
    document.getElementById("applyBtn").addEventListener("click", () => {
      const keys = state.items.filter(it => it.selected).map(it => it.key);
      if (keys.length === 0) {
        setFeedback(t("There are no items to apply. Select items and try again."), "warn");
        return;
      }
      request("apply", { selectedKeys: keys });
    });
    ui.rows.addEventListener("change", (ev) => {
      const el = ev.target;
      if (!(el instanceof HTMLInputElement)) return;
      if (el.dataset.kind === "toggle") {
        const key = el.dataset.key || "";
        const target = itemsByKey.get(key);
        if (!target || !canSelect(target)) return;
        target.selected = el.checked;
        renderSelection(filtered());
      }
    });
    ui.rows.addEventListener("click", (ev) => {
      const el = ev.target;
      if (!(el instanceof HTMLButtonElement)) return;
      request(el.dataset.kind === "diff" ? "openDiff" : "openFolderDiffSummary", { key: el.dataset.key });
    });
    document.getElementById("toggleAllRows").addEventListener("change", (ev) => {
      const el = ev.target;
      if (!(el instanceof HTMLInputElement)) return;
      filtered().filter(canSelect).forEach(it => { it.selected = el.checked; });
      render();
    });
    window.addEventListener("message", (ev) => {
      const message = ev.data || {};
      if (message.type !== "operationDone") return;
      window.SkillBridgeWebview.setBusy(root, false);
      setFeedback(message.payload.message, message.payload.tone);
    });
    renderHeader();
    render();
  </script>
</body>
</html>`;
}
