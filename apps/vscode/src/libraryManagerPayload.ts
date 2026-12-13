import { promises as fs } from "node:fs";
import type { Stats } from "node:fs";
import path from "node:path";
import type { SkillFile, ToolType } from "./types";
import {
  enforceSkillMdInventory,
  isManagedSkillPath,
  isToolType,
  mapWithConcurrency,
  normalizeRel
} from "./extensionSupport";
import {
  getSkillInnerPath,
  getTopSkillFolder,
  summarizeGroupTargets
} from "./extensionGroupTools";
import {
  getSkillRootCandidates
} from "./skillPaths";
import type { SkillTreeProvider } from "./views/skillTreeProvider";
import type {
  LibraryEntry,
  LibraryPayload,
  LibrarySideView,
  LibraryStatus,
  TreeSide,
  LibraryManagerStateShape
} from "./libraryManagerTypes";

type TranslationFn = (message: string, ...args: Array<string | number | boolean>) => string;

export type LibraryPayloadBuilderDeps = {
  state: LibraryManagerStateShape;
  tr: TranslationFn;
  output: { appendLine: (value: string) => void };
  workspaceProvider: SkillTreeProvider;
  centralProvider: SkillTreeProvider;
  scanSkills: (basePath: string, side: TreeSide, agents: ToolType[]) => Promise<SkillFile[]>;
  getSkillFolderRelativePath: (relativePath: string) => string | null;
  isSameFileContent: (src: string, dst: string, srcSize: number, dstSize: number) => Promise<boolean>;
};

function splitLibraryKey(key: string): { tool: ToolType; relativePath: string } | null {
  const idx = key.indexOf(":");
  if (idx <= 0) return null;
  const toolRaw = key.slice(0, idx);
  const relativePath = key.slice(idx + 1);
  if (!isToolType(toolRaw)) return null;
  return { tool: toolRaw, relativePath };
}

function entryMatchesTarget(tool: ToolType, relativePath: string, target: { tool: ToolType; kind: "file" | "folder"; relativePath: string }): boolean {
  if (target.tool !== tool) return false;
  if (target.kind === "file") return target.relativePath === relativePath;
  return relativePath === target.relativePath || relativePath.startsWith(`${target.relativePath}/`);
}

function isoOrNull(value: number): string | null {
  return Number.isFinite(value) && value > 0 ? new Date(value).toISOString() : null;
}

