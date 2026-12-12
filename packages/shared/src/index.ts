import { z } from 'zod';
import type { ReferenceSyntax, } from './placeholders.js';
import { placeholderKeySchema } from './placeholders.js';
import { validateInputDefaultValue } from './template-inputs.js';
import {
  referenceImageLimitsSchema,
  type ReferenceImageLimits,
} from './reference-images.js';
import {
  type ReferenceVideoLimits,
} from './reference-videos.js';
import { slugSchema } from './slug.js';
import { providerKeySchema, type ProviderKey } from './video/providers/provider-key.js';

export * from './placeholders.js';
export * from './template-inputs.js';
export * from './pricing.js';
export * from './pricing-rules.js';
export * from './provider-settings.js';
export * from './reference-images.js';
export * from './reference-videos.js';
export * from './slug.js';
export {
  providerKeySchema,
  parseProviderKey,
  isProviderKey,
  PROVIDER_KEYS,
  type ProviderKey,
} from './video/providers/provider-key.js';

// ============================================================================
// Template Input (shared between web and API)
// ============================================================================

export const inputTypeEnum = z.enum(['TEXT', 'IMAGE', 'SELECT', 'NUMBER', 'TOGGLE']);
export type InputType = z.infer<typeof inputTypeEnum>;

const mapsToUnionSchema = z.union([
  z.enum(['PROMPT_TEXT', 'REFERENCE_IMAGE', 'START_FRAME', 'END_FRAME', 'MODEL_PARAM']),
  z.enum(['prompt_text', 'reference_image', 'start_frame', 'end_frame', 'model_param']),
]);

const mapsToSchema = mapsToUnionSchema.transform((value) => value.toUpperCase() as
  | 'PROMPT_TEXT'
  | 'REFERENCE_IMAGE'
  | 'START_FRAME'
  | 'END_FRAME'
  | 'MODEL_PARAM');

export const templateInputSchema = z
  .strictObject({
    key: placeholderKeySchema,
    type: inputTypeEnum,
    label: z.string().min(1, "Display label is required"),
    helpText: z.string().optional(),
    required: z.boolean().default(true),
    sortOrder: z.number().int().nonnegative().default(0),
    config: z.record(z.any()).optional(),
    mapsTo: mapsToSchema,
    slot: z.number().int().nonnegative().optional(),
    promptHint: z.string().optional(),
  })
  .superRefine((input, ctx) => {
    const message = validateInputDefaultValue(input);
    if (message) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["config", "defaultValue"],
        message,
      });
    }
  });

export const generateVideoRequestSchema = z.object({
  templateId: z.string().uuid("Invalid template ID format"),
  inputValues: z.record(z.string(), z.any()),
});

export type TemplateInputDto = z.infer<typeof templateInputSchema>;
export type GenerateVideoRequestDto = z.infer<typeof generateVideoRequestSchema>;

// ============================================================================
// Template CRUD schemas (shared between web and API)
// ============================================================================

export const createTemplateSchema = z.object({
  name: z.string().trim().min(1, "Template name is required").max(200),
  slug: slugSchema,
  description: z.string().max(2000).optional(),
  categoryId: z.string().optional(),
  modelId: z.string().uuid("Invalid model ID format"),
  aspectRatio: z.string().min(1, "Aspect ratio is required"),
  durationSeconds: z.number().int().positive("Duration must be positive"),
  referenceVideoDurationSec: z
    .number()
    .int()
    .positive("Reference video duration must be positive")
    .optional(),
  resolution: z.string().min(1).optional(),
  creditTier: z.enum(["LITE", "STANDARD", "PREMIUM", "ULTRA"]).default("STANDARD"),
  creditCostOverride: z.number().int().nonnegative().optional(),
  accessLevel: z.enum(["FREE", "PAID"]).optional(),
  promptTemplate: z.string().min(1, "Prompt template is required").max(20_000),
  negativePrompt: z.string().max(20_000).optional(),
  previewAssetId: z.string().optional(),
  posterAssetId: z.string().optional(),
  createdBy: z.string().optional(),
  estimatedProviderCostMicros: z.number().int().nonnegative().optional(),
  publishImmediately: z.boolean().default(false),
  inputs: z.array(templateInputSchema).max(100).default([]),
});

