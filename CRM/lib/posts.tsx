"use client"

import { createContext, useCallback, useContext, useEffect, useState } from "react"
import { useWorkspace } from "@/lib/workspace-context"

export interface PostVariant {
  id: string
  platform: string
  caption: string
  title?: string | null
  /** pending = not queued, ready = queued or sending. */
  status: "pending" | "ready" | "published" | "failed"
  postUrl?: string | null
  errorMsg?: string | null
}

export interface Post {
  id: string
  workspaceId: string
  captionMaster: string
  mediaUrl?: string | null
  mediaType?: "image" | "video" | "text" | "link" | null
  hashtags?: string | null
  link?: string | null
  status: "draft" | "ready" | "published" | "archived"
  scheduledAt?: string | null
  createdAt: string
  updatedAt: string
  variants: PostVariant[]
}

export type PostView = "draft" | "scheduled" | "published" | "failed"

/** Which tab a post belongs in. A post that went live anywhere is published, even if one platform failed. */
export function postView(post: Post): PostView {
  if (post.status === "published" || post.variants.some((v) => v.status === "published")) return "published"
  if (post.variants.some((v) => v.status === "ready")) return "scheduled"
  if (post.variants.some((v) => v.status === "failed")) return "failed"
  return "draft"
}

export type PlatformState = "Draft" | "Scheduled" | "Publishing" | "Live" | "Failed"

export function platformState(post: Post, variant: PostVariant): PlatformState {
  if (variant.status === "published") return "Live"
  if (variant.status === "failed") return "Failed"
  if (variant.status === "ready") {
    return post.scheduledAt && new Date(post.scheduledAt) > new Date() ? "Scheduled" : "Publishing"
  }
  return "Draft"
}

export function isPublishing(post: Post) {
  return post.variants.some((v) => platformState(post, v) === "Publishing")
}

export interface SocialAccount {
  id: string
  platform: string
  accountName: string
  accountType: string
  isConnected: boolean
  needsReconnect?: boolean
  /** Facebook only: Pages this login can post to, and the chosen one. */
  pages?: { id: string; name: string }[] | null
  pageId?: string | null
  lastSyncAt?: string | null
}

interface DashboardData {
  posts: Post[]
  postsLoading: boolean
  postsError: string
  reloadPosts: () => Promise<void>
  accounts: SocialAccount[] | null
  reloadAccounts: () => Promise<void>
}

const DashboardDataContext = createContext<DashboardData | undefined>(undefined)

/**
 * Loads the workspace's posts and social accounts once for the whole dashboard, so moving
 * between Home, Posts, Calendar and Accounts doesn't refetch everything on every page.
 */
export function DashboardDataProvider({ children }: { children: React.ReactNode }) {
  const { workspace, workspaceLoaded } = useWorkspace()
  const [posts, setPosts] = useState<Post[]>([])
  const [postsLoading, setPostsLoading] = useState(true)
  const [postsError, setPostsError] = useState("")
  const [accounts, setAccounts] = useState<SocialAccount[] | null>(null)
  const workspaceId = workspaceLoaded ? workspace?.id : undefined

  const reloadPosts = useCallback(async () => {
    if (!workspaceId) return
    try {
      const res = await fetch(`/api/content?workspaceId=${workspaceId}`)
      if (!res.ok) throw new Error("Could not load your posts")
      setPosts(await res.json())
      setPostsError("")
    } catch (err) {
      setPostsError(err instanceof Error ? err.message : "Could not load your posts")
    } finally {
      setPostsLoading(false)
    }
  }, [workspaceId])

  const reloadAccounts = useCallback(async () => {
    if (!workspaceId) return
    try {
      const res = await fetch(`/api/platforms?workspaceId=${workspaceId}`)
      setAccounts(res.ok ? await res.json() : [])
    } catch {
      setAccounts([])
    }
  }, [workspaceId])

  useEffect(() => {
    reloadPosts()
    reloadAccounts()
  }, [reloadPosts, reloadAccounts])

  // Results arrive from the publisher in the background, so keep looking while a post is due or sending.
  const nextDue = posts
    .filter((p) => p.variants.some((v) => v.status === "ready"))
    .reduce((soonest, p) => Math.min(soonest, new Date(p.scheduledAt ?? 0).getTime()), Infinity)
  useEffect(() => {
    if (nextDue === Infinity) return
    const timer = setInterval(() => {
      if (Date.now() >= nextDue) reloadPosts()
    }, 8_000)
    return () => clearInterval(timer)
  }, [nextDue, reloadPosts])

  return (
    <DashboardDataContext.Provider
      value={{ posts, postsLoading, postsError, reloadPosts, accounts, reloadAccounts }}
    >
      {children}
    </DashboardDataContext.Provider>
  )
}

function useDashboardData() {
  const context = useContext(DashboardDataContext)
  if (!context) throw new Error("Dashboard data hooks must be used within a DashboardDataProvider")
  return context
}

/** Posts now, or at `scheduledAt`. Returns a message to show if it couldn't be queued. */
export async function requestPublish(postId: string, scheduledAt: string | null = null): Promise<string | null> {
  return postAction(postId, "POST", { scheduledAt })
}

/** Turns a scheduled post back into a draft. Returns a message to show if it's too late. */
export async function cancelScheduled(postId: string): Promise<string | null> {
  return postAction(postId, "DELETE")
}

async function postAction(postId: string, method: string, body?: unknown) {
  try {
    const res = await fetch(`/api/content/${postId}/publish`, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    })
    if (res.ok) return null
    return ((await res.json().catch(() => ({}))) as { error?: string }).error || "That didn't work. Please try again."
  } catch {
    return "You seem to be offline. Check your connection and try again."
  }
}

/** Posts in the current workspace, newest first. */
export function usePosts() {
  const { posts, postsLoading, postsError, reloadPosts } = useDashboardData()
  return { posts, loading: postsLoading, error: postsError, reload: reloadPosts }
}

/** The workspace's social accounts (null while loading). */
export function useSocialAccounts() {
  const { accounts, reloadAccounts } = useDashboardData()
  const connected = accounts?.filter((a) => a.isConnected) ?? []
  return { accounts, connected, reload: reloadAccounts }
}
