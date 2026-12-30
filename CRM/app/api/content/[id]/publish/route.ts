import { NextResponse } from "next/server"
import { withResourceAuth } from "@/lib/auth-helpers"
import { getContent } from "@/lib/db/content"
import { listVariantsByContent } from "@/lib/db/variants"
import { cancelPost, queuePost } from "@/lib/publishing/queue"
import { withPublishingErrors } from "@/lib/publishing/route-errors"
import { UploadPostError, uploadPostConfigured } from "@/lib/upload-post"

const workspaceOf = async ({ id }: { id: string }) => (await getContent(id))?.workspaceId ?? null

async function currentPost(id: string) {
  return NextResponse.json({ ...(await getContent(id)), variants: await listVariantsByContent(id) })
}

// POST /api/content/[id]/publish - post now, schedule ({ scheduledAt }), or retry what failed
export const POST = withResourceAuth<{ id: string }>(workspaceOf, async (req, { params }) =>
  withPublishingErrors(async () => {
    if (!uploadPostConfigured()) throw new UploadPostError("UPLOAD_POST_API_KEY is not set", 503)
    const { scheduledAt } = (await req.json().catch(() => ({}))) as { scheduledAt?: string | null }
    await queuePost((await getContent(params.id))!, scheduledAt ? new Date(scheduledAt) : null)
    return currentPost(params.id)
  }),
)

// DELETE /api/content/[id]/publish - cancel a scheduled post; it becomes a draft again
export const DELETE = withResourceAuth<{ id: string }>(workspaceOf, async (_req, { params }) =>
  withPublishingErrors(async () => {
    await cancelPost((await getContent(params.id))!)
    return currentPost(params.id)
  }),
)