export const updateTemplateSchema = createTemplateSchema.partial();

export const publishTemplateSchema = z.object({
  versionNumber: z.number().int().positive().optional(),
});

export type CreateTemplateInput = z.infer<typeof createTemplateSchema>;
export type UpdateTemplateInput = z.infer<typeof updateTemplateSchema>;
export type PublishTemplateInput = z.infer<typeof publishTemplateSchema>;

// ============================================================================
// Model preset schemas
// ============================================================================

const modelCapabilitiesSchema = z.record(z.any()).superRefine((value, ctx) => {
  const limits = value.referenceImageLimits;
  if (limits === undefined || limits === null) return;

  const parsed = referenceImageLimitsSchema.safeParse(limits);
  if (parsed.success) return;

  for (const issue of parsed.error.issues) {
    ctx.addIssue({
      ...issue,
      path: ['referenceImageLimits', ...issue.path],
    });
  }
});

export const createModelSchema = z.object({
  providerKey: providerKeySchema,
  modelId: z.string().min(1, "Model ID is required"),
  displayName: z.string().min(1, "Display name is required"),
  capabilities: modelCapabilitiesSchema.optional(),
  isActive: z.boolean().default(true),
});

export const updateModelSchema = createModelSchema.partial();
export type CreateModelInput = z.infer<typeof createModelSchema>;
export type UpdateModelInput = z.infer<typeof updateModelSchema>;

// ============================================================================
// Price schemas
// ============================================================================

export const createPriceSchema = z.object({
  modelId: z.string().uuid("Invalid model ID format"),
  effectiveFrom: z.string().datetime("Invalid date format"),
  pricingType: z.enum(["PER_SECOND", "PER_VIDEO", "PER_MEGAPIXEL", "PER_1K_TOKENS", "CUSTOM"]).default("PER_SECOND"),
  billingBasis: z.enum(["OUTPUT", "INPUT", "INPUT_AND_OUTPUT"]).default("OUTPUT"),
  resolution: z.string().min(1, "Resolution is required").optional(),
  audio: z.boolean().default(false),
  pricePerUnitMicros: z.number().int().nonnegative("Price per unit micros must be non-negative"),
  pricingConfig: z.record(z.string(), z.any()).optional(),
  variantKey: z.string().min(1, "Variant key is required").default("default"),
  effectiveTo: z.string().datetime("Invalid date format").optional(),
});

export const updatePriceSchema = z.object({
  effectiveFrom: z.string().datetime("Invalid date format").optional(),
  pricingType: z.enum(["PER_SECOND", "PER_VIDEO", "PER_MEGAPIXEL", "PER_1K_TOKENS", "CUSTOM"]).optional(),
  billingBasis: z.enum(["OUTPUT", "INPUT", "INPUT_AND_OUTPUT"]).optional(),
  resolution: z.string().min(1, "Resolution is required").optional(),
  audio: z.boolean().optional(),
  pricePerUnitMicros: z.number().int().nonnegative("Price per unit micros must be non-negative").optional(),
  pricingConfig: z.record(z.string(), z.any()).optional(),
  variantKey: z.string().min(1, "Variant key is required").optional(),
  effectiveTo: z.string().datetime("Invalid date format").optional(),
});

export type CreatePriceInput = z.infer<typeof createPriceSchema>;
export type UpdatePriceInput = z.infer<typeof updatePriceSchema>;

export const createPricingSettingsSchema = z.object({
  creditsPerUsd: z.number().int().positive("Credits per USD must be positive").default(100),
  defaultMarkupPercent: z.number().int().min(0).max(1000).default(30),
  effectiveFrom: z.string().datetime("Invalid date format"),
  effectiveTo: z.string().datetime("Invalid date format").optional(),
  createdBy: z.string().uuid("Invalid createdBy format"),
});

