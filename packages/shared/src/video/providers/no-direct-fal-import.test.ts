import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const repoRoot = fileURLToPath(new URL("../../../../../", import.meta.url));
const sdkPackage = "@fal" + "-ai/client";

function listTypeScriptFiles(directory: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...listTypeScriptFiles(path));
    } else if (entry.name.endsWith(".ts")) {
      files.push(path);
    }
  }
  return files;
}

describe("provider SDK boundary", () => {
  it("keeps direct FAL SDK imports out of API and worker source", () => {
    const sourceFiles = [
      ...listTypeScriptFiles(join(repoRoot, "apps/api/src")),
      ...listTypeScriptFiles(join(repoRoot, "apps/worker/src")),
    ];
    const importPattern = new RegExp(
      `(from\\s+|import\\s+|require\\(\\s*)["']${sdkPackage.replace("/", "\\/")}["']`,
    );
    const offenders = sourceFiles.filter((path) =>
      importPattern.test(readFileSync(path, "utf8")),
    );

    expect(offenders).toEqual([]);
  });
});
