import { replaceSkillFolder } from "./vendor/core";
import path from "node:path";
import * as vscode from "vscode";
import type { GroupTarget, GroupTreeNode, SelectionGroup, SkillTreeNode, ToolType } from "./types";
import type { WizardAssetPick } from "./extensionAddMoveWizard";

type TreeSide = "workspace" | "central";
type TranslationFn = (message: string, ...args: Array<string | number | boolean>) => string;

type AgentCopyDeps = {
  tr: TranslationFn;
  toUserError: (error: unknown) => string;
  handleError: (error: unknown) => Promise<void>;
  workspacePath: () => string;
  centralRepoPath: () => string;
  agents: () => ToolType[];
  groups: () => SelectionGroup[];
  refresh: () => Promise<void>;
  pickWizardSide: (title: string) => Promise<TreeSide | undefined>;
  pickWizardAsset: (side: TreeSide, title: string) => Promise<WizardAssetPick | undefined>;
  getWizardAssetPicks: (side: TreeSide) => WizardAssetPick[];
  dedupeWizardAssets: (assets: WizardAssetPick[]) => WizardAssetPick[];
  getSelectedNodes: (side: TreeSide) => SkillTreeNode[];
  buildGroupTargetsFromNodes: (nodes: SkillTreeNode[]) => GroupTarget[];
  resolveGroup: (node?: unknown) => SelectionGroup | undefined;
  getGroupTool: (group: SelectionGroup) => ToolType | null;
  dedupeGroupTargets: (targets: GroupTarget[]) => GroupTarget[];
  isManagedSkillPath: (relativePath: string) => boolean;
  getSkillRoot: (basePath: string, tool: ToolType, mode: TreeSide, relativePath?: string) => Promise<string>;
  getWritableSkillRoot: (basePath: string, tool: ToolType, mode: TreeSide) => string;
  exists: (targetPath: string) => Promise<boolean>;
  persistGroups: (
    next: SelectionGroup[],
    selectedGroupId: string | null,
    options?: { skipExistenceValidation?: boolean }
  ) => Promise<void>;
  groupsEquivalent: (left: SelectionGroup, right: SelectionGroup) => boolean;
};

type AgentTargetPick = {
  value: "all" | ToolType;
  agents: ToolType[];
  targetSide: TreeSide;
};

type PreparedGroupCopy = {
  group: SelectionGroup;
  side: TreeSide;
  targetSide: TreeSide;
  sourceTool: ToolType;
  validTargets: Array<{ target: GroupTarget; sourceAbs: string }>;
  skippedCount: number;
  selectedTargetAgents: ToolType[];
  copyItems: Array<{
    tool: ToolType;
    relativePath: string;
    sourceAbs: string;
    targetAbs: string;
    exists: boolean;
  }>;
};

