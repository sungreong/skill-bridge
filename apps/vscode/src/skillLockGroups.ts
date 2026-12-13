import { promises as fs } from "node:fs";
import { legacySkillsLockPath, skillsLockPath } from "./storagePaths";
import type { SelectionGroup, SkillFile, ToolType } from "./types";

type TreeSide = "workspace" | "central";

type SkillsLockFile = {
  version?: number;
  skills?: Record<string, {
    source?: string;
    sourceType?: string;
    skillPath?: string;
  }>;
};

export async function addNpxGroupsFromSkillLocks(args: {
  workspacePath: string;
  centralRepoPath: string;
  groups: SelectionGroup[];
  workspaceSkills: SkillFile[];
  centralSkills: SkillFile[];
}): Promise<{ groups: SelectionGroup[]; changed: boolean }> {
  let groups = args.groups;
  let changed = false;
  const workspace = await buildNpxGroupsFromLock("workspace", args.workspacePath, args.workspaceSkills, groups);
  groups = workspace.groups;
  changed = changed || workspace.changed;
  const central = await buildNpxGroupsFromLock("central", args.centralRepoPath, args.centralSkills, groups);
  groups = central.groups;
  changed = changed || central.changed;
  return { groups, changed };
}

async function buildNpxGroupsFromLock(
  side: TreeSide,
  basePath: string,
  skills: SkillFile[],
  groups: SelectionGroup[]
): Promise<{ groups: SelectionGroup[]; changed: boolean }> {
  const lock = await loadSkillsLock(basePath);
  if (!lock?.skills) return { groups, changed: false };

  const skillFoldersByName = new Map<string, Array<{ tool: ToolType; relativePath: string }>>();
  for (const file of skills) {
    const folder = skillFolderFromRelativePath(file.relativePath);
    if (!folder) continue;
    const name = folder.split("/")[1];
    if (!name) continue;
    const entries = skillFoldersByName.get(name) ?? [];
    if (!entries.some((entry) => entry.tool === file.tool && entry.relativePath === folder)) {
      entries.push({ tool: file.tool, relativePath: folder });
    }
    skillFoldersByName.set(name, entries);
  }

  const byRepoTool = new Map<string, { repoKey: string; repoUrl: string; tool: ToolType; skillNames: Set<string>; targets: Array<{ kind: "folder"; tool: ToolType; relativePath: string }> }>();
  for (const [skillName, entry] of Object.entries(lock.skills)) {
    if (typeof entry?.source !== "string") continue;
    const repoKey = normalizeRepoKey(entry.source);
    if (!repoKey) continue;
    const installedFolders = skillFoldersByName.get(skillName) ?? [];
    for (const folder of installedFolders) {
      const key = `${repoKey}:${folder.tool}`;
      const bucket = byRepoTool.get(key) ?? {
        repoKey,
        repoUrl: repoUrlFromKey(repoKey),
        tool: folder.tool,
        skillNames: new Set<string>(),
        targets: []
      };
      if (bucket.skillNames.has(skillName)) continue;
      bucket.skillNames.add(skillName);
      bucket.targets.push({ kind: "folder", tool: folder.tool, relativePath: folder.relativePath });
      byRepoTool.set(key, bucket);
    }
  }

  if (byRepoTool.size === 0) return { groups, changed: false };

  const nextGroups = [...groups];
  let changed = false;
  for (const bucket of byRepoTool.values()) {
    bucket.targets.sort((left, right) => left.relativePath.localeCompare(right.relativePath));
    const existingIndex = nextGroups.findIndex((group) =>
      group.side === side
      && group.meta?.source === "npx"
      && group.meta.repoKey === bucket.repoKey
      && (group.meta.tool === bucket.tool || group.targets.some((target) => target.tool === bucket.tool))
    );
    const now = new Date().toISOString();
    const nextGroup: SelectionGroup = {
      ...(existingIndex >= 0 ? nextGroups[existingIndex] as SelectionGroup : {
        id: uniqueGroupId(nextGroups, `${side}-npx-${bucket.tool}-${slugifyGroupId(bucket.repoKey)}`),
        name: bucket.repoKey,
        description: `Installed from ${bucket.repoUrl}`,
        side
      }),
      targets: bucket.targets,
      meta: {
        ...(existingIndex >= 0 ? nextGroups[existingIndex]?.meta : undefined),
        source: "npx",
        tool: bucket.tool,
        repoKey: bucket.repoKey,
        repoUrl: bucket.repoUrl,
        lastInstalledAt: existingIndex >= 0 ? nextGroups[existingIndex]?.meta?.lastInstalledAt : now,
        installSkills: [...bucket.skillNames].sort((left, right) => left.localeCompare(right))
      }
    };
    if (existingIndex >= 0) {
      if (!selectionGroupsEqual(nextGroups[existingIndex] as SelectionGroup, nextGroup)) {
        nextGroups[existingIndex] = nextGroup;
        changed = true;
      }
    } else {
      nextGroups.push(nextGroup);
      changed = true;
    }
  }
  return { groups: nextGroups, changed };
}

async function loadSkillsLock(basePath: string): Promise<SkillsLockFile | null> {
  for (const target of [skillsLockPath(basePath), legacySkillsLockPath(basePath)]) {
    try {
      const raw = await fs.readFile(target, "utf8");
      const parsed = JSON.parse(raw) as SkillsLockFile;
      if (parsed && typeof parsed === "object") return parsed;
    } catch {
      // Try the next lock location.
    }
  }
  return null;
}

function skillFolderFromRelativePath(relativePath: string): string | null {
  const parts = relativePath.replace(/\\/g, "/").split("/").filter(Boolean);
  if (parts[0] !== "skills" || !parts[1]) return null;
  return `skills/${parts[1]}`;
}

function normalizeRepoKey(source: string): string {
  return source
    .replace(/^https?:\/\/github\.com\//i, "")
    .replace(/\.git$/i, "")
    .replace(/^\/+|\/+$/g, "")
    .trim();
}

function repoUrlFromKey(repoKey: string): string {
  return /^https?:\/\//i.test(repoKey) ? repoKey : `https://github.com/${repoKey}`;
}

function slugifyGroupId(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "skills";
}

function uniqueGroupId(groups: SelectionGroup[], baseId: string): string {
  const used = new Set(groups.map((group) => group.id));
  if (!used.has(baseId)) return baseId;
  let index = 2;
  while (used.has(`${baseId}-${index}`)) index += 1;
  return `${baseId}-${index}`;
}

function selectionGroupsEqual(left: SelectionGroup, right: SelectionGroup): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}