export function createLibraryPayloadBuilder(deps: LibraryPayloadBuilderDeps): () => Promise<LibraryPayload> {
  return async (): Promise<LibraryPayload> => {
    const dedupeSkills = (skills: SkillFile[]): SkillFile[] => {
      const dedup = new Map<string, SkillFile>();
      for (const item of skills) {
        if (!item || !isManagedSkillPath(item.relativePath)) continue;
        dedup.set(`${item.tool}:${normalizeRel(item.relativePath)}`, {
          ...item,
          relativePath: normalizeRel(item.relativePath)
        });
      }
      return [...dedup.values()].sort((a, b) => a.tool.localeCompare(b.tool) || a.relativePath.localeCompare(b.relativePath));
    };
    const dedupeValidSkills = (skills: SkillFile[]): SkillFile[] =>
      enforceSkillMdInventory(dedupeSkills(skills)).validFiles;
    const snapshotFromTree = async (side: TreeSide, basePath: string, scanned: SkillFile[]): Promise<SkillFile[]> => {
      const provider = side === "workspace" ? deps.workspaceProvider : deps.centralProvider;
      const known = new Set(scanned.map((file) => `${file.tool}:${normalizeRel(file.relativePath)}`));
      const missing = provider.getAllSelections().filter((item) =>
        isManagedSkillPath(item.relativePath) && !known.has(`${item.tool}:${normalizeRel(item.relativePath)}`)
      );
      const extras = await mapWithConcurrency(missing, 12, async ({ tool, relativePath }) => {
        for (const root of getSkillRootCandidates(basePath, tool, side)) {
          const absolutePath = path.join(root, relativePath);
          if ((await statOf(absolutePath))?.isFile()) return { tool, relativePath, absolutePath };
        }
        return null;
      });
      return dedupeValidSkills([...scanned, ...extras.filter((file): file is SkillFile => file !== null)]);
    };
    const statCache = new Map<string, Promise<Stats | null>>();
    const statOf = (targetPath: string): Promise<Stats | null> => {
      const cached = statCache.get(targetPath);
      if (cached) return cached;
      const pending = fs.stat(targetPath).catch(() => null);
      statCache.set(targetPath, pending);
      return pending;
    };
    let [workspaceSkills, centralSkills] = await Promise.all([
      snapshotFromTree("workspace", deps.state.workspacePath, deps.state.workspaceSkills),
      snapshotFromTree("central", deps.state.centralRepoPath, deps.state.centralSkills)
    ]);

    if (workspaceSkills.length === 0 || centralSkills.length === 0) {
      const [workspaceScan, centralScan] = await Promise.all([
        workspaceSkills.length === 0 ? deps.scanSkills(deps.state.workspacePath, "workspace", deps.state.agents) : Promise.resolve<SkillFile[]>([]),
        centralSkills.length === 0 ? deps.scanSkills(deps.state.centralRepoPath, "central", deps.state.agents) : Promise.resolve<SkillFile[]>([])
      ]);
      if (workspaceScan.length > 0) {
        workspaceSkills = dedupeValidSkills([...workspaceSkills, ...workspaceScan]);
        deps.state.workspaceSkills = dedupeValidSkills([...deps.state.workspaceSkills, ...workspaceScan]);
      }
      if (centralScan.length > 0) {
        centralSkills = dedupeValidSkills([...centralSkills, ...centralScan]);
        deps.state.centralSkills = dedupeValidSkills([...deps.state.centralSkills, ...centralScan]);
      }
    }

    if (workspaceSkills.length === 0 || centralSkills.length === 0) {
      deps.output.appendLine(`[LibraryManager] payload snapshot warning: workspace=${workspaceSkills.length}, central=${centralSkills.length}, stateWorkspace=${deps.state.workspaceSkills.length}, stateCentral=${deps.state.centralSkills.length}`);
    }

    const workspaceMap = new Map<string, SkillFile>(
      workspaceSkills.map((item) => [`${item.tool}:${item.relativePath}`, item] as const)
    );
    const centralMap = new Map<string, SkillFile>(
      centralSkills.map((item) => [`${item.tool}:${item.relativePath}`, item] as const)
    );
    const allKeys = new Set<string>([...workspaceMap.keys(), ...centralMap.keys()]);
    const comparisons = new Map<string, Promise<boolean>>();
    const compareFiles = async (left: string, right: string): Promise<boolean> => {
      const [a, b] = await Promise.all([statOf(left), statOf(right)]);
      if (!a?.isFile() || !b?.isFile() || a.size !== b.size) return false;
      return deps.isSameFileContent(left, right, a.size, b.size);
    };
    const filesEqual = (key: string, left: string, right: string): Promise<boolean> => {
      const cached = comparisons.get(key);
      if (cached) return cached;
      const pending = compareFiles(left, right);
      comparisons.set(key, pending);
      return pending;
    };
    const isDirectory = async (side: TreeSide, tool: ToolType, relativePath: string): Promise<boolean> => {
      const base = side === "workspace" ? deps.state.workspacePath : deps.state.centralRepoPath;
      for (const root of getSkillRootCandidates(base, tool, side)) {
        const stat = await statOf(path.join(root, relativePath));
        if (stat) return stat.isDirectory();
      }
      return false;
    };

    const buildSide = async (side: TreeSide): Promise<LibrarySideView> => {
      const sideMap = side === "workspace" ? workspaceMap : centralMap;
      const otherMap = side === "workspace" ? centralMap : workspaceMap;
      const sideGroups = deps.state.groups.filter((group) => group.side === side);
      const sideAssetMeta = side === "workspace" ? deps.state.workspaceAssetMeta : deps.state.centralAssetMeta;

      const rows = await mapWithConcurrency([...allKeys], 32, async (key): Promise<LibraryEntry | null> => {
        const parsed = splitLibraryKey(key);
        if (!parsed) return null;
        const { tool, relativePath } = parsed;
        if (!isManagedSkillPath(relativePath)) return null;
        const folder = getTopSkillFolder(deps.getSkillFolderRelativePath, relativePath);
        if (!folder) return null;
        const sideFile = sideMap.get(key);
        const otherFile = otherMap.get(key);
        const folderStat = sideFile
          ? await statOf(path.resolve(sideFile.absolutePath, path.relative(relativePath, folder)))
          : null;
        const assetMeta = sideAssetMeta.get(`${tool}:${folder}`);

        let status: LibraryStatus = "same";
        if (sideFile && !otherFile) {
          const otherMode = side === "workspace" ? "central" : "workspace";
          status = await isDirectory(otherMode, tool, relativePath) ? "typeChanged" : "added";
        } else if (!sideFile && otherFile) {
          status = await isDirectory(side, tool, relativePath) ? "typeChanged" : "removed";
        } else if (sideFile && otherFile) {
          status = await filesEqual(key, sideFile.absolutePath, otherFile.absolutePath) ? "same" : "modified";
        }

        const matchingGroups = sideGroups
          .filter((group) => group.targets.some((target) => entryMatchesTarget(tool, relativePath, target)));
        return {
          key,
          tool,
          relativePath,
          folder,
          innerPath: getSkillInnerPath(normalizeRel, relativePath, folder),
          exists: !!sideFile,
          status,
          createdAt: folderStat ? isoOrNull(folderStat.birthtimeMs || folderStat.ctimeMs) : null,
          updatedAt: assetMeta?.updatedAt ?? (folderStat ? isoOrNull(folderStat.mtimeMs) : null),
          groupIds: matchingGroups.map((group) => group.id),
          groupNames: matchingGroups.map((group) => group.name)
        };
      });

      const entries = rows.filter((entry): entry is LibraryEntry => entry !== null);
      entries.sort((a, b) => a.tool.localeCompare(b.tool) || a.relativePath.localeCompare(b.relativePath));
      const groups = sideGroups
        .map((group) => ({
          id: group.id,
          name: group.name,
          targetSummary: summarizeGroupTargets(deps.tr, group.targets),
          targetCount: group.targets.length,
          tools: [...new Set(group.targets.map((target) => target.tool))].sort((a, b) => a.localeCompare(b))
        }))
        .sort((a, b) => a.name.localeCompare(b.name));
      return { entries, groups };
    };

    const [workspace, central] = await Promise.all([buildSide("workspace"), buildSide("central")]);
    const discoveredTools = [...new Set<ToolType>([
      ...workspaceSkills.map((entry) => entry.tool),
      ...centralSkills.map((entry) => entry.tool),
      ...workspace.entries.map((entry) => entry.tool),
      ...central.entries.map((entry) => entry.tool),
      ...deps.state.groups.flatMap((group) => group.targets.map((target) => target.tool))
    ])].sort((a, b) => a.localeCompare(b));
    const tools = deps.state.agents.filter((tool) => discoveredTools.includes(tool));
    return {
      tools,
      workspace,
      central,
      diagnostics: {
        workspaceMissingSkillFolders: deps.state.workspaceMissingSkillFolders,
        centralMissingSkillFolders: deps.state.centralMissingSkillFolders
      }
    };
  };
}
