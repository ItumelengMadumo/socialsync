import { createRepository, type BaseItem } from "./repository"
import type { Platform, VariantFormat, VariantStatus } from "@/lib/types"

export interface VariantRecord extends BaseItem {
  contentId: string
  platform: Platform
  caption: string
  mediaUrl?: string | null
  format?: VariantFormat | null
  title?: string | null
  seoTags?: string | null
  /** pending = not queued, ready = queued or sending, then published or failed. */
  status: VariantStatus
  /** The distribution (send job) currently responsible for this variant. */
  distributionId?: string | null
  postUrl?: string | null
  errorMsg?: string | null
}

const repo = createRepository<VariantRecord>("Variants")

export async function getVariant(id: string) {
  return repo.get(id)
}

export async function createVariant(data: Omit<VariantRecord, "id" | "createdAt" | "updatedAt">) {
  return repo.create(data, { gsi1pk: data.contentId })
}

export async function updateVariant(id: string, patch: Partial<VariantRecord>) {
  return repo.update(id, patch)
}

export async function listVariantsByContent(contentId: string) {
  return repo.listByGsi1(contentId)
}

export async function getVariantsByIds(ids: string[]) {
  const results = await Promise.all(ids.map((id) => repo.get(id)))
  return results.filter((v): v is VariantRecord => v !== null)
}

/** Changes a variant's status only if it is still in one of the `from` statuses. */
export async function transitionVariant(
  id: string,
  from: VariantStatus[],
  patch: Partial<VariantRecord> & { status: VariantStatus },
) {
  return repo.transition(id, from, patch)
}
