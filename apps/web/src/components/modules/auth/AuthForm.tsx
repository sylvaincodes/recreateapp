"use client"

import { api } from "@/lib/api"
import { authClient } from "@/lib/auth-client"
import {
  AUTH_ERROR_MESSAGES,
  mapZodErrorsToFieldErrors,
  signinSchema,
  signupSchema
} from "@/lib/auth/index"
import { usePathname, useRouter } from "next/navigation"
import { useCallback, useState } from "react"

type Mode = "signin" | "signup"

const ENABLE_SOCIAL_LOGIN = process.env.NEXT_PUBLIC_ENABLE_SOCIAL_LOGIN === "true"

const SOCIAL_PROVIDERS = [
  { provider: "google", label: "Continue with Google", icon: "G" },
  { provider: "github", label: "Continue with GitHub", icon: "cat" },
]

function isSafeNext(next: string | null, origin: string): boolean {
  if (!next) return true
  try {
    const url = new URL(next, origin)
    return url.origin === origin && url.pathname.startsWith("/")
  } catch {
    return false
  }
}

export function AuthForm({
  mode,
  next: nextProp,
}: {
  mode: Mode
  next?: string
}) {
  const router = useRouter()
  const pathname = usePathname()
  const origin = typeof window !== "undefined" ? window.location.origin : ""

  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [name, setName] = useState("")
  const [otp, setOtp] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(false)
  const [step, setStep] = useState<"form" | "verify-email">("form")

  const resolvedNext = useCallback(
    () => {
      const next = nextProp || (pathname.includes("/admin") ? "/admin" : "/dashboard")
      return isSafeNext(next, origin) ? next : "/dashboard"
    },
    [nextProp, pathname, origin],
  )

  const validateSignup = useCallback((): string | null => {
    const result = signupSchema.safeParse({
      name,
      email,
      password,
      confirmPassword,
    })
    if (!result.success) {
      setFieldErrors(mapZodErrorsToFieldErrors(result.error.errors))
      return result.error.errors[0]?.message ?? AUTH_ERROR_MESSAGES.genericError
    }
    setFieldErrors({})
    return null
  }, [name, email, password, confirmPassword])

  const validateSignin = useCallback((): string | null => {
    const result = signinSchema.safeParse({ email, password })
    if (!result.success) {
      setFieldErrors(mapZodErrorsToFieldErrors(result.error.errors))
      return result.error.errors[0]?.message ?? AUTH_ERROR_MESSAGES.genericError
    }
    setFieldErrors({})
    return null
  }, [email, password])

  const handleSocialSignIn = (provider: string) => {
    window.location.href = `/api/auth/sign-in/${provider}?callbackURL=${encodeURIComponent(resolvedNext())}`
  }

  const createProfile = async () => {
    try {
      await api.admin.me()
    } catch {
      // Profile creation will be retried on the next authenticated API call
    }
  }

  const finishSignIn = async () => {
    const profile = await api.admin.me()
    const destination = resolvedNext()
    if (destination === "/admin" && profile.role !== "ADMIN") {
      setError("This account does not have admin access.")
      return
    }
    router.push(destination)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    if (mode === "signup") {
      const firstError = validateSignup()
      if (firstError) {
        setError(firstError)
        return
      }
    }

    setLoading(true)

    try {
      if (mode === "signup") {
        const { data, error: err } = await authClient.signUp.email({
          email,
          password,
          name: name.trim() || undefined,
          callbackURL: resolvedNext(),
        })

        if (err) {
          // Generic error — never leak whether email exists
          setError("Sign up failed. Please try again.")
          setLoading(false)
          return
        }

        // Check if email verification is required
        if (data?.user?.emailVerified === false || data?.requiresEmailVerification) {
          setStep("verify-email")
          setLoading(false)
          return
        }

        await finishSignIn()
        return
      }

      // signin
      const signinError = validateSignin()
      if (signinError) {
        setError(signinError)
        setLoading(false)
        return
      }

      const { data, error: err } = await authClient.signIn.email({
        email,
        password,
        callbackURL: resolvedNext(),
      })

      if (err) {
        setError("Invalid email or password")
        setLoading(false)
        return
      }

      await finishSignIn()
    } catch {
      setError("Invalid email or password")
    } finally {
      setLoading(false)
    }
  }

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setLoading(true)

    try {
      const { error: err } = await (authClient.emailOtp as any).verifyEmail({
        email,
        otp,
      })

      if (err) {
        setError("Invalid verification code. Please try again.")
        setLoading(false)
        return
      }

      await finishSignIn()
    } catch {
      setError("Invalid verification code. Please try again.")
    } finally {
      setLoading(false)
    }
  }

  const handleResendVerification = async () => {
    setError(null)
    setLoading(true)
    try {
      const { error: err } = await authClient.emailOtp.sendVerificationOtp({
        email,
        type: "email-verification",
      })
      if (err) {
        setError("Failed to resend verification email. Please try again.")
      }
    } catch {
      setError("Failed to resend verification email. Please try again.")
    } finally {
      setLoading(false)
    }
  }

  const handleSignOut = async () => {
    await authClient.signOut()
    api.signOut()
    if (typeof window !== "undefined") {
      window.location.href = "/"
    }
  }

  const fieldInputClasses = (field: string) =>
    `w-full rounded-xl border px-4 py-3 text-sm text-foreground outline-none placeholder:text-faint transition-colors focus:border-accent/60 ${
      fieldErrors[field] ? "border-red-500" : "border-line-strong"
    }`

  return (
    <div className="mt-8 flex flex-col gap-4">
      {step === "verify-email" ? (
        <div className="text-center">
          <h2 className="font-display text-xl font-semibold tracking-tight text-foreground">
            Verify your email
          </h2>
          <p className="mt-2 text-sm text-muted">
            We sent a verification code to <strong>{email}</strong>. Enter the code below to
            verify your email address.
          </p>

          <form onSubmit={handleVerifyOtp} className="mt-6 flex flex-col gap-3">
            <div className="flex flex-col gap-2">
              <label
                htmlFor="auth-otp"
                className="font-display text-xs font-semibold uppercase tracking-wider text-muted"
              >
                Verification code
              </label>
              <input
                id="auth-otp"
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                autoComplete="one-time-code"
                required
                placeholder="123456"
                className={`w-full rounded-xl border px-4 py-3 text-sm text-foreground outline-none focus:border-accent/60 ${
                  error ? "border-red-500" : "border-line-strong"
                }`}
              />
            </div>

            {error && (
              <div
                className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-400"
                role="alert"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading || otp.length !== 6}
              className="rounded-full bg-accent px-6 py-3 text-sm font-semibold text-black transition-all hover:bg-accent-dim disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? "Verifying…" : "Verify code"}
            </button>
          </form>

          <button
            onClick={handleResendVerification}
            disabled={loading}
            className="mt-4 inline-flex items-center gap-2 rounded-full border border-line-strong bg-base px-5 py-2 text-xs font-semibold text-muted hover:text-foreground transition-colors disabled:opacity-60"
          >
            {loading ? "Sending…" : "Resend verification code"}
          </button>

          <p className="mt-4 text-sm text-muted">
            Already verified?{" "}
            <button
              onClick={() => {
                setStep("form")
                setError(null)
              }}
              className="text-accent hover:underline"
            >
              Sign in
            </button>
          </p>
        </div>
      ) : (
        <>
          <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-3">
            {mode === "signup" && (
              <>
                <div className="flex flex-col gap-2">
                  <label
                    htmlFor="auth-name"
                    className="font-display text-xs font-semibold uppercase tracking-wider text-muted"
                  >
                    Full name
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    autoComplete="name"
                    placeholder="John Doe"
                    className={fieldInputClasses("name")}
                    aria-invalid={fieldErrors.name ? "true" : "false"}
                  />
                  {fieldErrors.name && (
                    <p className="mt-1 text-xs text-red-400">{fieldErrors.name}</p>
                  )}
                </div>

                <div className="flex flex-col gap-2">
                  <label
                    htmlFor="auth-email"
                    className="font-display text-xs font-semibold uppercase tracking-wider text-muted"
                  >
                    Email address
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    autoComplete="email"
                    placeholder="you@example.com"
                    className={fieldInputClasses("email")}
                    aria-invalid={fieldErrors.email ? "true" : "false"}
                  />
                  {fieldErrors.email && (
                    <p className="mt-1 text-xs text-red-400">{fieldErrors.email}</p>
                  )}
                </div>

                <div className="flex flex-col gap-2">
                  <label
                    htmlFor="auth-password"
                    className="font-display text-xs font-semibold uppercase tracking-wider text-muted"
                  >
                    Password
                  </label>
                  <input
                    id="auth-password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    autoComplete="current-password"
                    placeholder="••••••••"
                    className={fieldInputClasses("password")}
                    aria-invalid={fieldErrors.password ? "true" : "false"}
                  />
                  {fieldErrors.password && (
                    <p className="mt-1 text-xs text-red-400">{fieldErrors.password}</p>
                  )}
                </div>

                <div className="flex flex-col gap-2">
                  <label
                    htmlFor="auth-confirm-password"
                    className="font-display text-xs font-semibold uppercase tracking-wider text-muted"
                  >
                    Confirm password
                  </label>
                  <input
                    id="auth-confirm-password"
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                    autoComplete="current-password"
                    placeholder="••••••••"
                    className={fieldInputClasses("confirmPassword")}
                    aria-invalid={fieldErrors.confirmPassword ? "true" : "false"}
                  />
                  {fieldErrors.confirmPassword && (
                    <p className="mt-1 text-xs text-red-400">{fieldErrors.confirmPassword}</p>
                  )}
                </div>
              </>
            )}

            {mode === "signin" && (
              <>
                <div className="flex flex-col gap-2">
                  <label
                    htmlFor="auth-email"
                    className="font-display text-xs font-semibold uppercase tracking-wider text-muted"
                  >
                    Email address
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    autoComplete="email"
                    placeholder="you@example.com"
                    className={fieldInputClasses("email")}
                    aria-invalid={fieldErrors.email ? "true" : "false"}
                  />
                  {fieldErrors.email && (
                    <p className="mt-1 text-xs text-red-400">{fieldErrors.email}</p>
                  )}
                </div>

                <div className="flex flex-col gap-2">
                  <label
                    htmlFor="auth-password"
                    className="font-display text-xs font-semibold uppercase tracking-wider text-muted"
                  >
                    Password
                  </label>
                  <input
                    id="auth-password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    autoComplete="current-password"
                    placeholder="••••••••"
                    className={fieldInputClasses("password")}
                    aria-invalid={fieldErrors.password ? "true" : "false"}
                  />
                  {fieldErrors.password && (
                    <p className="mt-1 text-xs text-red-400">{fieldErrors.password}</p>
                  )}
                </div>
              </>
            )}

            {error && (
              <div
                className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-400"
                role="alert"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="rounded-full bg-accent px-6 py-3 text-sm font-semibold text-black transition-all hover:bg-accent-dim disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading
                ? mode === "signup"
                  ? "Creating account…"
                  : "Signing in…"
                : mode === "signup"
                  ? "Create account"
                  : "Sign in"}
            </button>
          </form>

          <div className="relative my-6 flex items-center justify-center">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-line" />
            </div>
            <span className="relative bg-surface px-3 font-mono text-[10px] uppercase tracking-widest text-faint">
              or
            </span>
          </div>

          {ENABLE_SOCIAL_LOGIN && (
            <div className="flex flex-col gap-3">
              {SOCIAL_PROVIDERS.map((p) => (
                <button
                  key={p.provider}
                  onClick={() => handleSocialSignIn(p.provider)}
                  className="w-full flex items-center justify-center gap-3 rounded-xl border border-line-strong bg-base px-4 py-3 text-sm font-semibold text-foreground outline-none focus:border-accent/60 hover:bg-surface-2 transition-colors"
                >
                  <span className="text-sm">{p.icon}</span>
                  <span>{p.label}</span>
                </button>
              ))}
            </div>
          )}

          {!ENABLE_SOCIAL_LOGIN && mode === "signin" && (
            <p className="text-xs text-muted text-center">
              Social login not yet configured. Contact your administrator.
            </p>
          )}

          <div className="mt-4 flex items-center justify-between">
            <button
              onClick={() => {
                setStep("form")
                setError(null)
                setFieldErrors({})
                router.push(mode === "signup" ? "/auth/signin" : "/auth/signup")
              }}
              className="text-xs text-muted hover:text-accent transition-colors"
            >
              {mode === "signup" ? "Already have an account? Sign in" : "Don't have an account? Sign up"}
            </button>
            {/* {mode === "signin" && (
              <button
                onClick={handleSignOut}
                className="text-xs text-muted hover:text-red-400 transition-colors"
              >
                Sign out
              </button>
            )} */}
          </div>
        </>
      )}
    </div>
  )
}
