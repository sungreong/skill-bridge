const esbuild = require("esbuild");
const fs = require("node:fs/promises");

const production = process.argv.includes("--production");


async function build() {
  await fs.rm("dist", { recursive: true, force: true });
  await esbuild.build({
    entryPoints: ["src/extension.ts"],
    bundle: true,
    outfile: "dist/extension.js",
    external: [
      "vscode",
      "./vendor/core"
    ],
    format: "cjs",
    platform: "node",
    sourcemap: !production,
    sourcesContent: false,
    minify: production,
    logLevel: "info"
  });

  if (!production) {
    await esbuild.build({
      entryPoints: [
        "src/installGrouping.ts",
        "src/skillPaths.ts",
        "src/skillScanner.ts",
        "src/writeTextFileIfChanged.ts"
      ],
      bundle: true,
      external: ["./vendor/core"],
      alias: { vscode: "./scripts/vscode-smoke-mock.cjs" },
      outdir: "dist",
      format: "cjs",
      platform: "node",
      sourcemap: true,
      sourcesContent: false,
      logLevel: "info"
    });
  }
}

build().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
