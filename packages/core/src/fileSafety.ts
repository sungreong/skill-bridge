import { promises as fs } from "node:fs";
import path from "node:path";
import { copyDirectory } from "./shared";

function contains(root: string, target: string): boolean {
  const rel = path.relative(root, target);
  return rel !== ".." && !rel.startsWith(".." + path.sep) && !path.isAbsolute(rel);
}

// Check the nearest existing ancestor too, since the destination may be new.
export async function assertContainedPath(root: string, target: string): Promise<void> {
  if (!root || !contains(root, target)) throw new Error("관리 폴더 밖의 경로는 사용할 수 없습니다.");
  const base = await fs.realpath(root);
  let current = path.resolve(target);
  while (current !== path.resolve(root)) {
    try {
      await fs.lstat(current);
    } catch (error) {
      if (!(error instanceof Error && "code" in error && (error.code === "ENOENT" || error.code === "ENOTDIR"))) throw error;
      current = path.dirname(current);
      continue;
    }
    // Resolve separately so a dangling link cannot be mistaken for a new file.
    if (!contains(base, await fs.realpath(current))) throw new Error("관리 폴더 밖을 가리키는 링크입니다.");
    return;
  }
}

const BLOCK_SIZE = 128 * 1024;

export async function isSameFileContent(src: string, dst: string, srcSize: number, dstSize: number): Promise<boolean> {
  if (srcSize !== dstSize) return false;
  if (srcSize <= BLOCK_SIZE) {
    const [a, b] = await Promise.all([fs.readFile(src), fs.readFile(dst)]);
    return a.equals(b);
  }
  const left = await fs.open(src, "r");
  try {
    const right = await fs.open(dst, "r");
    try {
      const a = Buffer.allocUnsafe(BLOCK_SIZE);
      const b = Buffer.allocUnsafe(BLOCK_SIZE);
      for (let offset = 0; offset < srcSize; offset += BLOCK_SIZE) {
        const length = Math.min(BLOCK_SIZE, srcSize - offset);
        const [x, y] = await Promise.all([left.read(a, 0, length, offset), right.read(b, 0, length, offset)]);
        if (x.bytesRead !== length || y.bytesRead !== length || !a.subarray(0, length).equals(b.subarray(0, length))) return false;
      }
      return true;
    } finally {
      await right.close();
    }
  } finally {
    await left.close();
  }
}

// Keep the replacement and backup on the destination volume. If restoring
// the original fails, leave that backup in place for manual recovery.
export async function replaceSkillFolder(
  source: string,
  destination: string,
  destinationBase: string,
  allowOverwrite: boolean
): Promise<void> {
  await assertContainedPath(destinationBase, destination);
  const parent = path.dirname(destination);
  await fs.mkdir(parent, { recursive: true });
  const realSource = await fs.realpath(source);
  if (contains(realSource, await fs.realpath(parent))) throw new Error("스킬을 원본 폴더 안으로 복사할 수 없습니다.");
  const staging = await fs.mkdtemp(path.join(parent, ".skill-bridge-"));
  const incoming = path.join(staging, "incoming");
  const backup = path.join(staging, "backup");
  let keepBackup = false;
  try {
    await copyDirectory(source, incoming);
    if (!(await fs.stat(path.join(incoming, "SKILL.md"))).isFile()) {
      throw new Error("복사한 스킬에 SKILL.md가 없습니다.");
    }
    await assertContainedPath(destinationBase, destination);
    const previous = await fs.lstat(destination).catch((error: unknown) => {
      if (error instanceof Error && "code" in error && error.code === "ENOENT") return null;
      throw error;
    });
    if (previous) {
      if (!allowOverwrite || previous.isSymbolicLink()) throw new Error("복사 대상이 변경되었습니다. 다시 확인하세요.");
      const realDestination = await fs.realpath(destination);
      if (path.relative(realSource, realDestination) === "") return;
      if (contains(realDestination, realSource)) throw new Error("원본을 포함한 폴더는 교체할 수 없습니다.");
      await fs.rename(destination, backup);
    }
    try {
      await fs.rename(incoming, destination);
    } catch (error) {
      if (previous) {
        try {
          await fs.rename(backup, destination);
        } catch (restoreError) {
          keepBackup = true;
          throw new AggregateError([error, restoreError], "기존 스킬을 복구하지 못했습니다. 백업 위치: " + backup);
        }
      }
      throw error;
    }
  } finally {
    if (!keepBackup) await fs.rm(staging, { recursive: true, force: true });
  }
}
