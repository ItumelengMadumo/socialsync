import { NextResponse } from "next/server"
import { withWorkspaceAuth } from "@/lib/auth-helpers"
import { isPublishable } from "@/lib/platforms"
import { withPublishingErrors } from "@/lib/publishing/route-errors"
import { createConnectLink, ensureProfile, profileName } from "@/lib/upload-post"

// POST /api/platforms/connect - returns the sign-in page to send the user to.
// They come back to Social accounts, which then calls /api/platforms/sync.
export const POST = withWorkspaceAuth(
  async (req, { workspaceId }) =>
    withPublishingErrors(async () => {
      const { platform } = await req.json()
      if (typeof platform !== "string" || !isPublishable(platform)) {
        return NextResponse.json({ error: "This platform can't be connected yet" }, { status: 400 })
      }
      // Browsers always send Origin on a POST. Behind Amplify, req.url isn't the public address.
      const origin = req.headers.get("origin")
      if (!origin) return NextResponse.json({ error: "Open this from the SocialSync website" }, { status: 400 })

      const profile = profileName(workspaceId)
      await ensureProfile(profile)
      const url = await createConnectLink(profile, platform, `${origin}/dashboard/accounts?connected=${platform}`)
      return NextResponse.json({ url })
    }),
  "manager",
)