export const updatePricingSettingsSchema = z.object({
  creditsPerUsd: z.number().int().positive("Credits per USD must be positive").optional(),
  defaultMarkupPercent: z.number().int().min(0).max(1000).optional(),
  effectiveFrom: z.string().datetime("Invalid date format").optional(),
  effectiveTo: z.string().datetime("Invalid date format").optional(),
  createdBy: z.string().uuid("Invalid createdBy format").optional(),
});

export type CreatePricingSettingsInput = z.infer<typeof createPricingSettingsSchema>;
export type UpdatePricingSettingsInput = z.infer<typeof updatePricingSettingsSchema>;

export const createMarkupOverrideSchema = z.object({
  modelId: z.string().uuid("Invalid model ID format"),
  markupPercent: z.number().int().min(0).max(1000),
  effectiveFrom: z.string().datetime("Invalid date format"),
  effectiveTo: z.string().datetime("Invalid date format").optional(),
  createdBy: z.string().uuid("Invalid createdBy format"),
});

export const updateMarkupOverrideSchema = z.object({
  markupPercent: z.number().int().min(0).max(1000).optional(),
  effectiveFrom: z.string().datetime("Invalid date format").optional(),
  effectiveTo: z.string().datetime("Invalid date format").optional(),
  createdBy: z.string().uuid("Invalid createdBy format").optional(),
});

export type CreateMarkupOverrideInput = z.infer<typeof createMarkupOverrideSchema>;
export type UpdateMarkupOverrideInput = z.infer<typeof updateMarkupOverrideSchema>;

export const pricingPreviewRequestSchema = z.object({
  modelId: z.string().uuid("Invalid model ID format"),
  accessLevel: z.enum(["FREE", "PAID"]).default("FREE"),
  settings: z.object({
    duration: z.number().int().nonnegative("Duration must be non-negative").optional(),
    resolution: z.string().optional(),
    audio: z.boolean().optional(),
    aspectRatio: z.string().optional(),
    hasReferenceVideo: z.boolean().optional(),
    referenceVideoDurationSec: z
      .number()
      .int()
      .positive("Reference video duration must be positive")
      .optional(),
  }),
});

export type PricingPreviewRequest = z.infer<typeof pricingPreviewRequestSchema>;

// ============================================================================
// Category schemas
// ============================================================================

export const createCategorySchema = z.object({
  slug: z.string().min(1, "Slug is required"),
  name: z.string().min(1, "Name is required"),
  sortOrder: z.number().int().default(0),
});

export const updateCategorySchema = createCategorySchema.partial();
export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;

// ============================================================================
// Credit tier schemas
// ============================================================================

export const createCreditTierSchema = z.object({
  name: z.string().min(1, "Name is required"),
  credits: z.number().int().positive("Credits must be positive"),
});

export const updateCreditTierSchema = createCreditTierSchema.partial();
export type CreateCreditTierInput = z.infer<typeof createCreditTierSchema>;
export type UpdateCreditTierInput = z.infer<typeof updateCreditTierSchema>;

// ============================================================================
// Upload schemas
// ============================================================================

export const uploadKindSchema = z.enum([
  "source_video",
  "preview_video",
  "reference_image",
  "poster",
  "output",
]);
export type UploadKind = z.infer<typeof uploadKindSchema>;

export const allowedUploadContentTypes = [
  "video/mp4",
  "video/quicktime",
  "video/webm",
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
] as const;

export const uploadPresignSchema = z.object({
  fileName: z.string().trim().min(1).max(255),
  contentType: z.enum(allowedUploadContentTypes),
  kind: uploadKindSchema,
  modelId: z.string().trim().min(1).max(255).optional(),
  size: z
    .number()
    .int()
    .positive()
    .max(250 * 1024 * 1024)
    .optional(),
});

export const uploadCompleteSchema = z.object({
  key: z.string().trim().min(1).max(1024),
});

