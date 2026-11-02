import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

const models = [
  {
    providerKey: "FAL",
    displayName: "Kling O3 Pro - Video Reference",
    modelId: "fal-ai/kling-video/o3/pro/video-to-video/reference",
    mode: "VIDEO_TO_VIDEO",
    promptField: "prompt",
    sourceVideoField: "video_url",
    sourceVideoIsArray: false,
    referenceImagesField: "image_urls",
    referenceImagesIsArray: true,
    maxReferenceImages: 4,
    referenceSyntax: {
      token: "@Image{n}",
      startIndex: 1,
      requiresMention: true,
      sourceUrl:
        "https://fal.ai/models/fal-ai/kling-video/o3/pro/video-to-video/reference/api",
    },
    docsUrl:
      "https://fal.ai/models/fal-ai/kling-video/o3/pro/video-to-video/reference",
    notes:
      "Use a 3-15 second reference video. Optional image_urls (max 4, referenced as @Image1-@Image4) and enable_safety_checker.",
  },
  {
    providerKey: "FAL",
    displayName: "Kling O3 Standard - Video Reference",
    modelId: "fal-ai/kling-video/o3/standard/video-to-video/reference",
    mode: "VIDEO_TO_VIDEO",
    promptField: "prompt",
    sourceVideoField: "video_url",
    sourceVideoIsArray: false,
    referenceImagesField: "image_urls",
    referenceImagesIsArray: true,
    maxReferenceImages: 4,
    referenceSyntax: {
      token: "@Image{n}",
      startIndex: 1,
      requiresMention: true,
      sourceUrl:
        "https://fal.ai/models/fal-ai/kling-video/o3/standard/video-to-video/reference/api",
    },
    docsUrl:
      "https://fal.ai/models/fal-ai/kling-video/o3/standard/video-to-video/reference",
    notes:
      "Use a 3-15 second reference video. Cheaper than the Pro variant. Optional image_urls (max 4).",
  },
  {
    providerKey: "FAL",
    displayName: "Kling O3 Pro - Video Edit",
    modelId: "fal-ai/kling-video/o3/pro/video-to-video/edit",
    mode: "VIDEO_TO_VIDEO",
    promptField: "prompt",
    sourceVideoField: "video_url",
    sourceVideoIsArray: false,
    referenceImagesField: "image_urls",
    referenceImagesIsArray: true,
    maxReferenceImages: 4,
    referenceSyntax: {
      token: "@Image{n}",
      startIndex: 1,
      requiresMention: true,
      sourceUrl:
        "https://fal.ai/models/fal-ai/kling-video/o3/pro/video-to-video/edit/api",
    },
    docsUrl:
      "https://fal.ai/models/fal-ai/kling-video/o3/pro/video-to-video/edit",
    notes:
      "Edit a source video with a prompt. Supports image_urls (max 4, @Image1-@Image4), keep_audio, and elements.",
  },
  {
    providerKey: "FAL",
    displayName: "Kling O3 Standard - Video Edit",
    modelId: "fal-ai/kling-video/o3/standard/video-to-video/edit",
    mode: "VIDEO_TO_VIDEO",
    promptField: "prompt",
    sourceVideoField: "video_url",
    sourceVideoIsArray: false,
    referenceImagesField: "image_urls",
    referenceImagesIsArray: true,
    maxReferenceImages: 4,
    referenceSyntax: {
      token: "@Image{n}",
      startIndex: 1,
      requiresMention: true,
      sourceUrl:
        "https://fal.ai/models/fal-ai/kling-video/o3/standard/video-to-video/edit/api",
    },
    docsUrl:
      "https://fal.ai/models/fal-ai/kling-video/o3/standard/video-to-video/edit",
    notes:
      "Edit a source video with a prompt. Supports image_urls (max 4), keep_audio, and elements.",
  },
  {
    providerKey: "FAL",
    displayName: "Wan 2.7 - Edit Video",
    modelId: "fal-ai/wan/v2.7/edit-video",
    mode: "VIDEO_TO_VIDEO",
    promptField: "prompt",
    sourceVideoField: "video_url",
    sourceVideoIsArray: false,
    aspectRatioField: "aspect_ratio",
    durationField: "duration",
    durationValueType: "number",
    resolutionField: "resolution",
    aspectRatios: ["16:9", "9:16", "1:1"],
    durations: [0, 5, 10],
    resolutions: ["720p", "1080p"],
    referenceImagesField: "reference_image_url",
    referenceImagesIsArray: false,
    maxReferenceImages: 1,
    referenceSyntax: null,
    docsUrl: "https://fal.ai/models/fal-ai/wan/v2.7/edit-video",
    notes:
      "Use duration 0 to match the input video. Optional reference_image_url; no documented prompt token.",
  },
  {
    providerKey: "FAL",
    displayName: "Wan VACE - Video Edit",
    modelId: "fal-ai/wan-vace-apps/video-edit",
    mode: "VIDEO_TO_VIDEO",
    promptField: "prompt",
    sourceVideoField: "video_url",
    sourceVideoIsArray: false,
    resolutionField: "resolution",
    extraParams: { video_type: "video_edit" },
    referenceImagesField: "image_urls",
    referenceImagesIsArray: true,
    maxReferenceImages: 0,
    referenceSyntax: null,
    docsUrl: "https://fal.ai/models/fal-ai/wan-vace-apps/video-edit",
    notes:
      "VACE editing pipeline. Supports image_urls, video_type, resolution, and acceleration; no documented prompt token.",
  },
  {
    providerKey: "FAL",
    displayName: "PixVerse V6 - Extend",
    modelId: "fal-ai/pixverse/v6/extend",
    mode: "VIDEO_TO_VIDEO",
    promptField: "prompt",
    sourceVideoField: "video_url",
    sourceVideoIsArray: false,
    negativePromptField: "negative_prompt",
    durationField: "duration",
    durationValueType: "number",
    resolutionField: "resolution",
    docsUrl: "https://fal.ai/models/fal-ai/pixverse/v6/extend",
    notes: "Extends an input video. Supports style, resolution, and duration.",
  },
  {
    providerKey: "FAL",
    displayName: "Gemini Omni Flash - Edit Video",
    modelId: "google/gemini-omni-flash/v1.1/edit",
    mode: "VIDEO_TO_VIDEO",
    promptField: "prompt",
    sourceVideoField: "video_url",
    sourceVideoIsArray: false,
    resolutionField: "resolution",
    resolutions: ["360p", "720p", "1080p", "4k"],
    docsUrl: "https://fal.ai/models/google/gemini-omni-flash/v1.1/edit",
    notes:
      "Prompt-based video editing. Unavailable in the EEA, Switzerland, and the UK.",
  },
  {
    providerKey: "FAL",
    displayName: "Happy Horse - Video Edit",
    modelId: "alibaba/happy-horse/video-edit",
    mode: "VIDEO_TO_VIDEO",
    promptField: "prompt",
    sourceVideoField: "video_url",
    sourceVideoIsArray: false,
    referenceImagesField: "reference_image_urls",
    referenceImagesIsArray: true,
    maxReferenceImages: 5,
    referenceSyntax: {
      token: "@Image{n}",
      startIndex: 1,
      requiresMention: true,
      sourceUrl: "https://fal.ai/models/alibaba/happy-horse/video-edit/api",
    },
    docsUrl: "https://fal.ai/models/alibaba/happy-horse/video-edit",
    notes:
      "Accepts optional reference_image_urls (max 5, @Image1-@Image5) for guided edits.",
  },
  {
    providerKey: "FAL",
    displayName: "Grok Imagine - Edit Video",
    modelId: "xai/grok-imagine-video/edit-video",
    mode: "VIDEO_TO_VIDEO",
    promptField: "prompt",
    sourceVideoField: "video_url",
    sourceVideoIsArray: false,
    resolutionField: "resolution",
    resolutions: ["auto", "480p", "720p"],
    docsUrl: "https://fal.ai/models/xai/grok-imagine-video/edit-video",
    notes: "Prompt-based video edit with auto, 480p, or 720p output.",
  },
  {
    providerKey: "FAL",
    displayName: "Krea Wan 14B - Video to Video",
    modelId: "fal-ai/krea-wan-14b/video-to-video",
    mode: "VIDEO_TO_VIDEO",
    promptField: "prompt",
    sourceVideoField: "video_url",
    sourceVideoIsArray: false,
    extraParams: { strength: 0.85 },
    docsUrl: "https://fal.ai/models/fal-ai/krea-wan-14b/video-to-video",
    notes:
      "Input video must be 16:9 and 480p. Strength ranges from 0.01 to 1.",
  },
  {
    providerKey: "FAL",
    displayName: "LTX 2.3 22B - Video to Video",
    modelId: "fal-ai/ltx-2.3-22b/video-to-video",
    mode: "VIDEO_TO_VIDEO",
    promptField: "prompt",
    sourceVideoField: "video_url",
    sourceVideoIsArray: false,
    extraParams: {
      match_video_length: true,
      generate_audio: true,
      use_multiscale: true,
    },
    docsUrl: "https://fal.ai/models/fal-ai/ltx-2.3-22b/video-to-video",
    notes:
      "Supports match_video_length, num_frames, video_size, generate_audio, and use_multiscale.",
  },
  {
    providerKey: "FAL",
    displayName: "ID V2V",
    modelId: "fal-ai/id-v2v",
    mode: "VIDEO_TO_VIDEO",
    promptField: "prompt",
    sourceVideoField: "video_url",
    sourceVideoIsArray: false,
    resolutionField: "resolution",
    resolutions: ["480p", "720p"],
    docsUrl: "https://fal.ai/models/fal-ai/id-v2v",
    notes:
      "Identity-preserving restyle with optional keyframes. Input video is reused as the first frame.",
  },
  {
    providerKey: "FAL",
    displayName: "Wan 2.2 A14B - Video to Video",
    modelId: "fal-ai/wan/v2.2-a14b/video-to-video",
    mode: "VIDEO_TO_VIDEO",
    promptField: "prompt",
    sourceVideoField: "video_url",
    sourceVideoIsArray: false,
    negativePromptField: "negative_prompt",
    aspectRatioField: "aspect_ratio",
    resolutionField: "resolution",
    extraParams: { strength: 0.85 },
    aspectRatios: ["16:9", "9:16", "1:1"],
    resolutions: ["480p", "720p"],
    docsUrl:
      "https://fal.ai/models/fal-ai/wan/v2.2-a14b/video-to-video",
    notes: "General-purpose restyle with an adjustable strength value.",
  },
  {
    providerKey: "FAL",
    displayName: "Seedance 2.0 - Reference to Video",
    modelId: "bytedance/seedance-2.0/reference-to-video",
    mode: "REFERENCE_TO_VIDEO",
    promptField: "prompt",
    sourceVideoField: "video_urls",
    sourceVideoIsArray: true,
    aspectRatioField: "aspect_ratio",
    durationField: "duration",
    durationValueType: "string",
    resolutionField: "resolution",
    aspectRatios: ["16:9", "9:16", "1:1", "4:3", "3:4", "21:9"],
    durations: [4, 5, 8, 10, 15],
    resolutions: ["480p", "720p", "1080p"],
    referenceImagesField: "image_urls",
    referenceImagesIsArray: true,
    maxReferenceImages: 9,
    referenceSyntax: {
      token: "@Image{n}",
      startIndex: 1,
      requiresMention: true,
      sourceUrl:
        "https://fal.ai/models/bytedance/seedance-2.0/reference-to-video/api",
    },
    docsUrl:
      "https://fal.ai/models/bytedance/seedance-2.0/reference-to-video",
    notes:
      "Reference-to-video with up to 9 reference images, addressed as @Image1-@Image9.",
  },
  {
    providerKey: "FAL",
    displayName: "Seedance 2.5 - Reference to Video",
    modelId: "bytedance/seedance-2.5/reference-to-video",
    mode: "REFERENCE_TO_VIDEO",
    promptField: "prompt",
    sourceVideoField: "video_urls",
    sourceVideoIsArray: true,
    aspectRatioField: "aspect_ratio",
    durationField: "duration",
    durationValueType: "string",
    resolutionField: "resolution",
    aspectRatios: ["16:9", "9:16", "1:1", "4:3", "3:4", "21:9"],
    durations: [4, 5, 8, 10, 15],
    resolutions: ["480p", "720p", "1080p"],
    referenceImagesField: "image_urls",
    referenceImagesIsArray: true,
    maxReferenceImages: 50,
    referenceSyntax: {
      token: "[Image{n}]",
      startIndex: 1,
      requiresMention: true,
      sourceUrl:
        "https://fal.ai/models/bytedance/seedance-2.5/reference-to-video/api",
    },
    docsUrl:
      "https://fal.ai/models/bytedance/seedance-2.5/reference-to-video",
    notes:
      "Reference-to-video with up to 50 total references, addressed as [Image1]-[Image50].",
  },
];

