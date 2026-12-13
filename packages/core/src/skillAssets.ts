import { promises as fs } from "node:fs";
import path from "node:path";
import os from "node:os";
import { GLOBAL_IGNORED_DIR_NAMES, SENSITIVE_RULES, TOOL_PATHS } from "./constants";
import { collectFiles, existsPath, isEditableTextFile, normalizeRelativePath, readIfExists, resolveSkillPath, toSkillFolderRelativePath } from "./shared";
import type { SensitiveWarning, SkillAsset, SkillAssetInventory, SkillAssetWarning, SkillFile, SkillSource, ToolType } from "./types";

export async function listWorkspaceSkillAssets(workspacePath: string): Promise<SkillAsset[]> {
  return collectSkillAssets(workspacePath, "workspace");
}

export async function listCentralSkillAssets(centralRepoPath: string): Promise<SkillAsset[]> {
  return collectSkillAssets(centralRepoPath, "central");
}

export async function buildSkillAssetInventory(workspacePath: string, centralRepoPath: string): Promise<SkillAssetInventory> {
  const [workspace, central] = await Promise.all([
    listWorkspaceSkillAssets(workspacePath),
    listCentralSkillAssets(centralRepoPath)
  ]);
  addCrossInventoryWarnings(workspace, central);
  return { workspace, central };
}

async function collectSkillAssets(basePath: string, source: SkillSource): Promise<SkillAsset[]> {
  const assets: SkillAsset[] = [];
  const isGlobalWorkspace = source === "workspace" && path.resolve(basePath) === path.resolve(os.homedir());

  for (const tool of Object.keys(TOOL_PATHS) as ToolType[]) {
    const rootName = source === "workspace" ? TOOL_PATHS[tool].workspace : TOOL_PATHS[tool].central;
    const root = path.join(basePath, rootName);
    if (!(await existsPath(root))) continue;

    const files = await collectFiles(root, {
      containmentRoot: basePath,
      skipDirNames: isGlobalWorkspace ? GLOBAL_IGNORED_DIR_NAMES : undefined
    });
    const byFolder = new Map<string, string[]>();
    for (const relativePath of files) {
      const folder = toSkillFolderRelativePath(relativePath);
      if (!folder) continue;
      const bucket = byFolder.get(folder) ?? [];
      bucket.push(normalizeRelativePath(relativePath));
      byFolder.set(folder, bucket);
    }

    for (const [folder, folderFiles] of byFolder.entries()) {
      assets.push(await buildSkillAsset(basePath, source, tool, folder, folderFiles));
    }
  }

  addDuplicateNameWarnings(assets);
  return assets.sort((a, b) => (
    a.tool.localeCompare(b.tool) || a.rootRelativePath.localeCompare(b.rootRelativePath)
  ));
}

async function buildSkillAsset(
  basePath: string,
  source: SkillSource,
  tool: ToolType,
  rootRelativePath: string,
  relativePaths: string[]
): Promise<SkillAsset> {
  let totalBytes = 0;
  let latestMtime = 0;
  const files: SkillFile[] = [];
  const warnings: SkillAssetWarning[] = [];
  const sorted = [...relativePaths].sort((a, b) => a.localeCompare(b));
  const known = new Set(sorted.map((rel) => normalizeRelativePath(rel).toLowerCase()));
  const hasManifest = known.has(`${rootRelativePath.toLowerCase()}/skill.md`);

  if (!hasManifest) {
    warnings.push({
      code: "missing-skill-md",
      severity: "danger",
      message: "SKILL.md가 없어 Skill Bridge 전송 대상에서 제외될 수 있습니다.",
      relativePath: rootRelativePath
    });
  }

  for (const relativePath of sorted) {
    const absolutePath = resolveSkillPath(basePath, tool, relativePath, source);
    const stat = await fs.stat(absolutePath).catch(() => null);
    if (!stat?.isFile()) continue;
    totalBytes += stat.size;
    latestMtime = Math.max(latestMtime, stat.mtimeMs);
    files.push({ tool, relativePath, absolutePath });
    warnings.push(...await analyzeSkillAssetFile(absolutePath, relativePath, rootRelativePath, known));
  }

  return {
    source,
    tool,
    skillName: rootRelativePath.split("/")[1] ?? rootRelativePath,
    rootRelativePath,
    hasManifest,
    fileCount: files.length,
    totalBytes,
    updatedAt: latestMtime > 0 ? new Date(latestMtime).toISOString() : null,
    files,
    warnings: dedupeAssetWarnings(warnings)
  };
}

async function analyzeSkillAssetFile(
  absolutePath: string,
  relativePath: string,
  rootRelativePath: string,
  known: ReadonlySet<string>
): Promise<SkillAssetWarning[]> {
  const warnings: SkillAssetWarning[] = [];
  const normalized = normalizeRelativePath(relativePath);
  const ext = path.extname(normalized).toLowerCase();

  if (isScriptLikePath(normalized)) {
    warnings.push({
      code: "script-file",
      severity: "warning",
      message: "실행 스크립트가 포함되어 전송 전 의도 확인이 필요합니다.",
      relativePath: normalized
    });
  }

  if (!isEditableTextFile(normalized)) return warnings;

  const text = await readIfExists(absolutePath);
  if (text === undefined) return warnings;

  if (scanSensitiveContent(text).length > 0) {
    warnings.push({
      code: "sensitive-content",
      severity: "danger",
      message: "민감정보로 보일 수 있는 문자열이 포함되어 있습니다.",
      relativePath: normalized
    });
  }
  if (containsWorkspaceSpecificPath(text)) {
    warnings.push({
      code: "workspace-specific-path",
      severity: "warning",
      message: "로컬 절대경로로 보이는 문자열이 포함되어 다른 workspace에서 깨질 수 있습니다.",
      relativePath: normalized
    });
  }
  if (ext === ".md") {
    warnings.push(...findBrokenMarkdownReferenceWarnings(text, normalized, rootRelativePath, known));
  }

  return warnings;
}