export type UploadPresignInput = z.infer<typeof uploadPresignSchema>;
export type UploadCompleteInput = z.infer<typeof uploadCompleteSchema>;

export interface UploadPresignResult {
  key: string;
  uploadUrl: string;
  publicUrl: string;
  expiresIn: number;
}

export interface UploadCompleteResult {
  assetId: string;
  key: string;
  publicUrl: string;
  size: number | null;
  contentType: string | null;
  width: number | null;
  height: number | null;
  format: string | null;
}

// ============================================================================
// Type aliases (shared between web and API)
// ============================================================================

export type TemplateInputType = "TEXT" | "IMAGE" | "SELECT" | "NUMBER" | "TOGGLE";
export type TemplateMapsToKind = "PROMPT_TEXT" | "REFERENCE_IMAGE" | "START_FRAME" | "END_FRAME" | "MODEL_PARAM";
export type AssetKind = "PREVIEW" | "POSTER" | "OUTPUT" | "THUMBNAIL";
export type AssetBucket = "PUBLIC" | "PRIVATE";
export type AssetModerationStatus = "PENDING" | "APPROVED" | "REJECTED";
export type CreditTierName = "LITE" | "STANDARD" | "PREMIUM" | "ULTRA";
export type AccessLevel = "FREE" | "PAID";
export type TemplateStatus = "DRAFT" | "TESTING" | "PUBLISHED" | "ARCHIVED";
export type SubscriptionStatus = "ACTIVE" | "CANCELED" | "PAST_DUE" | "PAUSED";
export type BillingProvider = "STRIPE";
export type CreditBucketType = "SUBSCRIPTION" | "PURCHASE";
export type GenerationStatus = "QUEUED" | "SUBMITTING" | "AMBIGUOUS_SUBMISSION" | "PROCESSING" | "FINALIZING" | "COMPLETED" | "FAILED" | "CANCELLED";
export type OutboxEventStatus = "PENDING" | "PUBLISHED" | "FAILED";
export type TemplateVersionState = "DRAFT" | "PUBLISHED" | "ARCHIVED";
export type ProviderModelStatus = "ACTIVE" | "INACTIVE";

// ============================================================================
// Account enums (shared between web and API)
// ============================================================================

// 1. Remplacement pour Role
export const Role = {
  USER: "USER",
  TEMPLATE_EDITOR: "TEMPLATE_EDITOR",
  MODERATOR: "MODERATOR",
  SUPPORT: "SUPPORT",
  ADMIN: "ADMIN",
} as const;

// Extrait le type TypeScript automatiquement pour vos fonctions existantes
export type Role = typeof Role[keyof typeof Role];


// 2. Remplacement pour Status
export const Status = {
  ACTIVE: "ACTIVE",
  SUSPENDED: "SUSPENDED",
  BANNED: "BANNED",
} as const;

export type Status = typeof Status[keyof typeof Status];

// ============================================================================
// Permission-based RBAC (single source of truth for both NestJS and Next.js)
// ============================================================================

export type Permission =
  | "users:read"
  | "users:manage_roles"
  | "users:suspend"
  | "templates:read"
  | "templates:create"
  | "templates:update"
  | "templates:publish"
  | "templates:unpublish"
  | "templates:delete"
  | "moderation:read"
  | "moderation:action"
  | "moderation:suspend_users"
  | "generations:read"
  | "generations:read_all"
  | "support:access"
  | "support:credits_grant"
  | "settings:manage"
  | "billing:manage"
  | "audit_logs:read"
  | "assets:read"
  | "categories:read"
  | "models:read"
  | "providers:manage";

export const ALL_PERMISSIONS: Permission[] = [
  "users:read",
  "users:manage_roles",
  "users:suspend",
  "templates:read",
  "templates:create",
  "templates:update",
  "templates:publish",
  "templates:unpublish",
  "templates:delete",
  "moderation:read",
  "moderation:action",
  "moderation:suspend_users",
  "generations:read",
  "generations:read_all",
  "support:access",
  "support:credits_grant",
  "settings:manage",
  "billing:manage",
  "audit_logs:read",
  "assets:read",
  "categories:read",
  "models:read",
  "providers:manage",
];

