import { z } from 'zod';

// 1. Define allowed input types for your video templates
export const inputTypeEnum = z.enum(['IMAGE', 'TEXT', 'SELECT', 'NUMBER', 'TOGGLE']);
export type InputType = z.infer<typeof inputTypeEnum>;

// 2. Schema for a single template input defined by the admin
export const templateInputSchema = z.object({
  key: z.string().min(1, "Key identifier is required (e.g., 'character_1')"),
  type: inputTypeEnum,
  label: z.string().min(1, "Display label is required"),
  helpText: z.string().optional(),
  required: z.boolean().default(true),
  sortOrder: z.number().default(0),
  config: z.record(z.any()).optional(), // For dropdown choices, max lengths, etc.
  mapsTo: z.object({
    kind: z.enum(['prompt_text', 'reference_image', 'start_frame']),
    slot: z.number().optional(),
    promptHint: z.string().optional(),
  }).optional(),
});

export type TemplateInputDto = z.infer<typeof templateInputSchema>;

// 3. Schema for validating user-submitted generation inputs against a template
export const generateVideoRequestSchema = z.object({
  templateId: z.string().uuid("Invalid template ID format"),
  inputValues: z.record(z.string(), z.any()), // Dynamic key-value pairs provided by the user
});

export type GenerateVideoRequestDto = z.infer<typeof generateVideoRequestSchema>;

// Admin API response types
export type TemplateInputType = "image" | "text" | "select" | "number" | "toggle" | "audio";

export type TemplateMapsToKind =
  | "prompt_text"
  | "reference_image"
  | "start_frame"
  | "parameter"
  | "conditional_prompt_fragment";

export interface TemplateInputConfig {
  key: string;
  type: TemplateInputType;
  label: string;
  help_text?: string;
  required: boolean;
  sort_order: number;
  config?: {
    options?: string[];
    min?: number;
    max?: number;
    step?: number;
    defaultValue?: any;
    [key: string]: any;
  };
  maps_to: {
    kind: TemplateMapsToKind;
    slot?: number;
    prompt_hint?: string;
    parameter_key?: string;
    fragment?: string;
  };
}

export interface TemplateSettings {
  previewVideoUrl?: string;
  posterUrl?: string;
  category?: string;
  views?: string;
  aspectRatio?: string;
  tags?: string[];
  [key: string]: any;
}

export type TemplateMode =
  | "TEXT_TO_VIDEO"
  | "IMAGE_TO_VIDEO"
  | "VIDEO_TO_VIDEO"
  | "REFERENCE_TO_VIDEO";

export type ProviderModelStatus = "ACTIVE" | "INACTIVE";

export interface ProviderModel {
  id: string;
  providerKey: string;
  displayName: string;
  modelId: string;
  mode: TemplateMode;
  status: ProviderModelStatus;
  promptField: string;
  sourceVideoField?: string | null;
  sourceVideoIsArray: boolean;
  negativePromptField?: string | null;
  aspectRatioField?: string | null;
  durationField?: string | null;
  durationValueType: string;
  resolutionField?: string | null;
  aspectRatios: string[];
  durations: Array<string | number>;
  resolutions: string[];
  extraParams?: Record<string, any> | null;
  docsUrl?: string | null;
  notes?: string | null;
  createdAt: string | Date;
  updatedAt: string | Date;
}

export interface CreateProviderModelInput {
  providerKey?: string;
  displayName: string;
  modelId: string;
  mode?: TemplateMode;
  status?: ProviderModelStatus;
  promptField?: string;
  sourceVideoField?: string | null;
  sourceVideoIsArray?: boolean;
  negativePromptField?: string | null;
  aspectRatioField?: string | null;
  durationField?: string | null;
  durationValueType?: string;
  resolutionField?: string | null;
  aspectRatios?: string[];
  durations?: Array<string | number>;
  resolutions?: string[];
  extraParams?: Record<string, any> | null;
  docsUrl?: string | null;
  notes?: string | null;
}

export type UpdateProviderModelInput = Partial<CreateProviderModelInput>;

export interface CreateTemplateInput {
  name: string;
  slug?: string;
  description?: string;
  categoryId?: string;
  category?: string;
  providerKey?: string;
  modelId?: string;
  mode?: TemplateMode;
  aspectRatio?: string;
  durationSeconds?: number;
  creditCost: number;
  promptTemplate: string;
  negativePrompt?: string;
  sourceVideoUrl?: string;
  previewVideoUrl?: string;
  posterUrl?: string;
  publishImmediately?: boolean;
  inputs?: TemplateInputConfig[];
  settingsJson?: TemplateSettings;
  providerBindingsJson?: Record<string, any>;
}

export interface UpdateTemplateInput {
  name?: string;
  slug?: string;
  description?: string;
  categoryId?: string;
  category?: string;
  providerKey?: string;
  modelId?: string;
  mode?: TemplateMode;
  aspectRatio?: string;
  durationSeconds?: number;
  creditCost?: number;
  promptTemplate?: string;
  negativePrompt?: string;
  sourceVideoUrl?: string;
  previewVideoUrl?: string;
  posterUrl?: string;
  publishImmediately?: boolean;
  inputs?: TemplateInputConfig[];
  settingsJson?: TemplateSettings;
  providerBindingsJson?: Record<string, any>;
}

export interface PublishTemplateInput {
  templateId?: string;
  versionNumber?: number;
}