function findBrokenMarkdownReferenceWarnings(
  text: string,
  fileRelativePath: string,
  rootRelativePath: string,
  known: ReadonlySet<string>
): SkillAssetWarning[] {
  const warnings: SkillAssetWarning[] = [];
  const parent = path.posix.dirname(fileRelativePath);
  const regex = /\[[^\]]+\]\(([^)]+)\)/g;
  let match = regex.exec(text);
  while (match) {
    const raw = (match[1] ?? "").trim().replace(/^['"]|['"]$/g, "");
    const target = raw.split("#")[0]?.trim() ?? "";
    if (target && !/^(https?:|mailto:|#|data:)/i.test(target) && !target.includes("://")) {
      const normalizedTarget = normalizeRelativePath(path.posix.normalize(path.posix.join(parent, target)));
      if (normalizedTarget.startsWith(`${rootRelativePath}/`) && !known.has(normalizedTarget.toLowerCase())) {
        warnings.push({
          code: "broken-reference",
          severity: "warning",
          message: `상대 링크 대상이 스킬 폴더 안에 없습니다: ${target}`,
          relativePath: fileRelativePath
        });
      }
    }
    match = regex.exec(text);
  }
  return warnings;
}

function addDuplicateNameWarnings(assets: SkillAsset[]): void {
  const byName = new Map<string, SkillAsset[]>();
  for (const asset of assets) {
    const key = asset.skillName.toLowerCase();
    const bucket = byName.get(key) ?? [];
    bucket.push(asset);
    byName.set(key, bucket);
  }
  for (const bucket of byName.values()) {
    const tools = [...new Set(bucket.map((asset) => asset.tool))];
    if (tools.length < 2) continue;
    for (const asset of bucket) {
      asset.warnings = dedupeAssetWarnings([
        ...asset.warnings,
        {
          code: "duplicate-name",
          severity: "info",
          message: `같은 이름의 스킬이 여러 에이전트에 있습니다: ${tools.join(", ")}`,
          relativePath: asset.rootRelativePath
        }
      ]);
    }
  }
}

function addCrossInventoryWarnings(workspace: SkillAsset[], central: SkillAsset[]): void {
  const centralByKey = new Map(central.map((asset) => [`${asset.tool}:${asset.rootRelativePath}`, asset] as const));
  const workspaceByKey = new Map(workspace.map((asset) => [`${asset.tool}:${asset.rootRelativePath}`, asset] as const));
  for (const asset of workspace) {
    addTargetNewerWarning(asset, centralByKey.get(`${asset.tool}:${asset.rootRelativePath}`), "central");
  }
  for (const asset of central) {
    addTargetNewerWarning(asset, workspaceByKey.get(`${asset.tool}:${asset.rootRelativePath}`), "workspace");
  }
}

function addTargetNewerWarning(asset: SkillAsset, counterpart: SkillAsset | undefined, counterpartLabel: SkillSource): void {
  if (!asset.updatedAt || !counterpart?.updatedAt) return;
  const assetTime = Date.parse(asset.updatedAt);
  const counterpartTime = Date.parse(counterpart.updatedAt);
  if (!Number.isFinite(assetTime) || !Number.isFinite(counterpartTime)) return;
  if (counterpartTime <= assetTime) return;
  asset.warnings = dedupeAssetWarnings([
    ...asset.warnings,
    {
      code: "target-newer",
      severity: "warning",
      message: `반대편 ${counterpartLabel} 스킬이 더 최신입니다.`,
      relativePath: asset.rootRelativePath
    }
  ]);
}

export function dedupeAssetWarnings(warnings: SkillAssetWarning[]): SkillAssetWarning[] {
  const unique = new Map<string, SkillAssetWarning>();
  for (const warning of warnings) {
    unique.set(`${warning.code}:${warning.relativePath ?? ""}:${warning.message}`, warning);
  }
  return [...unique.values()];
}

function isScriptLikePath(relativePath: string): boolean {
  return /\.(ps1|bat|cmd|sh|bash|zsh|fish|js|mjs|cjs|ts|tsx|py|rb|pl)$/i.test(relativePath);
}

export function containsWorkspaceSpecificPath(text: string): boolean {
  return /(?:[A-Za-z]:[\\/][^ \n\r\t]+|\/(?:Users|home|Volumes)\/[^ \n\r\t]+)/.test(text);
}

export function scanSensitiveContent(text: string): SensitiveWarning[] {
  const warnings: SensitiveWarning[] = [];
  for (const rule of SENSITIVE_RULES) {
    rule.regex.lastIndex = 0;
    if (rule.regex.test(text)) warnings.push({ rule: rule.rule, description: rule.description });
  }
  return warnings;
}