export const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  ADMIN: [...ALL_PERMISSIONS],
  TEMPLATE_EDITOR: [
    "templates:read",
    "templates:create",
    "templates:update",
    "templates:publish",
    "templates:unpublish",
    "assets:read",
    "categories:read",
    "models:read",
  ],
  MODERATOR: [
    "templates:read",
    "moderation:read",
    "moderation:action",
    "moderation:suspend_users",
    "generations:read_all",
    "categories:read",
    "models:read",
  ],
  SUPPORT: [
    "users:read",
    "generations:read_all",
    "support:access",
    "support:credits_grant",
    "categories:read",
    "models:read",
  ],
  USER: [],
};

export function hasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export function hasAnyPermission(role: Role, permissions: Permission[]): boolean {
  const rolePermissions = new Set(ROLE_PERMISSIONS[role] ?? []);
  return permissions.some((p) => rolePermissions.has(p));
}

export function hasAllPermissions(role: Role, permissions: Permission[]): boolean {
  const rolePermissions = new Set(ROLE_PERMISSIONS[role] ?? []);
  return permissions.every((p) => rolePermissions.has(p));
}


// ============================================================================
// Model registry / template presentation types (shared between web and API)
// ============================================================================

export type TemplateMode =
  | "TEXT_TO_VIDEO"
  | "IMAGE_TO_VIDEO"
  | "VIDEO_TO_VIDEO"
  | "REFERENCE_TO_VIDEO";

export interface TemplateSettings {
  previewVideoUrl?: string;
  posterUrl?: string;
  category?: string;
  views?: string;
  aspectRatio?: string;
  tags?: string[];
  [key: string]: any;
}

export interface TemplateInputConfig {
  key: string;
  type: string;
  label: string;
  help_text?: string;
  helpText?: string;
  required: boolean;
  sort_order?: number;
  sortOrder?: number;
  config?: {
    options?: string[];
    min?: number;
    max?: number;
    step?: number;
    maxLength?: number;
    placeholder?: string;
    defaultValue?: any;
    [key: string]: any;
  };
  maps_to?: {
    kind: string;
    slot?: number;
    prompt_hint?: string;
    parameter_key?: string;
    fragment?: string;
  };
  mapsTo?: string;
}

export interface ModelCapabilities {
  mode: TemplateMode;
  promptField: string;
  sourceVideoField?: string | null;
  sourceVideoIsArray: boolean;
  maxReferenceVideos?: number | null;
  referenceVideosLimits?: ReferenceVideoLimits | null;
  negativePromptField?: string | null;
  aspectRatioField?: string | null;
  durationField?: string | null;
  durationValueType: "number" | "string";
  /** Omit the template duration when a source/reference video is submitted. */
  omitDurationWhenSourceVideo?: boolean;
  resolutionField?: string | null;
  aspectRatios: string[];
  durations: Array<string | number>;
  resolutions: string[];
  referenceImagesField?: string | null;
  referenceImagesIsArray?: boolean;
  maxReferenceImages?: number;
  referenceImageLimits?: ReferenceImageLimits | null;
  referenceSyntax?: ReferenceSyntax | null;
  extraParams?: Record<string, any> | null;
  docsUrl?: string | null;
  notes?: string | null;
  [key: string]: any;
}

export interface ProviderModel {
  id: string;
  providerKey: ProviderKey;
  modelId: string;
  displayName: string;
  capabilities: ModelCapabilities;
  isActive: boolean;
  createdAt: string | Date;
  updatedAt: string | Date;
}

export interface CreateProviderModelInput {
  providerKey?: ProviderKey;
  displayName: string;
  modelId: string;
  capabilities?: Partial<ModelCapabilities>;
  isActive?: boolean;
}

export type UpdateProviderModelInput = Partial<CreateProviderModelInput>;

export type ProviderModelResponse = ProviderModel;

