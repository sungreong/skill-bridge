import path from "node:path";
import { selectedChanges, sensitiveFiles, summarizeFolders, validateTransfer, writeTransferItem } from "./transferOperations";
import * as vscode from "vscode";
import { buildAgentReviewPrompt } from "./reviewPrompt";
import { buildFolderDiffSummaryRows, renderFolderDiffSummaryHtml } from "./transferDiffViews";
import { renderTransferManagerHtml } from "./transferManagerView";
import { collectScopeEntries, getSkillRootCandidates, getWritableSkillRoot } from "./skillPaths";
import { isManagedSkillPath, isToolType, mapWithConcurrency, normalizeRel } from "./extensionSupport";
import type { SelectionGroup, SkillSelection, ToolType, TransferPlan, TransferPlanItem, TransferPlanSummary, TransferStatus } from "./types";
import type { UiLanguage } from "./uiLanguage";

type TranslationFn = (message: string, ...args: Array<string | number | boolean>) => string;
type TreeSide = "workspace" | "central";
export type TransferScopeHint = { tool: ToolType; relativePath: string; kind: "file" | "folder" };
export type TransferPlanOptions = Pick<TransferPlan, "groupContext" | "repoContext" | "scopeContext"> & { scopeHints?: TransferScopeHint[] };

export function hasSelectedTransferChanges(plan: TransferPlan): boolean {
  return selectedChanges(plan.items).length > 0;
}

type CreateTransferManagerArgs = {
  tr: TranslationFn;
  toUserError: (error: unknown) => string;
  handleError: (error: unknown) => Promise<void>;
  getUiLanguage: () => UiLanguage;
  applyPanelBranding: (panel: vscode.WebviewPanel, render: () => void | Promise<void>) => void;
  getWorkspacePath: () => string;
  getCentralRepoPath: () => string;
  getGroups: () => SelectionGroup[];
  uniqueSelections: (selections: SkillSelection[]) => SkillSelection[];
  openTransferDiff: (item: TransferPlanItem) => Promise<void>;
  isSameFileContent: (src: string, dst: string, srcSize: number, dstSize: number) => Promise<boolean>;
  updateCentralSkillHistory: (copiedItems: TransferPlanItem[], sourceProjectPath: string) => Promise<void>;
};

