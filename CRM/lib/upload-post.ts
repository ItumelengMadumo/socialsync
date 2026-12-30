// Client for Upload-Post (https://docs.upload-post.com), the service that holds each customer's
// platform logins and does the actual posting. Server-side only: it uses our API key.

export class UploadPostError extends Error {
  constructor(
    message: string,
    /** HTTP status, or 0 when no answer arrived. */
    public status: number,
  ) {
    super(message)
  }

  /** True when we can't tell whether Upload-Post accepted the request. */
  get ambiguous() {
    return this.status === 0 || this.status >= 500
  }
}

export function uploadPostConfigured() {
  return Boolean(process.env.UPLOAD_POST_API_KEY)
}

async function request<T>(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
  const key = process.env.UPLOAD_POST_API_KEY
  if (!key) throw new UploadPostError("Publishing isn't set up yet: the Upload-Post key is missing.", 503)

  let res: Response
  try {
    res = await fetch(`${process.env.UPLOAD_POST_API_URL || "https://api.upload-post.com"}${path}`, {
      method,
      headers: {
        Authorization: `Apikey ${key}`,
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(12_000),
      cache: "no-store",
    })
  } catch {
    throw new UploadPostError("Upload-Post did not answer.", 0)
  }

  const data = (await res.json().catch(() => null)) as (T & { message?: string; error?: string }) | null
  if (!res.ok) {
    throw new UploadPostError(data?.message || data?.error || `Upload-Post answered with error ${res.status}.`, res.status)
  }
  if (!data) throw new UploadPostError("Upload-Post sent an unreadable answer.", 502)
  return data
}

// ─── Profiles and connected accounts ────────────────────────
// Each workspace is one Upload-Post profile, so customers' accounts never mix.

export function profileName(workspaceId: string) {
  return `socialsync_${workspaceId}`
}

export interface ConnectedAccount {
  username?: string
  handle?: string
  display_name?: string
  reauth_required?: boolean
}

export async function ensureProfile(username: string) {
  try {
    await request("POST", "/api/uploadposts/users", { username })
  } catch (error) {
    // 409 = the profile already exists, which is what we want.
    if (!(error instanceof UploadPostError && error.status === 409)) throw error
  }
}

/** A 48-hour link to the hosted page where the user signs in to the platform. */
export async function createConnectLink(username: string, platform: string, redirectUrl: string) {
  const { access_url } = await request<{ access_url: string }>("POST", "/api/uploadposts/users/generate-jwt", {
    username,
    platforms: [platform],
    redirect_url: redirectUrl,
    redirect_button_text: "Back to SocialSync",
    show_calendar: false,
  })
  return access_url
}

/** The accounts connected to a profile, keyed by platform. Empty if the profile doesn't exist yet. */
export async function getConnectedAccounts(username: string): Promise<Record<string, ConnectedAccount>> {
  try {
    const { profile } = await request<{ profile: { social_accounts?: Record<string, ConnectedAccount | "" | null> } }>(
      "GET",
      `/api/uploadposts/users/${encodeURIComponent(username)}`,
    )
    // Platforms that aren't connected come back as "" or null.
    return Object.fromEntries(
      Object.entries(profile.social_accounts ?? {}).filter(
        (entry): entry is [string, ConnectedAccount] => Boolean(entry[1]) && typeof entry[1] === "object",
      ),
    )
  } catch (error) {
    if (error instanceof UploadPostError && error.status === 404) return {}
    throw error
  }
}

export async function getFacebookPages(username: string) {
  const { pages } = await request<{ pages: { page_id: string; page_name: string; profile?: string }[] }>(
    "GET",
    `/api/uploadposts/facebook/pages?profile=${encodeURIComponent(username)}`,
  )
  return pages
    .filter((p) => !p.profile || p.profile === username)
    .map((p) => ({ id: String(p.page_id), name: p.page_name }))
}

export async function disconnectAccount(username: string, platform: string) {
  try {
    await request("DELETE", "/api/uploadposts/users/social", { profile_username: username, social_platform: platform })
  } catch (error) {
    if (!(error instanceof UploadPostError && error.status === 404)) throw error
  }
}

// ─── Posting ────────────────────────────────────────────────

export interface OutgoingPost {
  profile: string
  platform: "facebook" | "instagram"
  text: string
  kind: "short-video" | "long-video" | "image" | "text" | "link"
  /** A URL Upload-Post can download the photo or video from. */
  mediaUrl?: string
  link?: string
  facebookPageId?: string
}

export interface PlatformResult {
  platform?: string
  success?: boolean
  message?: string
  error?: string
  skipped?: boolean
  post_url?: string
  url?: string
  platform_post_id?: string
}

function buildUpload(post: OutgoingPost): { path: string; body: Record<string, unknown> } {
  const body: Record<string, unknown> = {
    user: post.profile,
    platform: [post.platform],
    title: post.text,
    async_upload: true,
  }
  if (post.platform === "facebook" && post.facebookPageId) body.facebook_page_id = post.facebookPageId

  if (post.kind === "image") return { path: "/api/upload_photos", body: { ...body, photos: [post.mediaUrl] } }

  if (post.kind === "short-video" || post.kind === "long-video") {
    body.video = post.mediaUrl
    if (post.platform === "facebook") {
      body.facebook_media_type = post.kind === "long-video" ? "VIDEO" : "REELS"
      // The description is the post's text; Facebook keeps a separate, short video title.
      body.facebook_description = post.text
      body.facebook_title = post.text.split("\n")[0].slice(0, 100)
    }
    return { path: "/api/upload", body }
  }

  if (post.link) body.facebook_link_url = post.link
  return { path: "/api/upload_text", body }
}

/**
 * Hands a post to Upload-Post. `requestId` makes this safe to repeat: the same id is never posted
 * twice, and it's what getUploadStatus() looks up.
 */
export async function sendPost(post: OutgoingPost, requestId: string) {
  const { path, body } = buildUpload(post)
  return request<{ success?: boolean; message?: string; error?: string }>(
    "POST",
    path,
    { ...body, request_id: requestId },
    { "Idempotency-Key": requestId },
  )
}

export interface UploadStatus {
  status: string
  message?: string
  results?: PlatformResult[]
}

/** Progress of an upload, or null if Upload-Post has never seen this id. */
export async function getUploadStatus(requestId: string): Promise<UploadStatus | null> {
  try {
    return await request<UploadStatus>("GET", `/api/uploadposts/status?request_id=${encodeURIComponent(requestId)}`)
  } catch (error) {
    if (error instanceof UploadPostError && error.status === 404) return null
    throw error
  }
}
