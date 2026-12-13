import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { createAgentCopyTools } from "../src/extensionAgentCopy";
import {
  buildGroupTargetsFromNodes,
  dedupeGroupTargets,
  exists,
  extractGroupId,
  isManagedSkillPath
} from "../src/extensionSupport";
import { getSkillRoot, getWritableSkillRoot } from "../src/skillPaths";
import type { SelectionGroup, SkillTreeNode, ToolType } from "../src/types";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

async function writeSkill(root: string, name: string, body: string): Promise<void> {
  const dir = path.join(root, "skills", name);
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, "SKILL.md"), body, "utf8");
}

async function fileExists(target: string): Promise<boolean> {
  try {
    await fs.access(target);
    return true;
  } catch {
    return false;
  }
}

function skillNode(tool: ToolType, relativePath: string): SkillTreeNode {
  return {
    key: `${tool}:${relativePath}`,
    kind: "folder",
    tool,
    relativePath,
    label: relativePath,
    children: []
  };
}

async function main(): Promise<void> {
  const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), "skill-bridge-agent-copy-"));
  const workspacePath = path.join(tempRoot, "workspace");
  const centralRepoPath = path.join(tempRoot, "central");
  const persisted: { groups: SelectionGroup[] } = { groups: [] };

  try {
    await writeSkill(path.join(workspacePath, ".claude"), "copy-smoke-skill", "# Copy Smoke\nworkspace claude skill\n");
    await writeSkill(path.join(workspacePath, ".claude"), "copy-smoke-skill-b", "# Copy Smoke B\nworkspace claude skill b\n");
    await writeSkill(path.join(centralRepoPath, "claude"), "copy-smoke-central", "# Copy Smoke Central\ncentral claude skill\n");

    const workspaceGroup: SelectionGroup = {
      id: "ws-group-1",
      name: "copy-smoke-group",
      side: "workspace",
      targets: [{ kind: "folder", tool: "claude", relativePath: "skills/copy-smoke-skill" }]
    };
    const workspaceGroupB: SelectionGroup = {
      id: "ws-group-2",
      name: "copy-smoke-group-b",
      side: "workspace",
      targets: [{ kind: "folder", tool: "claude", relativePath: "skills/copy-smoke-skill-b" }]
    };
    const centralGroup: SelectionGroup = {
      id: "central-group-1",
      name: "copy-smoke-central-group",
      side: "central",
      targets: [{ kind: "folder", tool: "claude", relativePath: "skills/copy-smoke-central" }]
    };
    persisted.groups = [workspaceGroup, workspaceGroupB, centralGroup];

    const tools = createAgentCopyTools({
      tr: (message, ...args) => String(message).replace(/\{(\d+)\}/g, (_, index) => String(args[Number(index)] ?? "")),
      toUserError: (error) => error instanceof Error ? error.message : String(error),
      handleError: async (error) => {
        throw error instanceof Error ? error : new Error(String(error));
      },
      workspacePath: () => workspacePath,
      centralRepoPath: () => centralRepoPath,
      agents: () => ["claude", "codex", "cursor"],
      groups: () => persisted.groups,
      refresh: async () => undefined,
      pickWizardSide: async () => "workspace",
      pickWizardAsset: async () => undefined,
      getWizardAssetPicks: (side) => side === "workspace"
        ? [{
          tool: "claude",
          rootRelativePath: "skills/copy-smoke-skill",
          skillName: "copy-smoke-skill",
          status: "same",
          warnings: [],
          fileCount: 1,
          updatedAt: null
        }]
        : [{
          tool: "claude",
          rootRelativePath: "skills/copy-smoke-central",
          skillName: "copy-smoke-central",
          status: "same",
          warnings: [],
          fileCount: 1,
          updatedAt: null
        }],
      dedupeWizardAssets: (assets) => assets,
      getSelectedNodes: () => [],
      buildGroupTargetsFromNodes,
      resolveGroup: (node) => {
        const id = extractGroupId(node);
        return persisted.groups.find((group) => group.id === id);
      },
      getGroupTool: (group) => group.targets[0]?.tool ?? null,
      dedupeGroupTargets,
      isManagedSkillPath,
      getSkillRoot,
      getWritableSkillRoot,
      exists,
      persistGroups: async (next) => {
        persisted.groups = next;
      },
      groupsEquivalent: (left, right) => JSON.stringify(left.targets) === JSON.stringify(right.targets)
        && left.name === right.name
        && left.side === right.side
    });

    assert(extractGroupId({ kind: "skillGroup", groupId: "ws-group-1", tool: "claude", relativePath: "", label: "g" }) === "ws-group-1", "skillGroup groupId should resolve");
    assert(extractGroupId({ node: { kind: "skillGroup", groupId: "ws-group-1", tool: "claude", relativePath: "", label: "g" } }) === "ws-group-1", "wrapped skillGroup TreeItem should resolve");
    assert(extractGroupId({ id: "ws-group-1", kind: "group", side: "workspace", label: "g", count: 1 }) === "ws-group-1", "GroupTreeNode id should resolve");

    await tools.runGroupAgentCopyWizard("workspace", { id: "ws-group-1", kind: "group", side: "workspace", label: workspaceGroup.name, count: 1, tool: "claude" });
    const workspaceCopied = path.join(workspacePath, ".cursor", "skills", "copy-smoke-skill", "SKILL.md");
    const workspaceSource = path.join(workspacePath, ".claude", "skills", "copy-smoke-skill", "SKILL.md");
    assert(await fileExists(workspaceCopied), `workspace group copy missing ${workspaceCopied}`);
    assert(await fileExists(workspaceSource), "workspace source skill was removed; copy must keep the original");
    assert(
      persisted.groups.some((group) => group.side === "workspace" && group.targets.some((target) => target.tool === "cursor" && target.relativePath === "skills/copy-smoke-skill")),
      "workspace mirror group for cursor was not persisted"
    );

    await tools.runGroupAgentCopyWizard("central", { id: "central-group-1", kind: "group", side: "central", label: centralGroup.name, count: 1, tool: "claude" });
    const centralCopied = path.join(centralRepoPath, "cursor", "skills", "copy-smoke-central", "SKILL.md");
    const centralSource = path.join(centralRepoPath, "claude", "skills", "copy-smoke-central", "SKILL.md");
    assert(await fileExists(centralCopied), `central group copy missing ${centralCopied}`);
    assert(await fileExists(centralSource), "central source skill was removed; copy must keep the original");

    process.env.SKILL_BRIDGE_SMOKE_COPY_DEST = "workspace";
    await tools.runGroupAgentCopyWizard("central", { id: "central-group-1", kind: "group", side: "central", label: centralGroup.name, count: 1, tool: "claude" });
    delete process.env.SKILL_BRIDGE_SMOKE_COPY_DEST;
    const workspaceFromCentral = path.join(workspacePath, ".cursor", "skills", "copy-smoke-central", "SKILL.md");
    assert(await fileExists(workspaceFromCentral), `central → workspace group copy missing ${workspaceFromCentral}`);
    assert(await fileExists(centralSource), "central source skill was removed during central → workspace copy");
    assert(
      persisted.groups.some((group) =>
        group.side === "workspace"
        && group.targets.some((target) => target.tool === "cursor" && target.relativePath === "skills/copy-smoke-central")
      ),
      "workspace group for cursor was not persisted after central → workspace copy"
    );

    await tools.runAgentCopyWizard("workspace", skillNode("claude", "skills/copy-smoke-skill"));
    assert(await fileExists(workspaceCopied), "skill copy did not land in cursor workspace agent");

    const beforeBatch = persisted.groups.length;
    await tools.copyGroupsToAgents([workspaceGroup, workspaceGroupB]);
    assert(await fileExists(path.join(workspacePath, ".cursor", "skills", "copy-smoke-skill-b", "SKILL.md")), "batch group copy missing second skill");
    assert(persisted.groups.length >= beforeBatch, "batch copy should keep or add groups");

    await tools.runGroupAgentCopyWizard("workspace", {
      node: {
        kind: "skillGroup",
        groupId: "ws-group-1",
        tool: "claude",
        relativePath: "",
        label: "copy-smoke-group",
        children: []
      }
    } as never);

    console.log("smoke-agent-copy: OK");
    console.log(`  workspace copy: ${workspaceCopied}`);
    console.log(`  central copy: ${centralCopied}`);
    console.log(`  central→workspace copy: ${workspaceFromCentral}`);
  } finally {
    await fs.rm(tempRoot, { recursive: true, force: true });
  }
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