export interface AdminTemplateVersion {
  id: string;
  templateId: string;
  versionNumber: number;
  name: string;
  description: string;
  previewAssetId?: string | null;
  providerKey: string;
  modelId: string;
  mode: TemplateMode;
  sourceVideoUrl?: string | null;
  previewVideoUrl?: string | null;
  posterUrl?: string | null;
  aspectRatio: string;
  durationSeconds: number;
  creditCost: number;
  promptTemplate: string;
  negativePrompt: string;
  settingsJson?: TemplateSettings | null;
  inputSchemaJson?: TemplateInputConfig[] | any;
  providerBindingsJson?: Record<string, any> | null;
  inputs?: Array<{
    id?: string;
    key: string;
    type: string;
    label: string;
    helpText?: string | null;
    required: boolean;
    sortOrder: number;
    configJson?: any;
    mapsToJson?: any;
    config?: any;
    mapsTo?: any;
  }>;
  status: string;
  publishedAt?: string | Date | null;
  createdAt: string | Date;
  updatedAt: string | Date;
}

export interface AdminTemplate {
  id: string;
  slug: string;
  categoryId?: string | null;
  status: "DRAFT" | "PUBLISHED" | "UNPUBLISHED" | "ARCHIVED";
  publishedVersionId?: string | null;
  createdAt: string | Date;
  updatedAt: string | Date;
  activeVersion?: AdminTemplateVersion | null;
  versions?: AdminTemplateVersion[];
  generationCount?: number;
}

export interface AdminStats {
  users: number;
  templates: number;
  publishedTemplates: number;
  draftTemplates: number;
  generations: number;
  completedGenerations: number;
  failedGenerations: number;
  activeGenerations: number;
  recentGenerations: Array<{
    id: string;
    status: string;
    createdAt: string | Date;
    user?: { email?: string };
    template?: { slug?: string };
    templateVersion?: { name?: string; modelId?: string };
  }>;
  recentTemplates: Array<{
    id: string;
    slug: string;
    status: string;
    name: string;
    updatedAt: string | Date;
  }>;
}

export interface AdminGeneration {
  id: string;
  userId: string;
  templateId: string;
  templateVersionId: string;
  status: string;
  modelId: string;
  providerKey: string;
  creditsReserved: number;
  creditsSpent: number;
  inputValuesJson?: Record<string, any>;
  outputAssetId?: string | null;
  outputAsset?: {
    id: string;
    storageKey: string;
    mimeType: string;
  } | null;
  user?: {
    id: string;
    email: string;
    role: string;
  };
  template?: {
    id: string;
    slug: string;
  };
  templateVersion?: {
    name: string;
    modelId: string;
    durationSeconds: number;
    creditCost: number;
  };
  createdAt: string | Date;
  completedAt?: string | Date | null;
}

export interface AdminUser {
  id: string;
  email: string;
  role: string;
  status: string;
  createdAt: string | Date;
  generationsCount?: number;
  uploadsCount?: number;
}

export interface AdminLoginInput {
  email: string;
  password: string;
}

export interface AdminLoginResult {
  userId: string;
  id: string;
  email: string;
  role: string;
  token?: string;
}

export interface AdminSession {
  userId: string;
  email: string;
  role: string;
  token: string;
  loggedInAt: string;
}

export interface GenerateVideoJobPayload {
  generationId: string;
  priority?: number;
}

export interface NormalizedGenerationRequest {
  generationId: string;
  templateId: string;
  templateVersionId: string;
  providerKey: string;
  modelId: string;
  aspectRatio: string;
  durationSeconds: number;
  prompt: string;
  negativePrompt?: string;
  referenceImages: Array<{ url: string; role: string }>;
  parameters: Record<string, any>;
  seed?: number;
}

export interface ProviderJob {
  providerJobId: string;
  status: string;
  raw?: any;
}

export interface ProviderJobStatus {
  status: "queued" | "processing" | "succeeded" | "failed" | "cancelled";
  progress?: number;
  error?: string;
  raw?: any;
}

export interface ProviderResult {
  url: string;
  durationSeconds?: number;
  width?: number;
  height?: number;
  raw?: any;
}

export interface ModelCapabilitiesInterface {
  providerKey: string;
  modelId: string;
  supportedAspectRatios: string[];
  supportedDurations: number[];
  maxReferenceImages: number;
  supportedModes: string[];
  supportsSeed: boolean;
  supportsWebhook: boolean;
}

export enum UserRole {
  USER = "USER",
  MODERATOR = "MODERATOR",
  ADMIN = "ADMIN",
}

export enum TemplateStatus {
  DRAFT = "DRAFT",
  PUBLISHED = "PUBLISHED",
  UNPUBLISHED = "UNPUBLISHED",
  ARCHIVED = "ARCHIVED",
}

export enum GenerationStatus {
  QUEUED = "QUEUED",
  VALIDATING = "VALIDATING",
  SUBMITTED = "SUBMITTED",
  PROCESSING = "PROCESSING",
  DOWNLOADING = "DOWNLOADING",
  POST_PROCESSING = "POST_PROCESSING",
  COMPLETED = "COMPLETED",
  FAILED = "FAILED",
  CANCELLED = "CANCELLED",
  RETRY_QUEUED = "RETRY_QUEUED",
}

export enum ProviderKey {
  FAL = "FAL",
}
