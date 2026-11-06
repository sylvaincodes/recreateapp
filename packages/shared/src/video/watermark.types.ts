export type WatermarkPosition = "top-left";

export interface WatermarkConfig {
  position: WatermarkPosition;
  marginLeftRatio: number;
  marginTopRatio: number;
  widthRatio: number;
  opacity: number;
}

export interface VideoDimensions {
  width: number;
  height: number;
}

export interface WatermarkLayout {
  overlayWidth: number;
  overlayHeight: number;
  overlayX: number;
  overlayY: number;
  filter: string;
}

export type WatermarkErrorCode =
  | "INVALID_INPUT"
  | "FFMPEG_MISSING"
  | "FFPROBE_MISSING"
  | "PROBE_FAILED"
  | "WATERMARK_FAILED";

export interface ApplyWatermarkOptions {
  input: Uint8Array;
  watermarkPath: string;
  config?: Partial<WatermarkConfig>;
  ffmpegPath?: string;
  ffprobePath?: string;
}

export interface ApplyWatermarkResult {
  data: Uint8Array;
  width: number;
  height: number;
  layout: WatermarkLayout;
}

export const DEFAULT_WATERMARK_CONFIG: WatermarkConfig = {
  position: "top-left",
  marginLeftRatio: 0.05,
  marginTopRatio: 0.07,
  widthRatio: 0.18,
  opacity: 0.7,
};
