import { getContent, updateContent, type ContentRecord } from "@/lib/db/content"
import { listDueDistributions, transitionDistribution, type DistributionRecord } from "@/lib/db/distributions"
import { getAccountForPlatform } from "@/lib/db/social-accounts"
import { getVariant, transitionVariant, type VariantRecord } from "@/lib/db/variants"
import { getPlatform } from "@/lib/platforms"
import { UploadPostError, getUploadStatus, profileName, sendPost, type OutgoingPost } from "@/lib/upload-post"
import { accountProblem } from "./accounts"
import { contentKind } from "./queue"

const MINUTE = 60_000
const BATCH = 25
/** A post this late (say, after an outage) is failed for the user to decide on, not sent as a surprise. */
const MAX_LATE = 6 * 60 * MINUTE
/** How long Upload-Post may not know about a request before we hand it over again. */
const LOST_AFTER = 3 * MINUTE
const MAX_SENDS = 3
/** Upload-Post itself gives up after an hour without activity; this is the backstop. */
const GIVE_UP_AFTER = 2 * 60 * MINUTE

const CHECK_FIRST = "Check the page before you retry, in case it did go out."

interface WorkerOptions {
  /** Turns a storage path into a URL Upload-Post can download. */
  mediaUrlFor: (path: string) => Promise<string>
  now?: () => Date
}

/** Caption plus hashtags, shortened to fit the platform without cutting the hashtags. */
export function postText(variant: VariantRecord, content: ContentRecord) {
  const max = getPlatform(variant.platform)?.maxCaption ?? 2200
  const tags = content.hashtags?.trim() ? `\n\n${content.hashtags.trim()}` : ""
  const caption = variant.caption.trim()
  if (caption.length + tags.length <= max) return caption + tags
  const room = max - tags.length - 1
  return room > 0 ? `${caption.slice(0, room)}…${tags}` : `${caption.slice(0, max - 1)}…`
}

async function finish(
  job: DistributionRecord,
  outcome: { ok: true; url?: string; externalId?: string } | { ok: false; reason: string },
  now: Date,
) {
  // The variant first: if we crash in between, the next run finds the job unfinished and repeats this.
  const variant = await getVariant(job.variantId)
  if (variant?.distributionId === job.id) {
    await transitionVariant(
      variant.id,
      ["ready"],
      outcome.ok
        ? { status: "published", postUrl: outcome.url ?? null, errorMsg: null }
        : { status: "failed", errorMsg: outcome.reason.slice(0, 300) },
    )
    if (outcome.ok) await updateContent(job.contentId, { status: "published" })
  }
  await transitionDistribution(
    job.id,
    ["publishing"],
    outcome.ok ? "published" : "failed",
    outcome.ok
      ? { publishedAt: now.toISOString(), postUrl: outcome.url ?? null, externalId: outcome.externalId ?? null }
      : { errorMsg: outcome.reason.slice(0, 300) },
  )
}

async function send(due: DistributionRecord, { mediaUrlFor }: WorkerOptions, now: Date) {
  // Claim it. If another run already has, there's nothing to do.
  const job = await transitionDistribution(due.id, ["queued"], "publishing", {
    claimedAt: now.toISOString(),
    sends: (due.sends ?? 0) + 1,
  })
  if (!job) return

  const [variant, content] = await Promise.all([getVariant(job.variantId), getContent(job.contentId)])
  if (!variant || !content || variant.distributionId !== job.id || variant.status !== "ready") {
    return finish(job, { ok: false, reason: "The post was changed or removed." }, now)
  }
  if (now.getTime() - new Date(job.scheduledAt).getTime() > MAX_LATE) {
    return finish(job, { ok: false, reason: "This post missed its scheduled time. Retry to send it now." }, now)
  }
  const account = await getAccountForPlatform(job.workspaceId, job.platform)
  const problem = accountProblem(job.platform, account)
  if (problem) return finish(job, { ok: false, reason: problem }, now)

  try {
    await sendPost(
      {
        profile: profileName(job.workspaceId),
        platform: job.platform as OutgoingPost["platform"],
        text: postText(variant, content),
        kind: contentKind(content),
        mediaUrl: content.mediaUrl ? await mediaUrlFor(content.mediaUrl) : undefined,
        link: content.link ?? undefined,
        facebookPageId: account?.pageId ?? undefined,
      },
      job.id,
    )
    // Accepted. check() picks up the result.
  } catch (error) {
    if (!(error instanceof UploadPostError)) {
      console.error(`Publishing ${job.id} failed before sending:`, error)
      return finish(job, { ok: false, reason: "Something went wrong on our side. Please retry." }, now)
    }
    // No clear answer: it may have been accepted, so leave it to check() rather than guess.
    if (error.ambiguous) return
    console.error(`Upload-Post refused ${job.id} (${error.status}): ${error.message}`)
    const reason =
      error.status === 401 || error.status === 403
        ? "Our publishing service refused the request. This is a problem on our side, not with your account."
        : error.message
    return finish(job, { ok: false, reason }, now)
  }
}

async function check(job: DistributionRecord, now: Date) {
  const waited = now.getTime() - new Date(job.claimedAt ?? job.updatedAt).getTime()
  let upload
  try {
    upload = await getUploadStatus(job.id)
  } catch (error) {
    if (!(error instanceof UploadPostError)) throw error
    if (waited > GIVE_UP_AFTER) {
      return finish(job, { ok: false, reason: `We couldn't confirm this post went out. ${CHECK_FIRST}` }, now)
    }
    return
  }

  if (!upload) {
    if (waited < LOST_AFTER) return
    if ((job.sends ?? 1) >= MAX_SENDS) {
      return finish(job, { ok: false, reason: `Our publishing service isn't responding. ${CHECK_FIRST}` }, now)
    }
    // It never arrived. Queue it again under the same id, which can't post twice.
    await transitionDistribution(job.id, ["publishing"], "queued")
    return
  }

  if (!["completed", "failed", "retryable"].includes(upload.status)) {
    if (waited > GIVE_UP_AFTER) {
      return finish(job, { ok: false, reason: `This took too long to confirm. ${CHECK_FIRST}` }, now)
    }
    return
  }

  const result = upload.results?.find((r) => r.platform === job.platform)
  if (result?.success) {
    return finish(job, { ok: true, url: result.post_url || result.url, externalId: result.platform_post_id }, now)
  }
  const reason = result?.error || result?.message || upload.message || "The platform didn't accept this post."
  return finish(job, { ok: false, reason }, now)
}

async function settle(label: string, work: Promise<unknown>[]) {
  for (const result of await Promise.allSettled(work)) {
    if (result.status === "rejected") console.error(`${label} failed:`, result.reason)
  }
}

/** One pass: send everything that's due, then look up results. Returns how many are still in flight. */
export async function runPublisher(options: WorkerOptions) {
  const now = options.now?.() ?? new Date()
  await settle(
    "Send",
    (await listDueDistributions("queued", now, BATCH)).map((job) => send(job, options, now)),
  )
  const inFlight = await listDueDistributions("publishing", now, BATCH * 4)
  await settle("Check", inFlight.map((job) => check(job, now)))
  return inFlight.length
}
