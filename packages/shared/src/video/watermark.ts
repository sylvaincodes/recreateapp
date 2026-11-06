import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  DEFAULT_WATERMARK_CONFIG,
  type ApplyWatermarkOptions,
  type ApplyWatermarkResult,
  type VideoDimensions,
  type WatermarkConfig,
  type WatermarkErrorCode,
  type WatermarkLayout,
} from "./watermark.types.js";

export class WatermarkError extends Error {
  public readonly code: WatermarkErrorCode;
  public readonly details?: string;

  constructor(
    code: WatermarkErrorCode,
    message: string,
    details?: string,
  ) {
    super(message);

    this.name = "WatermarkError";
    this.code = code;
    this.details = details;
  }
}

interface RunOptions {
  tool: "ffmpeg" | "ffprobe";
  failureCode: WatermarkErrorCode;
  timeoutMs?: number;
}

interface BuildFfmpegArgsInput {
  inputPath: string;
  watermarkPath: string;
  outputPath: string;
  layout: WatermarkLayout;
}

function run(
  command: string,
  args: string[],
  { tool, failureCode, timeoutMs = 120_000 }: RunOptions,
): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { windowsHide: true });
    let stdout = "";
    let stderr = "";
    let settled = false;
    let timedOut = false;

    const finish = (error?: Error, result?: { stdout: string; stderr: string }) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (error) reject(error);
      else resolve(result!);
    };

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
    }, timeoutMs);

    child.stdout.on("data", (chunk: Uint8Array) => {
      stdout += Buffer.from(chunk).toString("utf8");
    });
    child.stderr.on("data", (chunk: Uint8Array) => {
      stderr = (stderr + Buffer.from(chunk).toString("utf8")).slice(-16_000);
    });

    child.once("error", (error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT") {
        const missingCode = tool === "ffmpeg" ? "FFMPEG_MISSING" : "FFPROBE_MISSING";
        finish(
          new WatermarkError(
            missingCode,
            `${tool} was not found. Install ffmpeg or set ${tool.toUpperCase()}_PATH.`,
          ),
        );
        return;
      }

      finish(new WatermarkError(failureCode, `${tool} failed to start: ${error.message}`));
    });

    child.once("close", (code) => {
      if (timedOut) {
        finish(new WatermarkError(failureCode, `${tool} timed out after ${timeoutMs}ms`));
        return;
      }
      if (code === 0) {
        finish(undefined, { stdout, stderr });
        return;
      }
      finish(
        new WatermarkError(
          failureCode,
          `${tool} exited with code ${code ?? "unknown"}`,
          stderr,
        ),
      );
    });
  });
}

function normalizeOpacity(opacity: number) {
  const clamped = Math.min(1, Math.max(0, opacity));
  return String(Number(clamped.toFixed(2)));
}

export function buildWatermarkLayout(
  video: VideoDimensions,
  watermark: VideoDimensions,
  configInput: Partial<WatermarkConfig> = DEFAULT_WATERMARK_CONFIG,
): WatermarkLayout {
  if (video.width <= 0 || video.height <= 0) {
    throw new WatermarkError("INVALID_INPUT", "Video dimensions must be positive");
  }
  if (watermark.width <= 0 || watermark.height <= 0) {
    throw new WatermarkError("INVALID_INPUT", "Watermark dimensions must be positive");
  }

  const config = { ...DEFAULT_WATERMARK_CONFIG, ...configInput };

  if (config.position !== "top-left") {
    throw new WatermarkError("INVALID_INPUT", `Unsupported watermark position: ${config.position}`);
  }
  if (config.widthRatio <= 0 || config.marginLeftRatio < 0 || config.marginTopRatio < 0) {
    throw new WatermarkError("INVALID_INPUT", "Watermark ratios are invalid");
  }
  if (config.opacity < 0 || config.opacity > 1) {
    throw new WatermarkError("INVALID_INPUT", "Watermark opacity must be between 0 and 1");
  }

  const overlayWidth = Math.max(1, Math.round(video.width * config.widthRatio));
  const overlayHeight = Math.max(
    1,
    Math.round(overlayWidth * (watermark.height / watermark.width)),
  );
  const overlayX = Math.max(0, Math.round(video.width * config.marginLeftRatio));
  const overlayY = Math.max(0, Math.round(video.height * config.marginTopRatio));
  const opacity = normalizeOpacity(config.opacity);

  return {
    overlayWidth,
    overlayHeight,
    overlayX,
    overlayY,
    filter: `[1:v]scale=${overlayWidth}:${overlayHeight},format=rgba,colorchannelmixer=aa=${opacity}[wm];[0:v][wm]overlay=${overlayX}:${overlayY}:format=auto:eof_action=repeat[v]`,
  };
}

