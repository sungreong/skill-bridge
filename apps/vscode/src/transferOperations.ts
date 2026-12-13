import { constants, promises as fs } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { assertContainedPath, isEditableTextFile, scanSensitiveContent } from "./vendor/core";
import { isManagedSkillPath, isToolType, mapWithConcurrency } from "./extensionSupport";
import { getSkillRootCandidates, getWritableSkillRoot } from "./skillPaths";
import { localize } from "./uiLanguage";
import type { TransferPlanItem, TransferStatus } from "./types";

export function summarizeFolders(items: Map<string, TransferPlanItem>): void {
  const childStatuses = new Map<string, Set<TransferStatus>>();
  for (const item of items.values()) {
    let parent = path.posix.dirname(item.relativePath);
    while (parent !== ".") {
      const key = item.tool + ":" + parent;
      const statuses = childStatuses.get(key) ?? new Set<TransferStatus>();
      statuses.add(item.changeKind);
      childStatuses.set(key, statuses);
      parent = path.posix.dirname(parent);
    }
  }
  for (const [key, statuses] of childStatuses) {
    const folder = items.get(key);
    if (!folder || folder.entryKind !== "folder" || folder.changeKind === "typeChanged" || folder.changeKind === "removed") continue;
    // A summary is informational. Only a real filesystem change can authorize a write.
    folder.summaryOnly = true;
    folder.selected = false;
    folder.status = statuses.has("typeChanged") ? "typeChanged"
      : statuses.has("modified") || (statuses.has("added") && statuses.has("removed")) ? "modified"
      : statuses.has("added") ? "added" : statuses.has("removed") ? "removed" : "same";
    folder.reason = "Folder summary";
  }
}

export function selectedChanges(items: TransferPlanItem[]): TransferPlanItem[] {
  return items.filter((item) => item.selected && !item.summaryOnly && item.changeKind !== "same");
}

function stale(): Error {
  return new Error(localize("Files changed during review. Refresh and review again."));
}

async function checkSnapshot(target: string, mtime: string | null, size: number | null): Promise<void> {
  const stat = await fs.stat(target).catch((error: unknown) => {
    if (error instanceof Error && "code" in error && (error.code === "ENOENT" || error.code === "ENOTDIR")) return null;
    throw error;
  });
  if (!stat && mtime === null) return;
  if (!stat || stat.mtime.toISOString() !== mtime || (size === null ? !stat.isDirectory() : !stat.isFile() || stat.size !== size)) throw stale();
}

export async function validateTransfer(items: TransferPlanItem[], workspace: string, central: string, promote: boolean): Promise<void> {
  const source = promote ? workspace : central;
  const target = promote ? central : workspace;
  const selected = selectedChanges(items);
  const conflicts = items.filter((item) => item.changeKind === "typeChanged"
    || (item.selected && item.changeKind === "removed" && item.entryKind === "folder"));
  for (const conflict of conflicts) {
    const children = items.filter((item) => item.tool === conflict.tool && item.relativePath.startsWith(conflict.relativePath + "/"));
    if ((!conflict.selected && children.some((item) => item.selected))
      || (conflict.selected && (conflict.entryKind === "file" || conflict.changeKind === "removed") && children.some((item) => !item.summaryOnly && !item.selected))) {
      throw new Error(localize("Review the type conflict and select all required deletions before applying."));
    }
  }
  const approvedDeletes = new Set(selected.filter((item) => item.changeKind === "removed").map((item) => item.dst));
  await mapWithConcurrency(selected, 8, async (item) => {
    if (!isToolType(item.tool) || !isManagedSkillPath(item.relativePath)) throw stale();
    const roots = getSkillRootCandidates(source, item.tool, promote ? "workspace" : "central");
    const destRoot = getWritableSkillRoot(target, item.tool, promote ? "central" : "workspace");
    if (!roots.some((root) => path.join(root, item.relativePath) === item.src)
        || path.join(destRoot, item.relativePath) !== item.dst) throw stale();
    await Promise.all([assertContainedPath(source, item.src), assertContainedPath(target, item.dst)]);
    await Promise.all([checkSnapshot(item.src, item.srcMtime, item.srcSize), checkSnapshot(item.dst, item.dstMtime, item.dstSize)]);
    if (item.dstMtime && item.dstSize === null && (item.changeKind === "removed" || item.changeKind === "typeChanged")) {
      for (const name of await fs.readdir(item.dst)) {
        if (!approvedDeletes.has(path.join(item.dst, name))) throw stale();
      }
    }
  });
}

export async function sensitiveFiles(items: TransferPlanItem[]): Promise<string[]> {
  const check = items.filter((item) => item.entryKind === "file" && item.changeKind !== "removed" && isEditableTextFile(item.relativePath));
  const results = await mapWithConcurrency(check, 6, async (item) =>
    scanSensitiveContent(await fs.readFile(item.src, "utf8")).length ? item.key : null);
  return results.filter((key): key is string => key !== null);
}

// Never recursively copy or delete a directory from a review row. A newly
// created or deselected child must survive even if its parent was selected.
export async function writeTransferItem(item: TransferPlanItem): Promise<void> {
  if (item.changeKind === "removed") {
    if (item.entryKind === "folder") await fs.rmdir(item.dst);
    else await fs.unlink(item.dst);
    return;
  }
  const dir = path.dirname(item.dst);
  await fs.mkdir(dir, { recursive: true });
  if (item.changeKind === "added") {
    if (item.entryKind === "folder") await fs.mkdir(item.dst);
    else await fs.copyFile(item.src, item.dst, constants.COPYFILE_EXCL);
    return;
  }
  const temp = path.join(dir, ".skillbridge-" + randomUUID());
  if (item.entryKind === "folder") {
    await fs.rename(item.dst, temp);
    try {
      await fs.mkdir(item.dst);
    } catch (error) {
      await fs.rename(temp, item.dst);
      throw error;
    }
    await fs.unlink(temp);
    return;
  }
  await fs.copyFile(item.src, temp, constants.COPYFILE_EXCL);
  try {
    if (item.changeKind === "typeChanged") await fs.rmdir(item.dst);
    await fs.rename(temp, item.dst);
  } finally {
    await fs.rm(temp, { force: true });
  }
}