function toCapabilities(model) {
  return {
    mode: model.mode ?? "VIDEO_TO_VIDEO",
    promptField: model.promptField ?? "prompt",
    sourceVideoField: model.sourceVideoField ?? "video_url",
    sourceVideoIsArray: model.sourceVideoIsArray ?? false,
    negativePromptField: model.negativePromptField ?? null,
    aspectRatioField: model.aspectRatioField ?? null,
    durationField: model.durationField ?? null,
    durationValueType: model.durationValueType ?? "number",
    resolutionField: model.resolutionField ?? null,
    aspectRatios: model.aspectRatios ?? [],
    durations: model.durations ?? [],
    resolutions: model.resolutions ?? [],
    referenceImagesField: model.referenceImagesField ?? null,
    referenceImagesIsArray: model.referenceImagesIsArray ?? false,
    maxReferenceImages: model.maxReferenceImages ?? 0,
    referenceSyntax: model.referenceSyntax ?? null,
    extraParams: model.extraParams ?? null,
    docsUrl: model.docsUrl ?? null,
    notes: model.notes ?? null,
  };
}

for (const model of models) {
  const data = {
    providerKey: model.providerKey,
    modelId: model.modelId,
    displayName: model.displayName,
    capabilities: toCapabilities(model),
    isActive: true,
  };

  await prisma.model.upsert({
    where: {
      providerKey_modelId: {
        providerKey: model.providerKey,
        modelId: model.modelId,
      },
    },
    create: data,
    update: data,
  });

  console.log(`Seeded ${model.providerKey}/${model.modelId}`);
}

await prisma.$disconnect();