export type ModelPricingType = "PER_SECOND" | "PER_VIDEO" | "PER_MEGAPIXEL" | "PER_1K_TOKENS" | "CUSTOM";
export type ModelBillingBasis = "OUTPUT" | "INPUT" | "INPUT_AND_OUTPUT";

// A JSON value, shaped to accept what Prisma returns for Json columns
export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue | undefined };

export interface ModelPrice {
  id: string;
  modelId: string;
  pricingType: ModelPricingType;
  billingBasis: ModelBillingBasis;
  resolution?: string | null;
  audio?: boolean | null;
  pricePerUnitMicros: number;
  pricingConfig?: JsonValue;
  variantKey: string;
  effectiveFrom: string | Date;
  effectiveTo?: string | Date | null;
  createdAt: string | Date;
  updatedAt: string | Date;
}

export interface PlatformPricingSettings {
  id: string;
  creditsPerUsd: number;
  defaultMarkupPercent: number;
  effectiveFrom: string | Date;
  effectiveTo?: string | Date | null;
  createdBy: string;
  createdAt: string | Date;
  updatedAt: string | Date;
}

export interface ModelMarkupOverride {
  id: string;
  modelId: string;
  markupPercent: number;
  effectiveFrom: string | Date;
  effectiveTo?: string | Date | null;
  createdBy: string;
  createdAt: string | Date;
  updatedAt: string | Date;
}

export interface PricingSnapshot {
  modelId: string;
  matchedPriceId: string | null;
  matchedPriceVariantKey: string | null;
  pricingType: ModelPricingType;
  billingBasis: ModelBillingBasis;
  billableUnits: number;
  resolution?: string | null;
  durationSeconds: number;
  hasReferenceVideo?: boolean;
  referenceVideoSeconds?: number | null;
  billableInputSeconds?: number;
  billableOutputSeconds?: number;
  matchedPricingRuleId?: string | null;
  audio?: boolean | null;
  providerCostMicros: number;
  markupPercent: number;
  customerPriceMicros: number;
  creditsPerUsd: number;
  creditsCharged: number;
  accessLevel: AccessLevel;
  pricingSettingsVersionId: string | null;
  markupSource: "global" | "model-specific" | null;
  advancedOverrideApplied: boolean;
  overrideReason?: string | null;
}

export interface PricingPreviewResponse {
  status: "CONFIGURED" | "PRICING_NOT_CONFIGURED";
  pricingType?: ModelPricingType;
  providerCostMicros?: number;
  providerCostUsd?: number;
  markupPercent?: number;
  customerPriceUsd?: number;
  creditsPerGeneration?: number;
  creditConversion?: number;
  matchedPriceId?: string | null;
  matchedPriceVariantKey?: string | null;
  hasReferenceVideo?: boolean;
  referenceVideoSeconds?: number | null;
  billableInputSeconds?: number;
  billableOutputSeconds?: number;
  matchedPricingRuleId?: string | null;
  error?: string;
  customerPriceMicros?: number;
}

export interface CreditTier {
  id: string;
  name: string;
  credits: number;
  effectiveFrom?: string | Date;
  createdAt: string | Date;
}

export interface OutboxEvent {
  id: string;
  jobType: string;
  generationId?: string | null;
  payload: Record<string, any>;
  status: OutboxEventStatus;
  attempts: number;
  maxAttempts: number;
  nextRunAt: string | Date;
  createdAt: string | Date;
  updatedAt: string | Date;
  lockedAt?: string | Date | null;
  lockedBy?: string | null;
}

export interface Category {
  id: string;
  slug: string;
  name: string;
  sortOrder: number;
  createdAt: string | Date;
  updatedAt: string | Date;
}

export interface Asset {
  id: string;
  owner: string;
  kind: AssetKind;
  bucket: AssetBucket;
  storageKey: string;
  mimeType: string;
  size: number;
  moderationStatus: AssetModerationStatus;
  createdAt: string | Date;
}

export interface AuditLog {
  id: string;
  actor: string;
  action: string;
  entity: string;
  entityId: string;
  before: Record<string, any> | null;
  after: Record<string, any> | null;
  createdAt: string | Date;
}

