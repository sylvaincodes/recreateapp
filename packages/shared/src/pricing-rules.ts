import { z } from "zod";
import type { ModelBillingBasis } from "./index.js";

/**
 * Describes how a price is converted into billable seconds and micros.
 *
 * This is stored in `ModelPrice.pricingConfig` so provider-specific rules can
 * be added without a schema migration. The top-level price columns remain the
 * backward-compatible fallback when no rules are configured.
 */
export const pricingBillingBasisSchema = z.enum([
  "OUTPUT",
  "INPUT",
  "INPUT_AND_OUTPUT",
]);

export const pricingRuleModeSchema = z.enum([
  "per_second",
  "separate",
  "fixed",
]);

export const pricingRuleSchema = z
  .object({
    id: z.string().min(1).optional(),
    when: z
      .object({
        hasReferenceVideo: z.boolean(),
      })
      .default({ hasReferenceVideo: false }),
    /**
     * Uses the same values as `ModelPrice.billingBasis`. When omitted, the
     * price row's top-level `billingBasis` is used.
     */
    billingBasis: pricingBillingBasisSchema.optional(),
    mode: pricingRuleModeSchema.default("per_second"),
    rateMicros: z.number().int().nonnegative().optional(),
    inputRateMicros: z.number().int().nonnegative().optional(),
    outputRateMicros: z.number().int().nonnegative().optional(),
    fixedMicros: z.number().int().nonnegative().optional(),
  })
  .superRefine((rule, ctx) => {
    if (rule.mode === "separate") {
      if (rule.inputRateMicros === undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["inputRateMicros"],
          message: "inputRateMicros is required for separate billing",
        });
      }
      if (rule.outputRateMicros === undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["outputRateMicros"],
          message: "outputRateMicros is required for separate billing",
        });
      }
      return;
    }

    if (rule.mode === "fixed") {
      if (rule.fixedMicros === undefined && rule.rateMicros === undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["fixedMicros"],
          message: "fixedMicros or rateMicros is required for fixed billing",
        });
      }
      return;
    }

    if (rule.rateMicros === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["rateMicros"],
        message: "rateMicros is required for per-second billing",
      });
    }
  });

export const pricingRulesConfigSchema = z.object({
  version: z.literal(1).default(1),
  rules: z.array(pricingRuleSchema).min(1),
});

export type PricingRuleMode = z.infer<typeof pricingRuleModeSchema>;
export type PricingRule = z.infer<typeof pricingRuleSchema>;
export type PricingRulesConfig = z.infer<typeof pricingRulesConfigSchema>;

export interface PricingContext {
  hasReferenceVideo?: boolean;
  referenceVideoSeconds?: number | null;
}

export interface TemplatePricingContextInput {
  capabilities?: { sourceVideoField?: string | null } | null;
  previewAssetId?: string | null;
  /** First-class TemplateVersion column; preferred over legacy modelParams. */
  referenceVideoDurationSec?: number | null;
  modelParams?: unknown;
}

export interface BillableSeconds {
  billableUnits: number;
  billableInputSeconds: number;
  billableOutputSeconds: number;
}

const LEGACY_SECONDS_TO_RULE: Record<
  string,
  ModelBillingBasis | "separate" | "fixed"
> = {
  output: "OUTPUT",
  input: "INPUT",
  input_plus_output: "INPUT_AND_OUTPUT",
  separate: "separate",
  fixed: "fixed",
};

/**
 * Accept the earlier `seconds` rule key so already-seeded rows remain valid.
 * New configs should use `billingBasis` (and `mode` for separate/fixed).
 */
function normalizeLegacyRule(raw: unknown): unknown {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return raw;

  const rule = raw as Record<string, unknown>;
  if (typeof rule.seconds !== "string") return raw;

  const mapped = LEGACY_SECONDS_TO_RULE[rule.seconds];
  if (!mapped) return raw;

  const { seconds: _seconds, ...rest } = rule;
  if (mapped === "separate" || mapped === "fixed") {
    return { ...rest, mode: mapped };
  }
  return { ...rest, billingBasis: rest.billingBasis ?? mapped };
}

/** Parse provider billing rules from a ModelPrice.pricingConfig value. */
export function parsePricingRules(config: unknown): PricingRule[] {
  if (!config || typeof config !== "object" || Array.isArray(config)) {
    return [];
  }

  const raw = config as Record<string, unknown>;
  if (!Array.isArray(raw.rules)) return [];

  const normalized = {
    ...raw,
    rules: raw.rules.map(normalizeLegacyRule),
  };

  const parsed = pricingRulesConfigSchema.safeParse(normalized);
  return parsed.success ? parsed.data.rules : [];
}

/** Whether a billing basis requires a reference-video duration. */
export function billingBasisRequiresInput(basis: ModelBillingBasis): boolean {
  return basis === "INPUT" || basis === "INPUT_AND_OUTPUT";
}

/**
 * Convert a billing basis plus the template's actual durations into billable
 * seconds. `billingBasis` decides which seconds count; the template supplies
 * the input and output values.
 */
export function billableSecondsForBasis(
  basis: ModelBillingBasis,
  inputSeconds: number,
  outputSeconds: number,
): BillableSeconds {
  switch (basis) {
    case "INPUT":
      return {
        billableUnits: inputSeconds,
        billableInputSeconds: inputSeconds,
        billableOutputSeconds: 0,
      };
    case "INPUT_AND_OUTPUT":
      return {
        billableUnits: inputSeconds + outputSeconds,
        billableInputSeconds: inputSeconds,
        billableOutputSeconds: outputSeconds,
      };
    case "OUTPUT":
    default:
      return {
        billableUnits: outputSeconds,
        billableInputSeconds: 0,
        billableOutputSeconds: outputSeconds,
      };
  }
}

function positiveSeconds(value: unknown): number | null {
  const parsed =
    typeof value === "number"
      ? value
      : typeof value === "string" && value.trim() !== ""
        ? Number(value)
        : Number.NaN;

  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

/** Read the legacy modelParams reference-video duration. */
export function referenceVideoSecondsFromModelParams(
  modelParams: unknown,
): number | null {
  if (!modelParams || typeof modelParams !== "object" || Array.isArray(modelParams)) {
    return null;
  }

  return positiveSeconds(
    (modelParams as Record<string, unknown>).referenceVideoDurationSec,
  );
}

/**
 * Read the admin-entered reference-video duration from a template version.
 * The real column is authoritative; modelParams is only a legacy fallback.
 */
export function referenceVideoSecondsFromVersion(input: {
  referenceVideoDurationSec?: number | null;
  modelParams?: unknown;
}): number | null {
  return (
    positiveSeconds(input.referenceVideoDurationSec) ??
    referenceVideoSecondsFromModelParams(input.modelParams)
  );
}

/**
 * Derive pricing inputs from a template version. Generation create uses this
 * server-side; preview endpoints and forms use it for display parity.
 */
export function resolveTemplatePricingContext(
  input: TemplatePricingContextInput,
): PricingContext {
  const hasReferenceVideo = Boolean(
    input.capabilities?.sourceVideoField && input.previewAssetId,
  );

  return {
    hasReferenceVideo,
    referenceVideoSeconds: hasReferenceVideo
      ? referenceVideoSecondsFromVersion({
          referenceVideoDurationSec: input.referenceVideoDurationSec,
          modelParams: input.modelParams,
        })
      : null,
  };
}
