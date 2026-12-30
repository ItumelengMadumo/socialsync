import {
  getAccountForPlatform,
  listSocialAccountsByWorkspace,
  saveAccountForPlatform,
  type SocialAccountRecord,
} from "@/lib/db/social-accounts"
import { SOCIAL_PLATFORMS, isPublishable, platformLabel } from "@/lib/platforms"
import { getConnectedAccounts, getFacebookPages, profileName } from "@/lib/upload-post"

/** Copies the workspace's connections from Upload-Post into our SocialAccounts table. */
export async function syncAccounts(workspaceId: string) {
  const profile = profileName(workspaceId)
  const remote = await getConnectedAccounts(profile)

  for (const platform of SOCIAL_PLATFORMS.filter((p) => isPublishable(p.id))) {
    const account = remote[platform.id]
    const existing = await getAccountForPlatform(workspaceId, platform.id)
    if (!account && !existing) continue

    let pages: SocialAccountRecord["pages"] = null
    let pageId: string | null = null
    if (account && platform.id === "facebook") {
      pages = await getFacebookPages(profile)
      // Keep the chosen Page while it's still available; with several Pages the user has to choose.
      pageId = pages.find((p) => p.id === existing?.pageId)?.id ?? (pages.length === 1 ? pages[0].id : null)
    }

    await saveAccountForPlatform({
      workspaceId,
      platform: platform.id,
      accountType: "business",
      accountName: account?.display_name || account?.handle || account?.username || existing?.accountName || platform.label,
      externalId: account?.username ?? null,
      followers: existing?.followers ?? 0,
      isConnected: Boolean(account) && !account.reauth_required,
      needsReconnect: Boolean(account?.reauth_required),
      pages,
      pageId,
      lastSyncAt: new Date().toISOString(),
    })
  }
  return listSocialAccountsByWorkspace(workspaceId)
}

/** Why this account can't be posted to right now, in words for the user, or null if it can. */
export function accountProblem(platform: string, account: SocialAccountRecord | null): string | null {
  const label = platformLabel(platform)
  if (account?.needsReconnect) return `Your ${label} login has expired. Reconnect it under Social accounts.`
  if (!account?.isConnected) return `Connect your ${label} account first, under Social accounts.`
  if (platform === "facebook" && !account.pageId) {
    return account.pages?.length
      ? "Choose which Facebook Page to post to, under Social accounts."
      : "This Facebook login has no Page to post to. Facebook only allows posting to Pages."
  }
  return null
}