// ============================================================================
// Admin API response types (shared between web and API)
// ============================================================================

export interface AdminTemplateVersion {
  id: string;
  templateId: string;
  versionNumber: number;
  name: string;
  description: string | null;
  previewAssetId?: string | null;
  posterAssetId?: string | null;
  providerKey?: ProviderKey;
  modelId: string;
  capabilities?: ModelCapabilities | null;
  mode?: TemplateMode;
  sourceVideoUrl?: string | null;
  previewVideoUrl?: string | null;
  posterUrl?: string | null;
  previewUrl?: string | null;
  aspectRatio: string;
  durationSeconds: number;
  durationSec?: number;
  resolution?: string;
  creditCost: number;
  creditTier?: CreditTierName;
  creditCostOverride?: number | null;
  accessLevel: AccessLevel | "FREE";
  promptTemplate: string;
  negativePrompt: string | null;
  modelParams?: Record<string, any> | null;
  referenceVideoDurationSec?: number | null;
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
    slot?: number | null;
    promptHint?: string | null;
  }>;
  state?: TemplateVersionState;
  status?: string;
  publishedAt?: string | Date | null;
  createdAt: string | Date;
  updatedAt?: string | Date;
  customerCostMicros: number;
  estimatedProviderCostMicros: number;
}

export interface AdminTemplate {
  id: string;
  slug: string;
  categoryId?: string | null;
  category?: {
    id: string;
    slug: string;
    name: string;
  } | null;
  status: TemplateStatus;
  featured?: boolean;
  publishedVersionId?: string | null;
  draftVersionId?: string | null;
  createdAt: string | Date;
  updatedAt: string | Date;
  activeVersion?: AdminTemplateVersion | null;
  draftVersion?: AdminTemplateVersion | null;
  versions?: AdminTemplateVersion[];
  generationCount?: number;
  accessLevel: AccessLevel;
  customerCostMicros: number;
  creditCost: number;
  estimatedProviderCostMicros: number
}

export interface PaginatedResponse<T> {
  items: T[];
  nextCursor: string | null;
}

export interface PaginatedAdminTemplates extends PaginatedResponse<AdminTemplate> {
  counts: Partial<Record<TemplateStatus, number>>;
}

