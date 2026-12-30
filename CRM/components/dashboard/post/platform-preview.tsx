"use client"

import type { ContentType } from "@/app/dashboard/compose/page"
import PlatformIcon from "@/components/platform-icon"
import { getPlatform } from "@/lib/platforms"
import { displayName, useCurrentUser } from "@/lib/use-current-user"

interface PlatformPreviewProps {
  platform: string
  caption: string
  hashtags: string
  contentType: ContentType
  mediaPreview?: string
}

export default function PlatformPreview({ platform, caption, hashtags, contentType, mediaPreview }: PlatformPreviewProps) {
  const { user } = useCurrentUser()
  const getIcon = () => <PlatformIcon id={platform} className="h-5 w-5" />

  const getTruncatedCaption = () => {
    const limit = getPlatform(platform)?.maxCaption ?? 5000
    if (caption.length > limit) {
      return caption.substring(0, limit) + "..."
    }
    return caption
  }

  return (
    <div className="border rounded-lg p-4 bg-white">
      <div className="flex items-start gap-3 mb-4">
        <div className="h-10 w-10 rounded-full bg-slate-200 flex items-center justify-center">{getIcon()}</div>
        <div className="flex-1">
          <p className="font-semibold text-sm">{user?.handle ? `@${user.handle}` : displayName(user) || "You"}</p>
          <p className="text-xs text-muted-foreground">Just now</p>
        </div>
      </div>

      {/* Media placeholder */}
      {(contentType === "image" || contentType.includes("video")) && (
        <div className="bg-slate-100 rounded-lg mb-3 aspect-square max-w-md overflow-hidden flex items-center justify-center">
          {!mediaPreview ? (
            <span className="text-sm text-muted-foreground">
              {contentType.includes("video") ? "Video" : "Image"} Preview
            </span>
          ) : contentType.includes("video") ? (
            <video src={mediaPreview} className="h-full w-full object-contain" muted playsInline controls />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={mediaPreview} alt="" className="h-full w-full object-contain" />
          )}
        </div>
      )}

      {/* Caption */}
      <div className="space-y-2">
        <p className="text-sm whitespace-pre-wrap">{getTruncatedCaption()}</p>
        {hashtags && <p className="text-sm text-blue-600">{hashtags}</p>}
      </div>

      {/* Platform-specific elements */}
      {platform === "twitter" && (
        <div className="flex gap-4 mt-3 text-muted-foreground">
          <button className="text-xs hover:text-blue-600">Reply</button>
          <button className="text-xs hover:text-green-600">Retweet</button>
          <button className="text-xs hover:text-red-600">Like</button>
        </div>
      )}
    </div>
  )
}
