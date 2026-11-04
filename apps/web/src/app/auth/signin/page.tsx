"use client"

import { use, useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { AuthForm } from "@/components/modules/auth"
import { getToken } from "@/lib/auth-client"

type SignInPageProps = {
  searchParams: Promise<{ next?: string | string[] }>
}

export default function SignInPage({
  searchParams,
}: SignInPageProps) {
  const params = use(searchParams)
  const next = typeof params.next === "string" ? params.next : "/dashboard"
  const [checking, setChecking] = useState(true)
  const router = useRouter()

  useEffect(() => {
    let cancelled = false
    getToken().then((token) => {
      if (!cancelled && token) {
        router.push(next)
      }
      setChecking(false)
    })
    return () => {
      cancelled = true
    }
  }, [next, router])

  if (checking) {
    return null
  }

  return <AuthForm mode="signin" next={next} />
}