export interface GenerationSummary {
  total: number;
  completed: number;
  active: number;
  failed: number;
  creditsUsed: number;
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
  status: GenerationStatus;
  modelId: string;
  providerKey: ProviderKey;
  providerRequestId?: string | null;
  creditsReserved: number;
  creditsSpent: number;
  inputValuesJson?: Record<string, any>;
  outputAssetId?: string | null;
  outputAsset?: {
    id: string;
    storageKey: string;
    mimeType: string;
  } | null;
  outputUrl?: string | null;
  failureReason?: string | null;
  attemptSubmitting: number;
  attemptPolling: number;
  attemptFinalizing: number;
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

// ============================================================================
// Subscription plans
// ============================================================================

export interface SubscriptionPlan {
  id: string;
  name: string;
  displayName: string;
  description?: string;
  priceCents: number;
  interval: string;
  intervalCount: number;
  creditsPerMonth: number;
  features?: unknown;
  isActive: boolean;
  isPublic: boolean;
  sortOrder: number;
  createdAt: string | Date;
  updatedAt: string | Date;
}

export interface UserSubscription {
  id: string;
  userId: string;
  planId: string;
  plan?: SubscriptionPlan;
  status: SubscriptionStatus;
  currentPeriodStart: string | Date;
  currentPeriodEnd: string | Date;
  creditsGrantedThisPeriod: number;
  creditsUsedThisPeriod: number;
  provider: BillingProvider;
  providerCustomerId?: string | null;
  providerSubscriptionId?: string | null;
  cancelAtPeriodEnd: boolean;
  createdAt: string | Date;
  updatedAt: string | Date;
}

export interface CreditBucket {
  id: string;
  userId: string;
  type: CreditBucketType;
  initialAmount: number;
  remainingAmount: number;
  expiresAt?: string | Date | null;
  sourceType: string;
  sourceId?: string | null;
  idempotencyKey: string;
  createdAt: string | Date;
  updatedAt: string | Date;
}

export interface CreditGrant {
  id: string;
  userId: string;
  subscriptionId?: string | null;
  bucketId?: string | null;
  credits: number;
  type: string;
  reason?: string | null;
  referenceType?: string | null;
  referenceId?: string | null;
  expiresAt?: string | Date | null;
  createdAt: string | Date;
  idempotencyKey: string;
}

export interface CreditPack {
  id: string;
  name: string;
  credits: number;
  priceCents: number;
  isActive: boolean;
  sortOrder: number;
  createdAt: string | Date;
}

export interface BillingPrice {
  id: string;
  planId?: string | null;
  creditPackId?: string | null;
  provider: BillingProvider;
  providerPriceId: string;
  currency: string;
  amountCents: number;
  interval?: string | null;
  isActive: boolean;
  createdAt: string | Date;
  updatedAt: string | Date;
}

export interface DailyFreeGeneration {
  id: string;
  userId: string;
  date: string | Date;
  count: number;
  spendingMicros: number;
}

export interface BillingWebhookEvent {
  id: string;
  provider: BillingProvider;
  providerEventId: string;
  eventType: string;
  processedAt?: string | Date | null;
  createdAt: string | Date;
}

// ============================================================================
// Subscription plan schemas
// ============================================================================

export const createSubscriptionPlanSchema = z.object({
  name: z.string().min(1, "Plan name is required"),
  displayName: z.string().min(1, "Display name is required"),
  description: z.string().optional(),
  priceCents: z.number().int().nonnegative("Price must be non-negative"),
  interval: z.enum(["MONTH", "YEAR", "NONE"]).default("MONTH"),
  intervalCount: z.number().int().positive().default(1),
  creditsPerMonth: z.number().int().nonnegative().default(0),
  features: z.record(z.any()).optional(),
  isActive: z.boolean().default(true),
  isPublic: z.boolean().default(true),
  sortOrder: z.number().int().default(0),
});

export const updateSubscriptionPlanSchema = createSubscriptionPlanSchema.partial();

export type CreateSubscriptionPlanInput = z.infer<typeof createSubscriptionPlanSchema>;
export type UpdateSubscriptionPlanInput = z.infer<typeof updateSubscriptionPlanSchema>;

// ============================================================================
// Credit pack schemas
// ============================================================================

export const createCreditPackSchema = z.object({
  name: z.string().min(1, "Pack name is required"),
  credits: z.number().int().positive("Credits must be positive"),
  priceCents: z.number().int().positive("Price must be positive"),
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().default(0),
});

export const updateCreditPackSchema = createCreditPackSchema.partial();

export type CreateCreditPackInput = z.infer<typeof createCreditPackSchema>;
export type UpdateCreditPackInput = z.infer<typeof updateCreditPackSchema>;

// ============================================================================
// Billing price schemas
// ============================================================================

export const createBillingPriceSchema = z.object({
  planId: z.string().uuid().optional(),
  creditPackId: z.string().uuid().optional(),
  provider: z.enum(["STRIPE"]),
  providerPriceId: z.string().min(1, "Provider price ID is required"),
  currency: z.string().default("usd"),
  amountCents: z.number().int().nonnegative(),
  interval: z.string().optional(),
  isActive: z.boolean().default(true),
});

export const updateBillingPriceSchema = createBillingPriceSchema.partial();

export type CreateBillingPriceInput = z.infer<typeof createBillingPriceSchema>;
export type UpdateBillingPriceInput = z.infer<typeof updateBillingPriceSchema>;

export type CheckoutSessionResponse = {
  sessionId: string;
  sessionUrl: string;
};

export type CreateCheckoutSessionInput = {
  type: "subscription" | "credit-pack";
  planId?: string;
  creditPackId?: string;
};

