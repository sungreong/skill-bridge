#!/usr/bin/env node

const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const esbuild = require("esbuild");

const root = process.cwd();

const webviewFiles = [
  "apps/vscode/src/addMoveWizardView.ts",
  "apps/vscode/src/comparedTransferExplorerView.ts",
  "apps/vscode/src/libraryManagerView.ts",
  "apps/vscode/src/transferManagerView.ts",
  "apps/vscode/src/groupOverviewRender.ts",
  "apps/vscode/src/npxSkillLibraryView.ts",
  "apps/vscode/src/projectPresetOverviewView.ts",
  "apps/vscode/src/transferDiffViews.ts",
  "apps/vscode/src/groupMetadata.ts"
];

const interactiveFiles = new Set([
  "apps/vscode/src/addMoveWizardView.ts",
  "apps/vscode/src/comparedTransferExplorerView.ts",
  "apps/vscode/src/libraryManagerView.ts",
  "apps/vscode/src/transferManagerView.ts",
  "apps/vscode/src/groupOverviewRender.ts",
  "apps/vscode/src/npxSkillLibraryView.ts",
  "apps/vscode/src/projectPresetOverviewView.ts"
]);

const failures = [];

async function main() {
  for (const relativePath of webviewFiles) {
    const absolutePath = path.join(root, relativePath);
    if (!fs.existsSync(absolutePath)) {
      failures.push(`${relativePath}: file is missing`);
      continue;
    }

    const source = fs.readFileSync(absolutePath, "utf8");
    requireContains(relativePath, source, "Content-Security-Policy", "CSP meta tag");
    requireContains(relativePath, source, "default-src 'none'", "locked down default-src");
    requireContains(relativePath, source, "createWebviewNonce", "shared nonce helper");
    requireContains(relativePath, source, "renderWebviewCommonStyles", "shared webview styles");
    requireContains(relativePath, source, "sb-root", "common root class");

    if (interactiveFiles.has(relativePath)) {
      requireContains(relativePath, source, "sb-status-bar", "common status bar class");
    }
  }

  await checkTransferManagerClientScript();

  if (failures.length > 0) {
    console.error("Webview standard check failed:");
    for (const failure of failures) console.error(`- ${failure}`);
    process.exit(1);
  }

  console.log(`Webview standard check passed (${webviewFiles.length} files).`);
}

function requireContains(relativePath, source, needle, label) {
  if (!source.includes(needle)) failures.push(`${relativePath}: missing ${label} (${needle})`);
}

async function checkTransferManagerClientScript() {
  const result = await esbuild.build({
    entryPoints: [path.join(root, "apps/vscode/src/transferManagerView.ts")],
    bundle: true,
    platform: "node",
    format: "cjs",
    write: false,
    plugins: [{
      name: "mock-vscode-l10n",
      setup(build) {
        build.onResolve({ filter: /^vscode$/ }, () => ({ path: "vscode", namespace: "mock-vscode" }));
        build.onLoad({ filter: /.*/, namespace: "mock-vscode" }, () => ({
          contents: "module.exports = { l10n: { t: (message) => String(message), bundle: {} } };",
          loader: "js"
        }));
      }
    }]
  });
  const compiled = result.outputFiles[0]?.text;
  if (!compiled) {
    failures.push("apps/vscode/src/transferManagerView.ts: generated module is empty");
    return;
  }

  const loaded = { exports: {} };
  new Function("require", "module", "exports", compiled)(require, loaded, loaded.exports);
  const render = loaded.exports.renderTransferManagerHtml;
  if (typeof render !== "function") {
    failures.push("apps/vscode/src/transferManagerView.ts: renderTransferManagerHtml export is missing");
    return;
  }

  const plan = {
    mode: "workspaceToCentral",
    items: [{
      key: "agents:skills/example/SKILL.md",
      tool: "agents",
      relativePath: "skills/example/SKILL.md",
      entryKind: "file",
      changeKind: "modified",
      src: "C:/source/SKILL.md",
      dst: "C:/target/SKILL.md",
      status: "modified",
      reason: "Contents changed",
      srcMtime: null,
      dstMtime: null,
      srcSize: 1,
      dstSize: 2,
      selected: true,
      groupType: "none",
      groupName: null
    }],
    summary: {
      total: 1,
      addedCount: 0,
      removedCount: 0,
      modifiedCount: 1,
      typeChangedCount: 0,
      sameCount: 0,
      unchangedCount: 0
    }
  };
  const html = render({}, plan, "en");
  const script = /<script nonce="[^"]+">([\s\S]*?)<\/script>/.exec(html)?.[1];
  if (!script) {
    failures.push("apps/vscode/src/transferManagerView.ts: generated client script is missing");
    return;
  }
  try {
    new vm.Script(script, { filename: "transfer-manager-webview.js" });
  } catch (error) {
    failures.push(`apps/vscode/src/transferManagerView.ts: generated client script is invalid (${error.message})`);
  }
}

void main().catch((error) => {
  console.error(error);
  process.exit(1);
});
