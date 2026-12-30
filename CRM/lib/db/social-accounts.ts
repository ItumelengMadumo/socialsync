import { createRepository, type BaseItem } from "./repository"
import type { AccountType, Platform } from "@/lib/types"

export interface SocialAccountRecord extends BaseItem {
  workspaceId: string
  platform: Platform
  accountType: AccountType
  accountName: string
  accessToken?: string | null
  refreshToken?: string | null
  externalId?: string | null
  followers: number
  isConnected: boolean
  lastSyncAt?: string | null
  /** The platform's login expired; the user has to connect again. */
  needsReconnect?: boolean
  /** Facebook only: the Pages this login can post to, and the one posts go to. */
  pages?: { id: string; name: string }[] | null
  pageId?: string | null
}

const repo = createRepository<SocialAccountRecord>("SocialAccounts")

export async function getSocialAccount(id: string) {
  return repo.get(id)
}

export async function createSocialAccount(data: Omit<SocialAccountRecord, "id" | "createdAt" | "updatedAt">) {
  return repo.create(data, { gsi1pk: data.workspaceId })
}

export async function updateSocialAccount(id: string, patch: Partial<SocialAccountRecord>) {
  return repo.update(id, patch)
}

export async function deleteSocialAccount(id: string) {
  return repo.remove(id)
}

export async function listSocialAccountsByWorkspace(workspaceId: string) {
  return repo.listByGsi1(workspaceId)
}

// One account per platform per workspace, so repeated syncs update the same row.
function accountId(workspaceId: string, platform: string) {
  return `${workspaceId}#${platform}`
}

export async function getAccountForPlatform(workspaceId: string, platform: string) {
  return repo.get(accountId(workspaceId, platform))
}

export async function saveAccountForPlatform(
  data: Omit<SocialAccountRecord, "id" | "createdAt" | "updatedAt">,
) {
  const id = accountId(data.workspaceId, data.platform)
  if (await repo.get(id)) return repo.update(id, data)
  return repo.create({ ...data, id }, { gsi1pk: data.workspaceId })
}
