import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { compareWorkspaceCentralOverview, getGitDiagnostics, isSameFileContent, replaceSkillFolder, syncCentralRepo } from "../src/vendor/core";
import { createTransferManager } from "../src/extensionTransferManager";
import { createDiagnosticsTools } from "../src/extensionDiagnostics";
import { scanSkillFiles } from "../src/skillScanner";
import { sensitiveFiles } from "../src/transferOperations";
import type { DiagnosticCollection } from "vscode";

async function verify(root: string): Promise<void> {
  const workspace = path.join(root, "workspace");
  const central = path.join(root, "central");
  const source = path.join(workspace, ".codex", "skills", "demo");
  const target = path.join(central, "codex", "skills", "demo");
  const write = async (dir: string, name: string, value: string): Promise<void> => {
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dir, name), value);
  };
  await write(source, "SKILL.md", "new\n");
  await write(target, "SKILL.md", "old\n");
  await write(source, "a,b.txt", "contact@example.org");
  await write(target, "extra.txt", "preserve");
  await write(source, "same.txt", "same");
  await write(target, "same.txt", "same");

  const manager = createTransferManager({
    tr: (message) => message,
    getUiLanguage: () => "en",
    applyPanelBranding: () => {},
    handleError: async (error) => { throw error; },
    toUserError: String,
    getWorkspacePath: () => workspace,
    getCentralRepoPath: () => central,
    getGroups: () => [],
    uniqueSelections: (items) => items,
    isSameFileContent,
    openTransferDiff: async () => {},
    updateCentralSkillHistory: async () => {}
  });
  const build = (side: "workspace" | "central" = "workspace", relativePath = "skills/demo") =>
    manager.buildTransferPlan(side, [], { scopeHints: [{ tool: "codex", relativePath, kind: "folder" }] });
  await assert.rejects(build("workspace", "skills/../../escape"));
  const plan = await build();
  const folder = plan.items.find((item) => item.entryKind === "folder");
  assert(folder?.summaryOnly);
  folder.selected = true;
  const manifest = plan.items.find((item) => item.relativePath.endsWith("SKILL.md"));
  assert(manifest);
  manifest.selected = false;
  assert.deepEqual(await sensitiveFiles(plan.items.filter((item) => item.selected)), ["codex:skills/demo/a,b.txt"]);
  const applied = await manager.applyTransferPlan(plan.items, workspace);
  assert.equal(applied.copied, 1);
  assert.equal(await fs.readFile(path.join(target, "SKILL.md"), "utf8"), "old\n");
  assert.equal(await fs.readFile(path.join(target, "extra.txt"), "utf8"), "preserve");
  assert.equal(await fs.readFile(path.join(target, "a,b.txt"), "utf8"), "contact@example.org");
  const stale = await build("central");
  await write(source, "SKILL.md", "edited after review");
  await assert.rejects(manager.applyTransferPlan(stale.items, null));
  assert.equal(await fs.readFile(path.join(source, "SKILL.md"), "utf8"), "edited after review");
  const reverse = await build("central");
  assert.equal((await manager.applyTransferPlan(reverse.items, null)).copied, 2);
  const noChange = await build();
  assert(noChange.items.every((item) => item.status === "same"));
  await write(target, "later.txt", "added while reviewing");
  const onlyRemoval = await build();
  assert.equal(onlyRemoval.items.filter((item) => item.changeKind === "removed").length, 1);
  assert.equal(onlyRemoval.items.find((item) => item.entryKind === "folder")?.changeKind, "same");
  await write(source, "SKILL.md", "old\r\n");
  const overview = await compareWorkspaceCentralOverview(workspace, central);
  assert.equal(overview.changedCount, 0);
  assert.equal(overview.onlyCentralCount, 1);
  await write(source, "SKILL.md", "new\n");
  const changed = await compareWorkspaceCentralOverview(workspace, central);
  const stats = changed.items.find((item) => item.relativePath.endsWith("SKILL.md"));
  assert.equal(stats?.addedLines, 1);
  assert.equal(stats?.removedLines, 1);

  const left = path.join(source, "big.bin");
  const right = path.join(target, "big.bin");
  const bytes = Buffer.alloc(300001, 1);
  await fs.writeFile(left, bytes);
  await fs.writeFile(right, bytes);
  assert(await isSameFileContent(left, right, bytes.length, bytes.length));
  bytes[bytes.length - 1] = 2;
  await fs.writeFile(right, bytes);
  assert.equal(await isSameFileContent(left, right, bytes.length, bytes.length), false);

  const external = path.join(root, "external");
  await write(external, "SKILL.md", "outside");
  await fs.symlink(external, path.join(source, "escape"), process.platform === "win32" ? "junction" : "dir");
  await assert.rejects(build("workspace", "skills/demo/escape"));
  assert.equal(await fs.readFile(path.join(external, "SKILL.md"), "utf8"), "outside");

  const a = path.join(workspace, ".codex", "skills", "identical");
  const b = path.join(central, "codex", "skills", "identical");
  for (const dir of [a, b]) {
    await write(dir, "SKILL.md", "ok");
    await fs.utimes(path.join(dir, "SKILL.md"), 1600000000, 1600000000);
  }
  let comparisons = 0;
  const diagnostics = createDiagnosticsTools({
    tr: (message) => message,
    state: { workspacePath: workspace, workspaceSkills: [], workspaceAssetMeta: new Map() },
    skillDiagnostics: {} as DiagnosticCollection,
    isSameFileContent: async (...args) => { comparisons++; return isSameFileContent(...args); }
  });
  const files = async (dir: string, side: "workspace" | "central") =>
    (await scanSkillFiles(dir, side, ["codex"])).filter((file) => file.relativePath === "skills/identical/SKILL.md");
  const result = await diagnostics.buildTreeAssetMeta({
    workspacePath: workspace, centralRepoPath: central,
    workspaceSkills: await files(workspace, "workspace"), centralSkills: await files(central, "central"),
    workspaceMissingSkillFolders: [], centralMissingSkillFolders: []
  });
  assert.equal(comparisons, 1);
  assert.equal(result.central.get("codex:skills/identical")?.status, "same");
  assert.equal(result.workspace.get("codex:skills/identical")?.status, "same");

  await write(source, "conflict", "incoming");
  const nested = path.join(target, "conflict", "sub");
  await write(nested, "keep.txt", "keep");
  const conflict = await build("workspace", "skills/demo/conflict");
  assert.equal(conflict.items[0]?.changeKind, "typeChanged");
  await assert.rejects(manager.applyTransferPlan(conflict.items, workspace));
  assert.equal(await fs.readFile(path.join(nested, "keep.txt"), "utf8"), "keep");
  for (const item of conflict.items) item.selected = true;
  await write(nested, "surprise.txt", "unreviewed");
  await assert.rejects(manager.applyTransferPlan(conflict.items, workspace));
  assert.equal(await fs.readFile(path.join(nested, "keep.txt"), "utf8"), "keep");
  const reviewed = await build("workspace", "skills/demo/conflict");
  for (const item of reviewed.items) item.selected = true;
  assert.equal((await manager.applyTransferPlan(reviewed.items, workspace)).copied, 1);
  assert.equal(await fs.readFile(path.join(target, "conflict"), "utf8"), "incoming");

  const replacement = path.join(central, "cursor", "skills", "safe");
  await write(replacement, "SKILL.md", "original");
  const incomplete = path.join(workspace, "incomplete");
  await write(incomplete, "notes.md", "no manifest");
  await assert.rejects(replaceSkillFolder(incomplete, replacement, central, true));
  await assert.rejects(replaceSkillFolder(a, replacement, central, false));
  assert.equal(await fs.readFile(path.join(replacement, "SKILL.md"), "utf8"), "original");
  await replaceSkillFolder(a, replacement, central, true);
  assert.equal(await fs.readFile(path.join(replacement, "SKILL.md"), "utf8"), "ok");
  assert.deepEqual(await fs.readdir(path.dirname(replacement)), ["safe"]);

  const repo = path.join(root, "git");
  await fs.mkdir(repo);
  const git = async (...args: string[]) => promisify(execFile)("git", args, { cwd: repo });
  await git("init");
  await git("config", "user.name", "Skill Bridge Test");
  await git("config", "user.email", "test@example.invalid");
  await git("config", "commit.gpgsign", "false");
  await git("config", "core.hooksPath", path.join(root, "empty-hooks"));
  const name = "한글 name.txt";
  await write(repo, name, "before");
  assert.deepEqual((await getGitDiagnostics(repo)).changedFiles, [name]);
  const commit = await syncCentralRepo({ centralRepoPath: repo, commitMessage: "initial" });
  assert.equal(commit.pushed, false);
  await write(repo, name, "after");
  assert.deepEqual((await getGitDiagnostics(repo)).changedFiles, [name]);
  await write(repo, name, "before");
  await git("mv", name, "renamed file.txt");
  assert.deepEqual((await getGitDiagnostics(repo)).changedFiles, ["renamed file.txt"]);
}

async function main(): Promise<void> {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "skill-bridge-transfer-"));
  try {
    await verify(root);
    console.log("Transfer, containment, comparison, diagnostics and local Git checks passed.");
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
}

void main();
