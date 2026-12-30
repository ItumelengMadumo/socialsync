"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { isPublishable, platformLabel } from "@/lib/platforms"
import { cancelScheduled, isPublishing, requestPublish, usePosts, type Post } from "@/lib/posts"

/** Post now, schedule, cancel or retry, depending on where the post is. */
export default function PostActions({ post }: { post: Post }) {
  const { reload } = usePosts()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [picking, setPicking] = useState(false)
  const [time, setTime] = useState("")

  const run = async (action: () => Promise<string | null>) => {
    setBusy(true)
    const problem = await action()
    setError(problem ?? "")
    if (!problem) setPicking(false)
    await reload()
    setBusy(false)
  }

  const waiting = post.variants.filter((v) => v.status === "pending" || v.status === "failed")
  const queued = post.variants.some((v) => v.status === "ready")
  const failed = waiting.some((v) => v.status === "failed")
  const unavailable = waiting.filter((v) => !isPublishable(v.platform))

  let actions: React.ReactNode = null
  if (queued) {
    // Once it's going out there is nothing left to cancel.
    if (!isPublishing(post)) {
      actions = (
        <Button size="sm" variant="outline" disabled={busy} onClick={() => run(() => cancelScheduled(post.id))}>
          Cancel schedule
        </Button>
      )
    }
  } else if (unavailable.length) {
    actions = (
      <p className="text-xs text-slate-500">
        Posting to {unavailable.map((v) => platformLabel(v.platform)).join(", ")} is coming later, so this stays a draft.
      </p>
    )
  } else if (picking) {
    actions = (
      <>
        <Input
          type="datetime-local"
          aria-label="When to post"
          value={time}
          onChange={(e) => setTime(e.target.value)}
          className="h-9 w-auto"
        />
        <Button
          size="sm"
          disabled={busy || !time}
          onClick={() => run(() => requestPublish(post.id, new Date(time).toISOString()))}
        >
          Schedule
        </Button>
        <Button size="sm" variant="ghost" disabled={busy} onClick={() => setPicking(false)}>
          Back
        </Button>
      </>
    )
  } else if (waiting.length) {
    actions = (
      <>
        <Button size="sm" disabled={busy} onClick={() => run(() => requestPublish(post.id))}>
          {failed ? "Retry now" : "Post now"}
        </Button>
        <Button size="sm" variant="outline" disabled={busy} onClick={() => setPicking(true)}>
          Schedule
        </Button>
      </>
    )
  }

  if (!actions && !error) return null
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">{actions}</div>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  )
}
