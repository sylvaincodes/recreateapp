import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const repoRoot = fileURLToPath(new URL("../../../../../", import.meta.url));
const envAccessPattern = "process" + ".env";
const thisFile = fileURLToPath(import.meta.url);

function listTypeScriptFiles(directory: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...listTypeScriptFiles(path));
    } else if (entry.name.endsWith(".ts") && path !== thisFile) {
      files.push(path);
    }
  }
  return files;
}

describe("server-only provider safety", () => {
  it("keeps process environment access out of shared provider code", () => {
    const files = listTypeScriptFiles(join(repoRoot, "packages/shared/src/video/providers"));
    const offenders = files.filter((path) =>
      readFileSync(path, "utf8").includes(envAccessPattern),
    );

    expect(offenders).toEqual([]);
  });

  it("declares the provider SDK as an optional peer dependency", async () => {
    const packageJsonPath = join(repoRoot, "packages/shared/package.json");
    const manifest = JSON.parse(readFileSync(packageJsonPath, "utf8")) as {
      peerDependencies?: Record<string, string>;
      peerDependenciesMeta?: Record<string, { optional?: boolean }>;
    };
    const sdkPackage = "@fal" + "-ai/client";

    expect(manifest.peerDependencies?.[sdkPackage]).toBeDefined();
    expect(manifest.peerDependenciesMeta?.[sdkPackage]?.optional).toBe(true);
  });
});
