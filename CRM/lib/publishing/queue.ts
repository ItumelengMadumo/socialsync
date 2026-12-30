import { updateContent, type ContentRecord } from "@/lib/db/content"
import { queueVariant, unqueueVariant } from "@/lib/db/distributions"
import { getAccountForPlatform } from "@/lib/db/social-accounts"
import { listVariantsByContent } from "@/lib/db/variants"
import { getPlatform, isPublishable, platformLabel, type ContentKind } from "@/lib/platforms"
import { accountProblem } from "./accounts"

/** Something the user can fix; the message is shown to them. */
export class PublishError extends Error {}

const MAX_DAYS_AHEAD = 365

export function contentKind(content: ContentRecord): ContentKind {
  if (content.contentKind) return content.contentKind
  if (content.mediaType === "video") return "short-video"
  return content.mediaType ?? "text"
}

/**
 * Puts a post in the publishing queue, for now or for later. Only versions that haven't gone out are
 * queued, so this is also how a failed platform is retried. The publisher function does the sending.
 */
export async function queuePost(content: ContentRecord, scheduledAt: Date | null) {
  const now = new Date()
  if (scheduledAt) {
    if (Number.isNaN(scheduledAt.getTime())) throw new PublishError("That date and time isn't valid.")
    if (scheduledAt <= now) throw new PublishError("The scheduled time is in the past.")
    if (scheduledAt.getTime() - now.getTime() > MAX_DAYS_AHEAD * 86_400_000) {
      throw new PublishError("Posts can be scheduled up to a year ahead.")
    }
  }

  const variants = (await listVariantsByContent(content.id)).filter(
    (v) => v.status === "pending" || v.status === "failed",
  )
  if (!variants.length) throw new PublishError("This post is already queued or live.")

  const kind = contentKind(content)
  for (const variant of variants) {
    const platform = getPlatform(variant.platform)
    const label = platformLabel(variant.platform)
    if (!isPublishable(variant.platform)) throw new PublishError(`Posting to ${label} isn't available yet.`)
    if (!platform?.contentKinds.includes(kind)) throw new PublishError(`${label} doesn't take this kind of post.`)
    if (kind !== "text" && kind !== "link" && !content.mediaUrl) throw new PublishError("Add a photo or video first.")
    if (kind === "link" && !content.link) throw new PublishError("Add the link first.")
    // A scheduled post may be written before the account is connected; posting now can't.
    if (!scheduledAt) {
      const problem = accountProblem(variant.platform, await getAccountForPlatform(content.workspaceId, variant.platform))
      if (problem) throw new PublishError(problem)
    }
  }

  const sendAt = (scheduledAt ?? now).toISOString()
  await updateContent(content.id, { status: "ready", scheduledAt: sendAt })
  const queued = await Promise.all(
    variants.map((variant) =>
      queueVariant(variant, {
        contentId: content.id,
        workspaceId: content.workspaceId,
        campaignId: content.campaignId,
        scheduledAt: sendAt,
      }),
    ),
  )
  if (!queued.some(Boolean)) throw new PublishError("This post is already queued or live.")
}

/** Takes a scheduled post out of the queue and makes it a draft again. */
export async function cancelPost(content: ContentRecord) {
  const queued = (await listVariantsByContent(content.id)).filter((v) => v.status === "ready")
  const cancelled = await Promise.all(queued.map(unqueueVariant))
  if (!cancelled.length || cancelled.some((ok) => !ok)) {
    throw new PublishError("This post is already being sent, so it can't be cancelled.")
  }
  const others = (await listVariantsByContent(content.id)).some((v) => v.status === "published")
  if (!others) await updateContent(content.id, { status: "draft", scheduledAt: null })
}