export function createAgentCopyTools(deps: AgentCopyDeps): {
  runAgentCopyWizard: (forcedSide?: TreeSide, sourceNode?: SkillTreeNode) => Promise<void>;
  runGroupAgentCopyWizard: (forcedSide?: TreeSide, groupNode?: GroupTreeNode) => Promise<void>;
  copyGroupsToAgents: (groups: SelectionGroup[]) => Promise<void>;
} {
  const resolveAgentCopyAssets = async (side: TreeSide, sourceNode?: SkillTreeNode): Promise<WizardAssetPick[] | undefined> => {
    const assetPicks = deps.getWizardAssetPicks(side);
    const assetsByTarget = new Map(assetPicks.map((asset) => [`${asset.tool}:${asset.rootRelativePath}`, asset]));
    const selectedNodes = deps.getSelectedNodes(side).filter((node) => node.kind === "file" || node.kind === "folder");
    const selectedIncludesSource = !!sourceNode && selectedNodes.some((node) => node.key === sourceNode.key);
    const candidateNodes = selectedNodes.length > 1 && (!sourceNode || selectedIncludesSource)
      ? selectedNodes
      : sourceNode
        ? [sourceNode]
        : selectedNodes;

    if (candidateNodes.length > 0) {
      const targets = deps.buildGroupTargetsFromNodes(candidateNodes);
      const assets = deps.dedupeWizardAssets(
        targets
          .map((target) => assetsByTarget.get(`${target.tool}:${target.relativePath}`))
          .filter((asset): asset is WizardAssetPick => !!asset)
      );
      if (assets.length > 0) return assets;
      vscode.window.showWarningMessage(deps.tr("Only valid skill folders can be copied between agents."));
      return undefined;
    }

    const asset = await deps.pickWizardAsset(side, deps.tr("Choose the source skill to copy"));
    return asset ? [asset] : undefined;
  };

  const basePathFor = (side: TreeSide): string =>
    side === "workspace" ? deps.workspacePath() : deps.centralRepoPath();

  const agentFolderLabel = (tool: ToolType): string =>
    tool === "agents" ? ".agents" : `.${tool}`;

  const pickCopyDestination = async (sourceSide: TreeSide): Promise<TreeSide | undefined> => {
    if (sourceSide !== "central") return sourceSide;
    const destPick = await vscode.window.showQuickPick(
      [
        {
          label: deps.tr("Copy to other Central agents"),
          description: deps.tr("Central agent folder"),
          value: "same" as const
        },
        {
          label: deps.tr("Copy to Workspace agents"),
          description: deps.tr("Copy into a specific agent folder in the current Workspace"),
          value: "workspace" as const
        }
      ],
      {
        title: deps.tr("Choose copy destination"),
        matchOnDescription: true
      }
    );
    if (!destPick) return undefined;
    return destPick.value === "workspace" ? "workspace" : "central";
  };

  const pickAgentTargets = async (
    sourceSide: TreeSide,
    targetSide: TreeSide,
    sourceTools: Set<ToolType>,
    options: { kind: "skill" | "group"; batch?: boolean }
  ): Promise<AgentTargetPick | undefined> => {
    const crossSide = sourceSide !== targetSide;
    const allAgents = deps.agents();
    const usableTargets = crossSide
      ? allAgents
      : allAgents.filter((tool) => [...sourceTools].some((source) => source !== tool));
    if (usableTargets.length === 0) {
      vscode.window.showWarningMessage(
        options.kind === "group"
          ? deps.tr("There are no other configured agents to copy this group to.")
          : deps.tr("There are no other configured agents to copy to.")
      );
      return undefined;
    }
    const allAgentsForPick = crossSide
      ? allAgents
      : sourceTools.size === 1
        ? allAgents.filter((tool) => !sourceTools.has(tool))
        : usableTargets;
    const allLabel = crossSide ? deps.tr("All Workspace Agents") : deps.tr("All Other Agents");
    const allDescription = crossSide
      ? options.kind === "group"
        ? options.batch
          ? deps.tr("Copy each selected group and its skills into every Workspace agent")
          : deps.tr("Copy this group and its skills into every Workspace agent")
        : deps.tr("Copy into every configured agent folder on Workspace")
      : options.kind === "group"
        ? options.batch
          ? deps.tr("Copy each selected group and its skills into every other configured agent")
          : deps.tr("Copy this group and its skills into every other configured agent")
        : deps.tr("Copy into every other configured agent folder on this side");
    const targetPick = await vscode.window.showQuickPick(
      [
        {
          label: allLabel,
          description: allDescription,
          detail: allAgentsForPick.map(agentFolderLabel).join(", "),
          value: "all" as const
        },
        ...usableTargets.map((tool) => ({
          label: agentFolderLabel(tool),
          description: options.kind === "group"
            ? targetSide === "workspace" ? deps.tr("Workspace target agent") : deps.tr("Central target agent")
            : targetSide === "workspace" ? deps.tr("Workspace agent folder") : deps.tr("Central agent folder"),
          value: tool
        }))
      ],
      {
        title: options.kind === "group"
          ? targetSide === "workspace"
            ? deps.tr("Choose Workspace Target Agent for Group")
            : deps.tr("Choose Central Target Agent for Group")
          : targetSide === "workspace"
            ? deps.tr("Choose Workspace Target Agent")
            : deps.tr("Choose Central Target Agent"),
        matchOnDescription: true,
        matchOnDetail: true
      }
    );
    if (!targetPick) return undefined;
    return {
      value: targetPick.value,
      agents: targetPick.value === "all" ? allAgentsForPick : [targetPick.value],
      targetSide
    };
  };

  const runAgentCopyWizard = async (forcedSide?: TreeSide, sourceNode?: SkillTreeNode): Promise<void> => {
    if (!deps.workspacePath() || !deps.centralRepoPath()) await deps.refresh();
    const side = forcedSide ?? await deps.pickWizardSide(deps.tr("Choose where to copy between agents"));
    if (!side) return;

    const pickedAssets = await resolveAgentCopyAssets(side, sourceNode);
    if (!pickedAssets || pickedAssets.length === 0) return;
    const validAssets: Array<WizardAssetPick & { sourceAbs: string }> = [];
    for (const asset of pickedAssets) {
      if (asset.status === "missingSkillMd") continue;
      const sourceRoot = await deps.getSkillRoot(basePathFor(side), asset.tool, side, asset.rootRelativePath);
      const sourceAbs = path.join(sourceRoot, asset.rootRelativePath);
      if (await deps.exists(path.join(sourceAbs, "SKILL.md"))) {
        validAssets.push({ ...asset, sourceAbs });
      }
    }
    if (validAssets.length === 0) {
      vscode.window.showWarningMessage(deps.tr("No selected skills with SKILL.md are available to copy."));
      return;
    }
    const skippedCount = pickedAssets.length - validAssets.length;

    const targetSide = await pickCopyDestination(side);
    if (!targetSide) return;
    const sourceTools = new Set(validAssets.map((asset) => asset.tool));
    const targetTool = await pickAgentTargets(side, targetSide, sourceTools, { kind: "skill" });
    if (!targetTool) return;
    const selectedTargetAgents = targetTool.agents;
    const destBasePath = basePathFor(targetSide);
    const targetInfos = await Promise.all(selectedTargetAgents.flatMap((tool) =>
      validAssets.filter((asset) => side !== targetSide || asset.tool !== tool).map(async (asset) => {
        const targetRoot = deps.getWritableSkillRoot(destBasePath, tool, targetSide);
        const targetAbs = path.join(targetRoot, asset.rootRelativePath);
        return {
          tool,
          asset,
          targetRoot,
          targetAbs,
          exists: await deps.exists(targetAbs)
        };
      })
    ));
    const existingTargets = targetInfos.filter((info) => info.exists);
    if (existingTargets.length > 0) {
      const ok = await vscode.window.showWarningMessage(
        deps.tr("{0} target skill folder(s) already exist. Update them from the selected skills?", String(existingTargets.length)),
        { modal: true },
        deps.tr("Update")
      );
      if (ok !== deps.tr("Update")) return;
    }
    const confirm = await vscode.window.showInformationMessage(
      deps.tr("Copy {0} selected skill(s) to {1} agent target(s)?", String(validAssets.length), String(selectedTargetAgents.length)),
      { modal: true },
      deps.tr("Copy")
    );
    if (confirm !== deps.tr("Copy")) return;

    for (const info of targetInfos) {
      await replaceSkillFolder(info.asset.sourceAbs, info.targetAbs, destBasePath, info.exists);
    }
    const targetLabel = targetTool.value === "all"
      ? targetSide === "workspace" && side !== "workspace"
        ? deps.tr("all Workspace agents ({0})", String(selectedTargetAgents.length))
        : deps.tr("all other agents ({0})", String(selectedTargetAgents.length))
      : `${targetTool.value}`;
    const skipSuffix = skippedCount > 0 ? deps.tr(" · skipped invalid skills {0}", String(skippedCount)) : "";
    if (side === "central" && targetSide === "workspace") {
      vscode.window.showInformationMessage(deps.tr("Copied from Central to Workspace: {0} skill(s) → {1}{2}", String(validAssets.length), String(targetLabel), String(skipSuffix)));
      return;
    }
    vscode.window.showInformationMessage(deps.tr("Copied between agents on {0}: {1} skill(s) → {2}{3}", String(side), String(validAssets.length), String(targetLabel), String(skipSuffix)));
  };

  const toGroupNode = (group: SelectionGroup): GroupTreeNode => ({
    id: group.id,
    kind: "group",
    side: group.side,
    label: group.name,
    count: group.targets.length,
    tool: deps.getGroupTool(group) ?? undefined
  });

  const pickGroupTargetAgents = async (side: TreeSide, sourceTools: Set<ToolType>, batch: boolean): Promise<AgentTargetPick | undefined> => {
    const targetSide = await pickCopyDestination(side);
    if (!targetSide) return undefined;
    return pickAgentTargets(side, targetSide, sourceTools, { kind: "group", batch });
  };

  const resolveTargetAgentsForGroup = (sourceTool: ToolType, pick: AgentTargetPick, sourceSide: TreeSide): ToolType[] => {
    if (pick.targetSide !== sourceSide) {
      if (pick.value === "all") return deps.agents();
      return [pick.value];
    }
    if (pick.value === "all") return deps.agents().filter((tool) => tool !== sourceTool);
    return pick.value === sourceTool ? [] : [pick.value];
  };

  const groupCopyTargetLabel = (pick: AgentTargetPick, agentCount: number, sourceSide: TreeSide): string => {
    if (pick.value !== "all") return `${pick.value}`;
    if (sourceSide === "central" && pick.targetSide === "workspace") {
      return deps.tr("all Workspace agents ({0})", String(agentCount));
    }
    return deps.tr("all other agents ({0})", String(agentCount));
  };

  const prepareGroupCopy = async (
    group: SelectionGroup,
    selectedTargetAgents: ToolType[],
    targetSide: TreeSide
  ): Promise<PreparedGroupCopy | undefined> => {
    const sourceTool = deps.getGroupTool(group);
    if (!sourceTool) {
      vscode.window.showWarningMessage(deps.tr("Could not find the source agent for this group."));
      return undefined;
    }
    if (selectedTargetAgents.length === 0) return undefined;
    const sourceTargets = deps.dedupeGroupTargets(
      group.targets.filter((target) => target.tool === sourceTool && deps.isManagedSkillPath(target.relativePath))
    );
    if (sourceTargets.length === 0) {
      vscode.window.showWarningMessage(deps.tr("This group does not contain valid skill folders."));
      return undefined;
    }
    const side = group.side;
    const destBasePath = basePathFor(targetSide);
    const validTargets: Array<{ target: GroupTarget; sourceAbs: string }> = [];
    for (const target of sourceTargets) {
      const sourceRoot = await deps.getSkillRoot(basePathFor(side), sourceTool, side, target.relativePath);
      const sourceAbs = path.join(sourceRoot, target.relativePath);
      if (await deps.exists(path.join(sourceAbs, "SKILL.md"))) {
        validTargets.push({ target, sourceAbs });
      }
    }
    if (validTargets.length === 0) {
      vscode.window.showWarningMessage(deps.tr("No valid group skills with SKILL.md were found to copy."));
      return undefined;
    }
    const copyItems = await Promise.all(selectedTargetAgents.flatMap((tool) =>
      validTargets.map(async (item) => {
        const targetRoot = deps.getWritableSkillRoot(destBasePath, tool, targetSide);
        const targetAbs = path.join(targetRoot, item.target.relativePath);
        return {
          tool,
          relativePath: item.target.relativePath,
          sourceAbs: item.sourceAbs,
          targetAbs,
          exists: await deps.exists(targetAbs)
        };
      })
    ));
    return {
      group,
      side,
      targetSide,
      sourceTool,
      validTargets,
      skippedCount: sourceTargets.length - validTargets.length,
      selectedTargetAgents,
      copyItems
    };
  };

  const applyPreparedGroupCopies = async (
    prepared: PreparedGroupCopy[],
    targetLabel: string
  ): Promise<void> => {
    if (prepared.length === 0) return;
    const existingCount = prepared.reduce((sum, item) => sum + item.copyItems.filter((copyItem) => copyItem.exists).length, 0);
    if (existingCount > 0) {
      const firstName = prepared[0]?.group.name ?? "";
      const ok = await vscode.window.showWarningMessage(
        prepared.length === 1
          ? deps.tr("{0} target skill folder(s) already exist. Update them from group \"{1}\"?", String(existingCount), String(firstName))
          : deps.tr("{0} target skill folder(s) already exist. Update them from the selected groups?", String(existingCount)),
        { modal: true },
        deps.tr("Update")
      );
      if (ok !== deps.tr("Update")) return;
    }
    const confirm = prepared.length === 1
      ? await vscode.window.showInformationMessage(
        deps.tr("Copy group \"{0}\" from {1} {2} to {3} agent target(s)?", String(prepared[0].group.name), String(prepared[0].side), String(prepared[0].sourceTool), String(prepared[0].selectedTargetAgents.length)),
        { modal: true },
        deps.tr("Copy")
      )
      : await vscode.window.showInformationMessage(
        deps.tr("Copy {0} selected group(s) to {1}?", String(prepared.length), String(targetLabel)),
        { modal: true },
        deps.tr("Copy")
      );
    if (confirm !== deps.tr("Copy")) return;

    const copied = new Map<string, string>();
    for (const item of prepared) {
      for (const copyItem of item.copyItems) {
        if (copied.get(copyItem.targetAbs) === copyItem.sourceAbs) continue;
        await replaceSkillFolder(copyItem.sourceAbs, copyItem.targetAbs, basePathFor(item.targetSide), copyItem.exists);
        copied.set(copyItem.targetAbs, copyItem.sourceAbs);
      }
    }

    await deps.refresh();
    const nextGroups = [...deps.groups()];
    let changedGroups = 0;
    for (const item of prepared) {
      for (const targetTool of item.selectedTargetAgents) {
        const nextTargets = deps.dedupeGroupTargets(item.validTargets.map((valid) => ({
          kind: "folder" as const,
          tool: targetTool,
          relativePath: valid.target.relativePath
        })));
        const mirrorKey = `${item.targetSide}:${item.group.id}:${targetTool}`;
        const existingIndex = nextGroups.findIndex((candidate) =>
          candidate.side === item.targetSide
          && candidate.meta?.mirroredFrom === mirrorKey
        );
        const existing = existingIndex >= 0 ? nextGroups[existingIndex] : undefined;
        const copiedGroup: SelectionGroup = {
          ...item.group,
          id: existing?.id ?? `${item.targetSide}-${targetTool}-${Date.now()}-${changedGroups}`,
          side: item.targetSide,
          targets: nextTargets,
          meta: {
            ...item.group.meta,
            source: item.group.meta?.source ?? "manual",
            mirroredFrom: mirrorKey
          }
        };
        if (existing) {
          if (deps.groupsEquivalent(existing, copiedGroup)) continue;
          nextGroups[existingIndex] = copiedGroup;
        } else {
          nextGroups.push(copiedGroup);
        }
        changedGroups += 1;
      }
    }
    if (changedGroups > 0) {
      await deps.persistGroups(nextGroups, prepared[0]?.group.id ?? null);
    }
    await deps.refresh();
    const skippedCount = prepared.reduce((sum, item) => sum + item.skippedCount, 0);
    const skillCount = prepared.reduce((sum, item) => sum + item.validTargets.length, 0);
    const skipSuffix = skippedCount > 0 ? deps.tr(" · skipped invalid skills {0}", String(skippedCount)) : "";
    const crossSide = prepared[0].side === "central" && prepared[0].targetSide === "workspace";
    if (prepared.length === 1) {
      vscode.window.showInformationMessage(
        crossSide
          ? deps.tr("Copied group from Central to Workspace: {0} → {1} · skills {2} · groups {3}{4}", String(prepared[0].group.name), String(targetLabel), String(prepared[0].validTargets.length), String(changedGroups), String(skipSuffix))
          : deps.tr("Copied group between agents on {0}: {1} → {2} · skills {3} · groups {4}{5}", String(prepared[0].side), String(prepared[0].group.name), String(targetLabel), String(prepared[0].validTargets.length), String(changedGroups), String(skipSuffix))
      );
      return;
    }
    vscode.window.showInformationMessage(
      crossSide
        ? deps.tr("Copied {0} group(s) from Central to Workspace: skills {1} · groups {2}{3}", String(prepared.length), String(skillCount), String(changedGroups), String(skipSuffix))
        : deps.tr("Copied {0} group(s) between agents on {1}: skills {2} · groups {3}{4}", String(prepared.length), String(prepared[0].side), String(skillCount), String(changedGroups), String(skipSuffix))
    );
  };

  const runGroupAgentCopyWizard = async (forcedSide?: TreeSide, groupNode?: GroupTreeNode): Promise<void> => {
    try {
      if (!deps.workspacePath() || !deps.centralRepoPath()) await deps.refresh();
      const group = deps.resolveGroup(groupNode);
      if (!group) {
        vscode.window.showWarningMessage(deps.tr("Select a group first."));
        return;
      }
      const side = forcedSide ?? group.side;
      if (group.side !== side) {
        vscode.window.showWarningMessage(deps.tr("The selected group does not belong to this panel."));
        return;
      }
      const sourceTool = deps.getGroupTool(group);
      if (!sourceTool) {
        vscode.window.showWarningMessage(deps.tr("Could not find the source agent for this group."));
        return;
      }
      const pick = await pickGroupTargetAgents(side, new Set([sourceTool]), false);
      if (!pick) return;
      const selectedTargetAgents = resolveTargetAgentsForGroup(sourceTool, pick, side);
      const prepared = await prepareGroupCopy(group, selectedTargetAgents, pick.targetSide);
      if (!prepared) return;
      const targetLabel = groupCopyTargetLabel(pick, selectedTargetAgents.length, side);
      await applyPreparedGroupCopies([prepared], targetLabel);
    } catch (error) {
      await deps.handleError(error);
    }
  };

  const copyGroupsToAgents = async (groups: SelectionGroup[]): Promise<void> => {
    try {
      if (!deps.workspacePath() || !deps.centralRepoPath()) await deps.refresh();
      const unique = [...new Map(groups.map((group) => [group.id, group])).values()];
      if (unique.length === 0) {
        vscode.window.showWarningMessage(deps.tr("Select a group first."));
        return;
      }
      if (unique.length === 1) {
        await runGroupAgentCopyWizard(unique[0].side, toGroupNode(unique[0]));
        return;
      }
      const side = unique[0].side;
      if (unique.some((group) => group.side !== side)) {
        vscode.window.showWarningMessage(deps.tr("Select groups from the same side before copying to another agent."));
        return;
      }
      const sourceTools = new Set(unique.map((group) => deps.getGroupTool(group)).filter((tool): tool is ToolType => !!tool));
      const pick = await pickGroupTargetAgents(side, sourceTools, true);
      if (!pick) return;
      const prepared: PreparedGroupCopy[] = [];
      for (const group of unique) {
        const sourceTool = deps.getGroupTool(group);
        if (!sourceTool) continue;
        const selectedTargetAgents = resolveTargetAgentsForGroup(sourceTool, pick, side);
        const next = await prepareGroupCopy(group, selectedTargetAgents, pick.targetSide);
        if (next) prepared.push(next);
      }
      if (prepared.length === 0) {
        vscode.window.showWarningMessage(deps.tr("No valid group skills with SKILL.md were found to copy."));
        return;
      }
      const targetLabel = groupCopyTargetLabel(pick, pick.agents.length, side);
      await applyPreparedGroupCopies(prepared, targetLabel);
    } catch (error) {
      await deps.handleError(error);
    }
  };

  return {
    runAgentCopyWizard,
    runGroupAgentCopyWizard,
    copyGroupsToAgents
  };
}
