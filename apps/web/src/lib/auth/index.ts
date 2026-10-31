import { z } from "zod"

// ============================================================================
// Password requirement constants (for UI display)
// ============================================================================

export const PASSWORD_REQUIREMENTS = [
  { regex: /^.{8,}$/, label: "At least 8 characters" },
  { regex: /[A-Z]/, label: "One uppercase letter" },
  { regex: /[a-z]/, label: "One lowercase letter" },
  { regex: /[0-9]/, label: "One number" },
  { regex: /[^A-Za-z0-9]/, label: "One special character" },
] as const

// ============================================================================
// Error message constants
// ============================================================================

export const AUTH_ERROR_MESSAGES = {
  nameRequired: "Full name is required",
  nameTooShort: "Full name must be at least 2 characters",
  nameTooLong: "Full name must be at most 100 characters",
  emailRequired: "Email address is required",
  emailInvalid: "Please enter a valid email address",
  passwordRequired: "Password is required",
  passwordRequirements: (missing: string[]) =>
    `Password must include: ${missing.join(", ")}`,
  confirmPasswordRequired: "Please confirm your password",
  passwordMismatch: "Passwords do not match",
  genericError: "Something went wrong. Please try again.",
  invalidCode: "Invalid verification code. Please try again.",
} as const

// ============================================================================
// Zod validation schemas
// ============================================================================

export const signupSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, AUTH_ERROR_MESSAGES.nameTooShort)
    .max(100, AUTH_ERROR_MESSAGES.nameTooLong)
    .refine((val) => val.length > 0, AUTH_ERROR_MESSAGES.nameRequired),
  email: z
    .string()
    .trim()
    .min(1, AUTH_ERROR_MESSAGES.emailRequired)
    .email(AUTH_ERROR_MESSAGES.emailInvalid),
  password: z.string().min(1, AUTH_ERROR_MESSAGES.passwordRequired),
  confirmPassword: z.string().min(1, AUTH_ERROR_MESSAGES.confirmPasswordRequired),
}).refine((data) => data.password === data.confirmPassword, {
  message: AUTH_ERROR_MESSAGES.passwordMismatch,
  path: ["confirmPassword"],
})

export const signinSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, AUTH_ERROR_MESSAGES.emailRequired)
    .email(AUTH_ERROR_MESSAGES.emailInvalid),
  password: z.string().min(1, AUTH_ERROR_MESSAGES.passwordRequired),
})

// ============================================================================
// Individual field validators (return error message string or null)
// ============================================================================

export function validateName(name: string): string | null {
  const trimmed = name.trim()
  if (trimmed.length === 0) return AUTH_ERROR_MESSAGES.nameRequired
  if (trimmed.length < 2) return AUTH_ERROR_MESSAGES.nameTooShort
  if (trimmed.length > 100) return AUTH_ERROR_MESSAGES.nameTooLong
  return null
}

export function validateEmail(email: string): string | null {
  if (!email) return AUTH_ERROR_MESSAGES.emailRequired
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return AUTH_ERROR_MESSAGES.emailInvalid
  return null
}

export function validatePassword(password: string): string | null {
  if (!password) return AUTH_ERROR_MESSAGES.passwordRequired
  const missing = PASSWORD_REQUIREMENTS.filter(
    (r) => !RegExp.prototype.test.call(r.regex, password),
  ).map((r) => r.label)
  if (missing.length > 0) return AUTH_ERROR_MESSAGES.passwordRequirements(missing)
  return null
}

export function validateConfirmPassword(
  password: string,
  confirmPassword: string,
): string | null {
  if (!confirmPassword) return AUTH_ERROR_MESSAGES.confirmPasswordRequired
  if (confirmPassword !== password) return AUTH_ERROR_MESSAGES.passwordMismatch
  return null
}

// ============================================================================
// Zod error → field error map helper
// ============================================================================

export function mapZodErrorsToFieldErrors(errors: z.ZodIssue[]): Record<string, string> {
  const fieldErrors: Record<string, string> = {}
  for (const err of errors) {
    if (err.code === "invalid_type" || err.code === "too_small" || err.code === "too_big") {
      const path = err.path.join(".")
      fieldErrors[path] = err.message
    } else if (err.code === "custom" && err.path.length > 0) {
      const path = err.path.join(".")
      fieldErrors[path] = err.message
    }
  }
  return fieldErrors
}
