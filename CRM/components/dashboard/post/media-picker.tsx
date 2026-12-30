"use client"

import { useRef, useState } from "react"
import { Upload, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { ContentType } from "@/app/dashboard/compose/page"
import { cn } from "@/lib/utils"

const MB = 1024 * 1024
// Formats and sizes both Facebook and Instagram take.
const RULES = {
  image: { types: ["image/jpeg", "image/png"], max: 8 * MB, label: "JPG or PNG, up to 8 MB" },
  video: { types: ["video/mp4", "video/quicktime"], max: 300 * MB, label: "MP4 or MOV, up to 300 MB" },
}

interface MediaPickerProps {
  contentType: ContentType
  media?: File
  preview?: string
  onChange: (file?: File) => void
}

export default function MediaPicker({ contentType, media, preview, onChange }: MediaPickerProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [error, setError] = useState("")
  const [dragging, setDragging] = useState(false)
  const kind = contentType.includes("video") ? "video" : "image"
  const rules = RULES[kind]

  const choose = (file?: File) => {
    if (inputRef.current) inputRef.current.value = ""
    if (!file) return
    if (!rules.types.includes(file.type)) return setError(`That file type isn't supported. Use ${rules.label}.`)
    if (file.size > rules.max) return setError(`That file is too big. Use ${rules.label}.`)
    setError("")
    onChange(file)
  }

  return (
    <div className="space-y-2">
      <input
        ref={inputRef}
        type="file"
        accept={rules.types.join(",")}
        className="hidden"
        aria-label={`Choose ${kind}`}
        onChange={(e) => choose(e.target.files?.[0])}
      />
      {media ? (
        <div className="flex items-center gap-4 rounded-lg border bg-white p-3">
          <div className="h-20 w-20 flex-shrink-0 overflow-hidden rounded-md bg-slate-100">
            {preview &&
              (kind === "video" ? (
                <video src={preview} className="h-full w-full object-cover" muted playsInline />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={preview} alt="" className="h-full w-full object-cover" />
              ))}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{media.name}</p>
            <p className="text-xs text-muted-foreground">{(media.size / MB).toFixed(1)} MB</p>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={() => inputRef.current?.click()}>
            Change
          </Button>
          <Button type="button" variant="ghost" size="icon" onClick={() => onChange(undefined)} aria-label="Remove">
            <X className="h-4 w-4" />
          </Button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault()
            setDragging(false)
            choose(e.dataTransfer.files[0])
          }}
          className={cn(
            "w-full rounded-lg border-2 border-dashed p-8 text-center transition-colors hover:bg-accent/50",
            dragging && "border-blue-500 bg-blue-50",
          )}
        >
          <Upload className="mx-auto mb-3 h-10 w-10 text-muted-foreground" />
          <span className="mb-1 block text-sm font-medium">Choose {kind === "video" ? "a video" : "an image"} or drop it here</span>
          <span className="block text-xs text-muted-foreground">
            {contentType === "short-video" && "Vertical 9:16, 3 to 90 seconds. "}
            {rules.label}
          </span>
        </button>
      )}
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  )
}
