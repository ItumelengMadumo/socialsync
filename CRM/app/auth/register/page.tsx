import { Suspense } from "react"
import type { Metadata } from "next"
import AuthPanel from "@/components/auth/auth-panel"

export const metadata: Metadata = {
  title: "Create a pilot account - SocialSync",
  description: "Create a SocialSync pilot account. The product is in development.",
}

export default function RegisterPage() {
  return (
    <Suspense>
      <AuthPanel mode="signUp" />
    </Suspense>
  )
}
