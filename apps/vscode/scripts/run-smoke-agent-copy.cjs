const path = require("node:path");
const esbuild = require("esbuild");

async function main() {
  const outfile = path.join(__dirname, "..", "dist", "smoke-agent-copy.js");
  await esbuild.build({
    absWorkingDir: path.join(__dirname, ".."),
    entryPoints: ["scripts/smoke-agent-copy.ts"],
    bundle: true,
    outfile,
    platform: "node",
    format: "cjs",
    sourcemap: false,
    logLevel: "silent",
    alias: {
      vscode: path.join(__dirname, "vscode-smoke-mock.cjs")
    }
  });
  require(outfile);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