export function buildFfmpegArgs({
  inputPath,
  watermarkPath,
  outputPath,
  layout,
}: BuildFfmpegArgsInput): string[] {
  return [
    "-hide_banner",
    "-loglevel",
    "error",
    "-y",
    "-i",
    inputPath,
    "-i",
    watermarkPath,
    "-filter_complex",
    layout.filter,
    "-map",
    "[v]",
    "-map",
    "0:a?",
    "-c:v",
    "libx264",
    "-preset",
    "veryfast",
    "-crf",
    "20",
    "-pix_fmt",
    "yuv420p",
    "-c:a",
    "copy",
    "-movflags",
    "+faststart",
    outputPath,
  ];
}

async function probeDimensions(ffprobePath: string, inputPath: string): Promise<VideoDimensions> {
  const { stdout } = await run(
    ffprobePath,
    [
      "-v",
      "error",
      "-select_streams",
      "v:0",
      "-show_entries",
      "stream=width,height",
      "-of",
      "json",
      inputPath,
    ],
    { tool: "ffprobe", failureCode: "PROBE_FAILED", timeoutMs: 30_000 },
  );

  let parsed: { streams?: Array<{ width?: number; height?: number }> };
  try {
    parsed = JSON.parse(stdout);
  } catch {
    throw new WatermarkError("PROBE_FAILED", "ffprobe returned invalid JSON");
  }

  const stream = parsed.streams?.[0];
  if (!stream?.width || !stream.height) {
    throw new WatermarkError("PROBE_FAILED", "No video stream dimensions found");
  }

  return { width: stream.width, height: stream.height };
}

export async function assertVideoTools(options: {
  ffmpegPath?: string;
  ffprobePath?: string;
} = {}): Promise<void> {
  const ffmpegPath = options.ffmpegPath ?? process.env.FFMPEG_PATH ?? "ffmpeg";
  const ffprobePath = options.ffprobePath ?? process.env.FFPROBE_PATH ?? "ffprobe";

  await run(ffmpegPath, ["-version"], {
    tool: "ffmpeg",
    failureCode: "WATERMARK_FAILED",
    timeoutMs: 30_000,
  });
  await run(ffprobePath, ["-version"], {
    tool: "ffprobe",
    failureCode: "PROBE_FAILED",
    timeoutMs: 30_000,
  });
}

export async function applyWatermark({
  input,
  watermarkPath,
  config,
  ffmpegPath = process.env.FFMPEG_PATH ?? "ffmpeg",
  ffprobePath = process.env.FFPROBE_PATH ?? "ffprobe",
}: ApplyWatermarkOptions): Promise<ApplyWatermarkResult> {
  if (input.byteLength === 0) {
    throw new WatermarkError("INVALID_INPUT", "Input video is empty");
  }

  const workDir = await mkdtemp(join(tmpdir(), "recreate-watermark-"));
  const inputPath = join(workDir, "input");
  const outputPath = join(workDir, "output.mp4");

  try {
    await writeFile(inputPath, input);
    const [video, watermark] = await Promise.all([
      probeDimensions(ffprobePath, inputPath),
      probeDimensions(ffprobePath, watermarkPath),
    ]);
    const layout = buildWatermarkLayout(video, watermark, config);

    await run(
      ffmpegPath,
      buildFfmpegArgs({ inputPath, watermarkPath, outputPath, layout }),
      { tool: "ffmpeg", failureCode: "WATERMARK_FAILED" },
    );

    const data = await readFile(outputPath);

    return {
      data,
      width: video.width,
      height: video.height,
      layout,
    };
  } finally {
    await rm(workDir, { recursive: true, force: true }).catch(() => undefined);
  }
}
