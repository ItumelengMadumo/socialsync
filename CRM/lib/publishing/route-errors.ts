import { NextResponse } from "next/server"
import { UploadPostError } from "@/lib/upload-post"
import { PublishError } from "./queue"

/** Runs a publishing route, turning expected problems into messages the user can act on. */
export async function withPublishingErrors(run: () => Promise<Response>) {
  try {
    return await run()
  } catch (error) {
    if (error instanceof PublishError) return NextResponse.json({ error: error.message }, { status: 409 })
    if (error instanceof UploadPostError) {
      console.error(`Upload-Post error ${error.status}: ${error.message}`)
      const message =
        error.status === 503 && !process.env.UPLOAD_POST_API_KEY
          ? "Publishing isn't switched on yet."
          : "Our publishing service isn't available right now. Please try again in a few minutes."
      return NextResponse.json({ error: message }, { status: 503 })
    }
    throw error
  }
}
