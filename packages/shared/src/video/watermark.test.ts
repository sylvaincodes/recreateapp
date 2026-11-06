import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  WatermarkError,
  applyWatermark,
  assertVideoTools,
  buildFfmpegArgs,
  buildWatermarkLayout,
} from "./watermark.js";

const execFileAsync = promisify(execFile);
const watermarkPath = fileURLToPath(
  new URL("../../../../apps/web/public/logo/watermark.png", import.meta.url),
);

let workDir: string;
let input720: string;
let input1080: string;

async function createVideo(path: string, size: string) {
  await execFileAsync("ffmpeg", [
    "-hide_banner",
    "-loglevel",
    "error",
    "-y",
    "-f",
    "lavfi",
    "-i",
    `color=c=black:s=${size}:d=2`,
    "-pix_fmt",
    "yuv420p",
    "-c:v",
    "libx264",
    path,
  ]);
}

async function probeDimensions(path: string) {
  const { stdout } = await execFileAsync("ffprobe", [
    "-v",
    "error",
    "-select_streams",
    "v:0",
    "-show_entries",
    "stream=width,height",
    "-of",
    "json",
    path,
  ]);
  const stream = JSON.parse(stdout).streams[0];
  return { width: stream.width, height: stream.height };
}

describe("watermark layout", () => {
  const watermark = { width: 1178, height: 302 };

  it("computes top-left placement for 720x1280", () => {
    const layout = buildWatermarkLayout({ width: 720, height: 1280 }, watermark);

    expect(layout).toMatchObject({
      overlayWidth: 518,
      overlayHeight: 133,
      overlayX: 36,
      overlayY: 90,
    });
    expect(layout.filter).toContain("[1:v]scale=518:133");
    expect(layout.filter).toContain("colorchannelmixer=aa=0.7");
    expect(layout.filter).toContain("overlay=36:90");
  });

  it("computes top-left placement for 1080x1920", () => {
    const layout = buildWatermarkLayout({ width: 1080, height: 1920 }, watermark);

    expect(layout).toMatchObject({
      overlayWidth: 778,
      overlayHeight: 199,
      overlayX: 54,
      overlayY: 134,
    });
  });

  it("rejects invalid dimensions", () => {
    expect(() => buildWatermarkLayout({ width: 0, height: 1280 }, watermark)).toThrow(
      WatermarkError,
    );
  });
});

describe("ffmpeg args", () => {
  it("maps the filtered video and optional audio", () => {
    const layout = buildWatermarkLayout({ width: 720, height: 1280 }, { width: 965, height: 230 });
    const args = buildFfmpegArgs({
      inputPath: "input.mp4",
      watermarkPath: "watermark.png",
      outputPath: "output.mp4",
      layout,
    });

    expect(args).toContain("-filter_complex");
    expect(args).toContain(layout.filter);
    expect(args).toContain("[v]");
    expect(args).toContain("0:a?");
    expect(args.at(-1)).toBe("output.mp4");
  });
});

describe("ffmpeg watermarking", () => {
  beforeAll(async () => {
    await assertVideoTools();
    workDir = await mkdtemp(join(tmpdir(), "recreate-watermark-test-"));
    input720 = join(workDir, "input-720.mp4");
    input1080 = join(workDir, "input-1080.mp4");
    await createVideo(input720, "720x1280");
    await createVideo(input1080, "1080x1920");
  }, 30_000);

  afterAll(async () => {
    if (workDir) await rm(workDir, { recursive: true, force: true });
  });

  it("keeps 720x1280 dimensions", async () => {
    const result = await applyWatermark({
      input: await readFile(input720),
      watermarkPath,
    });
    const outputPath = join(workDir, "result-720.mp4");
    await writeFile(outputPath, result.data);

    expect(await probeDimensions(outputPath)).toEqual({
      width: 720,
      height: 1280,
    });
    expect(result.width).toBe(720);
    expect(result.height).toBe(1280);
    expect(result.layout.overlayWidth).toBe(518);
  }, 30_000);

  it("keeps 1080x1920 dimensions", async () => {
    const result = await applyWatermark({
      input: await readFile(input1080),
      watermarkPath,
    });
    const outputPath = join(workDir, "result-1080.mp4");
    await writeFile(outputPath, result.data);

    expect(await probeDimensions(outputPath)).toEqual({
      width: 1080,
      height: 1920,
    });
    expect(result.width).toBe(1080);
    expect(result.height).toBe(1920);
    expect(result.layout.overlayWidth).toBe(778);
  }, 30_000);

  it("rejects invalid input", async () => {
    await expect(
      applyWatermark({
        input: new TextEncoder().encode("not a video"),
        watermarkPath,
      }),
    ).rejects.toMatchObject({ code: "PROBE_FAILED" });
  }, 30_000);
});
