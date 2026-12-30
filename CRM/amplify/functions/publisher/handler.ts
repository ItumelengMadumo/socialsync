import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3"
import { getSignedUrl } from "@aws-sdk/s3-request-presigner"
import { runPublisher } from "../../../lib/publishing/worker"

const s3 = new S3Client({})

const mediaUrlFor = (path: string) =>
  getSignedUrl(s3, new GetObjectCommand({ Bucket: process.env.MEDIA_BUCKET, Key: path }), { expiresIn: 3600 })

// Runs every minute. While posts are in flight it keeps checking, so "Post now" shows a result in
// seconds rather than on the next run.
export const handler = async () => {
  const stopAt = Date.now() + 20_000
  while ((await runPublisher({ mediaUrlFor })) > 0 && Date.now() < stopAt) {
    await new Promise((resolve) => setTimeout(resolve, 8_000))
  }
}
