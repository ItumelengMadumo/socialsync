import { NextResponse } from "next/server"
import { withWorkspaceAuth } from "@/lib/auth-helpers"
import {
  getAccountForPlatform,
  listSocialAccountsByWorkspace,
  updateSocialAccount,
  type SocialAccountRecord,
} from "@/lib/db/social-accounts"
import { isPublishable } from "@/lib/platforms"
import { withPublishingErrors } from "@/lib/publishing/route-errors"
import { disconnectAccount, profileName } from "@/lib/upload-post"

// Never send platform tokens to the browser.
const withoutTokens = ({ accessToken: _a, refreshToken: _r, ...account }: SocialAccountRecord) => account

// GET /api/platforms
export const GET = withWorkspaceAuth(async (_req, { workspaceId }) => {
  const accounts = await listSocialAccountsByWorkspace(workspaceId)
  accounts.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  return NextResponse.json(accounts.map(withoutTokens))
})

// PATCH /api/platforms - choose which Facebook Page posts go to
export const PATCH = withWorkspaceAuth(async (req, { workspaceId }) => {
  const { pageId } = await req.json()
  const account = await getAccountForPlatform(workspaceId, "facebook")
  if (!account?.pages?.some((p) => p.id === pageId)) {
    return NextResponse.json({ error: "That Page isn't available on this account" }, { status: 400 })
  }
  return NextResponse.json(withoutTokens(await updateSocialAccount(account.id, { pageId })))
}, "manager")

// DELETE /api/platforms?workspaceId=...&platform=... - disconnect an account
export const DELETE = withWorkspaceAuth(
  async (req, { workspaceId }) =>
    withPublishingErrors(async () => {
      const platform = new URL(req.url).searchParams.get("platform") ?? ""
      const account = isPublishable(platform) ? await getAccountForPlatform(workspaceId, platform) : null
      if (!account) return NextResponse.json({ error: "Not found" }, { status: 404 })
      await disconnectAccount(profileName(workspaceId), platform)
      return NextResponse.json(
        withoutTokens(
          await updateSocialAccount(account.id, { isConnected: false, needsReconnect: false, pages: null, pageId: null }),
        ),
      )
    }),
  "manager",
)