export function createTransferManager(args: CreateTransferManagerArgs): {
  buildTransferPlan: (side: TreeSide, selections: SkillSelection[], options?: TransferPlanOptions) => Promise<TransferPlan>;
  openTransferManagerTab: (
    plan: TransferPlan,
    rebuildPlan: () => Promise<TransferPlan>,
    expandPlan?: () => Promise<TransferPlan>
  ) => Promise<TransferPlan | null>;
  applyTransferPlan: (
    items: TransferPlanItem[],
    sourceProjectPath: string | null
  ) => Promise<{ copied: number; deleted: number; unchanged: number; failed: number }>;
} {
  const collectSourceScopeEntries = async (
    sourceToolRoots: string[],
    scope: string,
    scopeKind: "file" | "folder"
  ): Promise<Map<string, { relativePath: string; absolutePath: string; kind: "file" | "folder"; mtime: string | null; size: number | null }>> => {
    const merged = new Map<string, { relativePath: string; absolutePath: string; kind: "file" | "folder"; mtime: string | null; size: number | null }>();
    for (const root of sourceToolRoots) {
      const entries = await collectScopeEntries(root, scope, scopeKind);
      for (const [relativePath, entry] of entries) {
        if (!merged.has(relativePath)) merged.set(relativePath, entry);
      }
    }
    return merged;
  };

  const buildTransferPlan = async (
    side: TreeSide,
    selections: SkillSelection[],
    options?: TransferPlanOptions
  ): Promise<TransferPlan> => {
    const sourceGroup = options?.groupContext
      ? args.getGroups().find((group) => group.id === options.groupContext?.id && group.side === options.groupContext?.side)
      : undefined;
    const groupType: TransferPlanItem["groupType"] = sourceGroup
      ? sourceGroup.meta?.mirroredFrom
        ? "mirror"
        : sourceGroup.meta?.source === "manual"
          ? "manual"
          : "selected"
      : "none";
    const groupName = sourceGroup?.name ?? options?.groupContext?.name ?? null;
    const sourceBasePath = side === "workspace" ? args.getWorkspacePath() : args.getCentralRepoPath();
    const targetBasePath = side === "workspace" ? args.getCentralRepoPath() : args.getWorkspacePath();
    const sourceMode = side === "workspace" ? "workspace" as const : "central" as const;
    const targetMode = side === "workspace" ? "central" as const : "workspace" as const;
    const inferredScopeHints: TransferScopeHint[] = options?.scopeHints && options.scopeHints.length > 0
      ? options.scopeHints
      : sourceGroup
        ? sourceGroup.targets.map((target) => ({ ...target }))
        : args.uniqueSelections(selections).map((selected) => ({
            tool: selected.tool,
            relativePath: selected.relativePath,
            kind: "file" as const
          }));

    const scopeByTool = new Map<ToolType, Map<string, "file" | "folder">>();
    for (const selected of inferredScopeHints) {
      if (!isToolType(selected.tool) || !isManagedSkillPath(selected.relativePath)) {
        throw new Error(args.tr("Only paths under skills are allowed."));
      }
      const scope = normalizeRel(selected.relativePath);
      const existing = scopeByTool.get(selected.tool) ?? new Map<string, "file" | "folder">();
      const previousKind = existing.get(scope);
      existing.set(scope, previousKind === "folder" || selected.kind === "folder" ? "folder" : "file");
      scopeByTool.set(selected.tool, existing);
    }

    const itemsMap = new Map<string, TransferPlanItem>();
    for (const [tool, scopes] of scopeByTool.entries()) {
      const sourceToolRoots = getSkillRootCandidates(sourceBasePath, tool, sourceMode);
      const targetToolRoot = getWritableSkillRoot(targetBasePath, tool, targetMode);
      const work = [...scopes].filter(([scope]) => {
        for (let parent = path.posix.dirname(scope); parent !== "."; parent = path.posix.dirname(parent)) {
          if (scopes.get(parent) === "folder") return false;
        }
        return true;
      });
      await mapWithConcurrency(work, 4, async ([scope, scopeKind]) => {
        const [sourceEntries, targetEntries] = await Promise.all([
          collectSourceScopeEntries(sourceToolRoots, scope, scopeKind),
          collectScopeEntries(targetToolRoot, scope, scopeKind)
        ]);
        const allPaths = new Set<string>([...sourceEntries.keys(), ...targetEntries.keys()]);
        const scopeItems = await mapWithConcurrency([...allPaths], work.length > 1 ? 4 : 12, async (relativePath) => {
          if (!isManagedSkillPath(relativePath)) return null;
          const sourceEntry = sourceEntries.get(relativePath);
          const targetEntry = targetEntries.get(relativePath);
          let status: TransferStatus = "same";
          let reason = "Same";
          let entryKind: "file" | "folder" = sourceEntry?.kind ?? targetEntry?.kind ?? "file";

          if (sourceEntry && !targetEntry) {
            status = "added";
            reason = "Missing in target";
            entryKind = sourceEntry.kind;
          } else if (!sourceEntry && targetEntry) {
            status = "removed";
            reason = "Missing in source";
            entryKind = targetEntry.kind;
          } else if (sourceEntry && targetEntry && sourceEntry.kind !== targetEntry.kind) {
            status = "typeChanged";
            reason = "Type mismatch";
            entryKind = sourceEntry.kind;
          } else if (sourceEntry && targetEntry && sourceEntry.kind === "folder") {
            status = "same";
            reason = "Folder is the same";
            entryKind = "folder";
          } else if (sourceEntry && targetEntry) {
            const same = await args.isSameFileContent(
              sourceEntry.absolutePath,
              targetEntry.absolutePath,
              sourceEntry.size ?? 0,
              targetEntry.size ?? 0
            );
            status = same ? "same" : "modified";
            reason = same ? "Contents are the same" : "Contents changed";
            entryKind = "file";
          }

          const sourceFallbackRoot = sourceToolRoots[0] ?? sourceBasePath;
          const srcPath = sourceEntry?.absolutePath ?? path.join(sourceFallbackRoot, relativePath);
          const dstPath = targetEntry?.absolutePath ?? path.join(targetToolRoot, relativePath);
          const key = `${tool}:${relativePath}`;
          return {
            key,
            tool,
            relativePath,
            entryKind,
            changeKind: status,
            src: srcPath,
            dst: dstPath,
            status,
            reason,
            srcMtime: sourceEntry?.mtime ?? null,
            dstMtime: targetEntry?.mtime ?? null,
            srcSize: sourceEntry?.size ?? null,
            dstSize: targetEntry?.size ?? null,
            selected: status === "added" || status === "modified" || status === "typeChanged",
            groupType,
            groupName
          };
        });
        for (const item of scopeItems) {
          if (!item) continue;
          itemsMap.set(item.key, item);
        }
      });
    }

    summarizeFolders(itemsMap);
    const items = [...itemsMap.values()].sort((left, right) => (
      left.tool.localeCompare(right.tool) || left.relativePath.localeCompare(right.relativePath)
    ));
    const actions = items.filter((item) => !item.summaryOnly);
    const summary: TransferPlanSummary = {
      total: actions.length,
      addedCount: actions.filter((item) => item.status === "added").length,
      removedCount: actions.filter((item) => item.status === "removed").length,
      modifiedCount: actions.filter((item) => item.status === "modified").length,
      typeChangedCount: actions.filter((item) => item.status === "typeChanged").length,
      sameCount: actions.filter((item) => item.status === "same").length,
      unchangedCount: actions.filter((item) => item.status === "same").length
    };
    return {
      mode: side === "workspace" ? "workspaceToCentral" : "centralToWorkspace",
      items,
      summary,
      scopeContext: options?.scopeContext,
      groupContext: options?.groupContext,
      repoContext: options?.repoContext
    };
  };

  const openTransferManagerTab = async (
    plan: TransferPlan,
    rebuildPlan: () => Promise<TransferPlan>,
    expandPlan?: () => Promise<TransferPlan>
  ): Promise<TransferPlan | null> => {
    if (!plan.items.some((item) => !item.summaryOnly && item.status !== "same")) return null;
    let refreshCurrent = rebuildPlan;
    let busy = false;
    let currentPlan = plan;
    const titleForPlan = (): string => currentPlan.mode === "workspaceToCentral"
      ? args.tr("Save to Central - Review Before Applying")
      : args.tr("Bring to Workspace - Review Before Applying");
    const panel = vscode.window.createWebviewPanel(
      "skillBridgeTransferManager",
      titleForPlan(),
      vscode.ViewColumn.Active,
      { enableScripts: true, retainContextWhenHidden: true }
    );
    const render = (): void => {
      panel.title = titleForPlan();
      panel.webview.html = renderTransferManagerHtml(panel.webview, currentPlan, args.getUiLanguage());
    };
    render();
    args.applyPanelBranding(panel, render);

    return new Promise<TransferPlan | null>((resolve) => {
      let settled = false;
      const done = (value: TransferPlan | null): void => {
        if (settled) return;
        settled = true;
        resolve(value);
      };

      panel.onDidDispose(() => done(null));
      panel.webview.onDidReceiveMessage(async (messageValue: unknown) => {
        if (settled || busy || !messageValue || typeof messageValue !== "object") return;
        const message = messageValue as { type?: string; payload?: unknown };
        if (message.type === "cancel") {
          done(null);
          panel.dispose();
          return;
        }
        const keys = (message.payload as { selectedKeys?: unknown } | undefined)?.selectedKeys;
        const selectedKeys = new Set(Array.isArray(keys) ? keys.filter((key): key is string => typeof key === "string") : []);
        const notify = async (message: string, tone = "info"): Promise<void> => {
          if (!settled) await panel.webview.postMessage({ type: "operationDone", payload: { message, tone } });
        };
        busy = true;
        try {
          if (message.type === "openDiff") {
            const key = String((message.payload as { key?: string } | undefined)?.key ?? "");
            const item = currentPlan.items.find((entry) => entry.key === key);
            if (item) await args.openTransferDiff(item);
            await notify(args.tr("View Diff"));
            return;
          }
          if (message.type === "openFolderDiffSummary") {
            const key = String((message.payload as { key?: string } | undefined)?.key ?? "");
            const folder = currentPlan.items.find((entry) => entry.key === key && entry.entryKind === "folder");
            if (!folder) return await notify(args.tr("Could not find a folder diff summary target."), "warn");
            const { tool, relativePath } = folder;
            const targets = currentPlan.items.filter((entry) => entry.tool === tool && entry.relativePath.startsWith(relativePath + "/"));
            const summaryPanel = vscode.window.createWebviewPanel(
              "skillBridgeFolderDiffSummary",
              args.tr("Folder Diff Summary: {0}/{1}", String(tool), String(relativePath)),
              vscode.ViewColumn.Active,
              { enableScripts: true, retainContextWhenHidden: false }
            );
            const renderSummary = (): void => {
              summaryPanel.title = args.tr("Folder Diff Summary: {0}/{1}", String(tool), String(relativePath));
              summaryPanel.webview.html = renderFolderDiffSummaryHtml(summaryPanel.webview, {
                mode: currentPlan.mode,
                tool,
                relativePath,
                rows: buildFolderDiffSummaryRows(targets, currentPlan.mode)
              }, args.getUiLanguage());
            };
            renderSummary();
            args.applyPanelBranding(summaryPanel, renderSummary);
            summaryPanel.webview.onDidReceiveMessage(async (innerValue: unknown) => {
              if (!innerValue || typeof innerValue !== "object") return;
              const inner = innerValue as { type?: string; payload?: unknown };
              if (inner.type !== "openDiff") return;
              const key = String((inner.payload as { key?: string } | undefined)?.key ?? "");
              const target = targets.find((entry) => entry.key === key);
              try {
                if (target) await args.openTransferDiff(target);
              } catch (error) {
                await args.handleError(error);
              }
            });
            await notify(args.tr("Summary Diff"));
            return;
          }
          if (message.type === "refreshPlan" || message.type === "expandScope") {
            const expand = message.type === "expandScope";
            const build = expand && expandPlan ? expandPlan : refreshCurrent;
            const refreshed = await build();
            if (settled) return;
            refreshCurrent = build;
            currentPlan = {
              ...refreshed,
              items: refreshed.items.map((item) => ({
                ...item,
                selected: !item.summaryOnly && item.status !== "same" && selectedKeys.has(item.key)
              }))
            };
            render();
            return;
          }
          if (message.type === "copyReviewPrompt") {
            const valid = new Set(currentPlan.items.filter((item) => selectedKeys.has(item.key)).map((item) => item.key));
            if (!valid.size) return await notify(args.tr("No items are selected."), "warn");
            await vscode.env.clipboard.writeText(buildAgentReviewPrompt(currentPlan, valid, args.getUiLanguage()));
            await notify(args.tr("AI review prompt copied: {0} selected row(s)", String(valid.size)));
            return;
          }
          if (message.type === "apply") {
            const items = currentPlan.items.map((item) => ({
              ...item, selected: !item.summaryOnly && item.status !== "same" && selectedKeys.has(item.key)
            }));
            const selected = selectedChanges(items);
            if (!selected.length) return await notify(args.tr("No items are selected."), "warn");
            const promote = currentPlan.mode === "workspaceToCentral";
            await validateTransfer(items, args.getWorkspacePath(), args.getCentralRepoPath(), promote);
            const warnings = promote ? await sensitiveFiles(selected) : [];
            const overwrite = selected.filter((item) => item.changeKind === "modified" || item.changeKind === "typeChanged");
            const deleted = selected.filter((item) => item.changeKind === "removed");
            const action = promote ? args.tr("Save to Central") : args.tr("Bring to Workspace");
            if (warnings.length) {
              const answer = await vscode.window.showWarningMessage(
                args.tr("Possible sensitive information in {0}. Continue?", warnings.join(", ")), { modal: true }, action
              );
              if (answer !== action) return await notify(args.tr("Cancel"));
            }
            for (const item of overwrite) {
              if (settled) return;
              await args.openTransferDiff(item);
              const label = args.tr("Overwrite");
              const answer = await vscode.window.showWarningMessage(
                args.tr("Overwrite {0} in {1}?", item.key, promote ? args.tr("Central") : args.tr("Workspace")),
                { modal: true }, label
              );
              if (answer !== label) return await notify(args.tr("Cancel"));
            }
            if (deleted.length) {
              const answer = await vscode.window.showWarningMessage(
                args.tr("Delete {0} selected items from {1}?", deleted.length, promote ? args.tr("Central") : args.tr("Workspace")),
                { modal: true, detail: deleted.map((item) => item.key).join("\n") }, action
              );
              if (answer !== action) return await notify(args.tr("Cancel"));
            }
            if (settled) return;
            done({ ...currentPlan, items });
            panel.dispose();
          }
        } catch (error) {
          await notify(args.toUserError(error), "error");
        } finally {
          busy = false;
        }
      });
    });
  };

  const applyTransferPlan = async (
    items: TransferPlanItem[],
    sourceProjectPath: string | null
  ): Promise<{ copied: number; deleted: number; unchanged: number; failed: number }> => {
    const selected = selectedChanges(items);
    await validateTransfer(items, args.getWorkspacePath(), args.getCentralRepoPath(), sourceProjectPath !== null);
    const copiedItems: TransferPlanItem[] = [];
    const errors: string[] = [];
    let deleted = 0;
    const applyItem = async (item: TransferPlanItem): Promise<void> => {
      try {
        await writeTransferItem(item);
        if (item.changeKind === "removed") deleted++;
        else copiedItems.push(item);
      } catch (error) {
        errors.push(item.key + " — " + args.toUserError(error));
      }
    };
    const removals = selected.filter((item) => item.changeKind === "removed");
    await mapWithConcurrency(removals.filter((item) => item.entryKind === "file"), 6, applyItem);
    const directories = removals.filter((item) => item.entryKind === "folder");
    for (const folder of directories.sort((a, b) => b.relativePath.length - a.relativePath.length)) await applyItem(folder);
    for (const item of selected.filter((item) => item.changeKind === "typeChanged")) await applyItem(item);
    await mapWithConcurrency(selected.filter((item) => item.changeKind === "added" || item.changeKind === "modified"), 6, applyItem);
    if (errors.length) await args.handleError(new Error(errors.join("\n")));
    if (copiedItems.length > 0 && sourceProjectPath) {
      await args.updateCentralSkillHistory(copiedItems, sourceProjectPath);
    }
    return { copied: copiedItems.length, deleted, unchanged: 0, failed: errors.length };
  };

  return {
    buildTransferPlan,
    openTransferManagerTab,
    applyTransferPlan
  };
}
