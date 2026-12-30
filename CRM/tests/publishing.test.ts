// Runs the publishing queue against DynamoDB Local and a fake Upload-Post service:
//   java -Djava.library.path=./DynamoDBLocal_lib -jar DynamoDBLocal.jar -inMemory -sharedDb -port 8000
//   export DYNAMODB_ENDPOINT=http://localhost:8000 DYNAMODB_TABLE_PREFIX=Test AWS_ACCESS_KEY_ID=local AWS_SECRET_ACCESS_KEY=local
//   npm run db:create-tables && npm test
import assert from "node:assert/strict"
import { createServer, type Server } from "node:http"
import type { AddressInfo } from "node:net"
import { after, before, beforeEach, test } from "node:test"
import { createContent, getContent, type ContentRecord } from "@/lib/db/content"
import { getDistribution } from "@/lib/db/distributions"
import { getAccountForPlatform, updateSocialAccount } from "@/lib/db/social-accounts"
import { createVariant, getVariant, listVariantsByContent } from "@/lib/db/variants"
import { syncAccounts } from "@/lib/publishing/accounts"
import { cancelPost, queuePost } from "@/lib/publishing/queue"
import { postText, runPublisher } from "@/lib/publishing/worker"

if (!process.env.DYNAMODB_ENDPOINT) throw new Error("Set DYNAMODB_ENDPOINT to a DynamoDB Local address first")

const MINUTE = 60_000
let server: Server
let sent: { path: string; key: string; body: Record<string, any> }[] = []
/** What the fake service answers; each test sets what it needs. */
let fake: {
  accounts: Record<string, unknown>
  pages: { page_id: string; page_name: string }[]
  onSend: (body: Record<string, any>) => [number, unknown]
  onStatus: (id: string) => [number, unknown]
}
let workspaceId: string
let n = 0

const live = (id: string): [number, unknown] => {
  const platform = sent.find((s) => s.key === id)?.body.platform[0]
  if (!platform) return [404, { status: "not_found" }]
  return [200, { status: "completed", results: [{ platform, success: true, post_url: `https://example.com/${platform}` }] }]
}

before(async () => {
  server = createServer(async (req, res) => {
    let raw = ""
    for await (const chunk of req) raw += chunk
    const url = new URL(req.url!, "http://x")
    const reply = ([status, body]: [number, unknown]) => {
      res.writeHead(status, { "Content-Type": "application/json" })
      res.end(JSON.stringify(body))
    }
    assert.equal(req.headers.authorization, "Apikey test-key")
    if (url.pathname.startsWith("/api/upload")) {
      if (url.pathname === "/api/uploadposts/status") return reply(fake.onStatus(url.searchParams.get("request_id")!))
      if (url.pathname === "/api/uploadposts/facebook/pages") return reply([200, { success: true, pages: fake.pages }])
      if (url.pathname.startsWith("/api/uploadposts/users/")) {
        return reply([200, { success: true, profile: { social_accounts: fake.accounts } }])
      }
      const body = JSON.parse(raw)
      const answer = fake.onSend(body)
      if (answer[0] < 300) sent.push({ path: url.pathname, key: String(req.headers["idempotency-key"]), body })
      return reply(answer)
    }
    reply([404, {}])
  })
  await new Promise<void>((resolve) => server.listen(0, resolve))
  process.env.UPLOAD_POST_API_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  process.env.UPLOAD_POST_API_KEY = "test-key"
})
after(() => server.close())

beforeEach(async () => {
  sent = []
  workspaceId = `ws-${Date.now()}-${n++}`
  fake = {
    accounts: { facebook: { display_name: "FB" }, instagram: { handle: "ig" }, tiktok: "" },
    pages: [{ page_id: "111", page_name: "My Page" }],
    onSend: () => [200, { success: true }],
    onStatus: live,
  }
  await syncAccounts(workspaceId)
})

async function makePost(platforms: string[], extra: Partial<ContentRecord> = {}) {
  const content = await createContent({
    workspaceId,
    captionMaster: "Hello",
    contentKind: "image",
    mediaType: "image",
    mediaUrl: "media/id/cat.jpg",
    status: "draft",
    ...extra,
  })
  for (const platform of platforms) {
    await createVariant({ contentId: content.id, platform: platform as never, caption: "Hello", status: "pending" })
  }
  return content
}

const run = (minutesFromNow = 0) =>
  runPublisher({
    mediaUrlFor: async (path) => `https://bucket/${path}`,
    now: () => new Date(Date.now() + minutesFromNow * MINUTE),
  })

const variants = async (content: ContentRecord) =>
  Object.fromEntries((await listVariantsByContent(content.id)).map((v) => [v.platform, v]))

test("post now goes to each platform once and comes back live with its link", async () => {
  const post = await makePost(["facebook", "instagram"], { hashtags: "#a #b" })
  await queuePost(post, null)
  await run()
  await run()

  assert.equal(sent.length, 2)
  const fb = sent.find((s) => s.body.platform[0] === "facebook")!
  assert.equal(fb.path, "/api/upload_photos")
  assert.equal(fb.body.user, `socialsync_${workspaceId}`)
  assert.equal(fb.body.facebook_page_id, "111")
  assert.equal(fb.body.title, "Hello\n\n#a #b")
  assert.deepEqual(fb.body.photos, ["https://bucket/media/id/cat.jpg"])
  const v = await variants(post)
  assert.equal(v.facebook.status, "published")
  assert.equal(v.facebook.postUrl, "https://example.com/facebook")
  assert.equal(v.instagram.status, "published")
  assert.equal((await getContent(post.id))!.status, "published")
})

test("overlapping runs and double clicks send only once", async () => {
  const post = await makePost(["facebook"])
  const clicks = await Promise.allSettled([queuePost(post, null), queuePost(post, null)])
  assert.equal(clicks.filter((c) => c.status === "fulfilled").length, 1)
  await Promise.all([run(), run(), run()])
  assert.equal(sent.length, 1)
})

test("a scheduled post waits for its time", async () => {
  const post = await makePost(["facebook"])
  await queuePost(post, new Date(Date.now() + 10 * MINUTE))
  await run(9)
  assert.equal(sent.length, 0)
  await run(11)
  assert.equal(sent.length, 1)
  assert.equal((await variants(post)).facebook.status, "published")
})

test("cancelling makes it a draft again and nothing is sent", async () => {
  const post = await makePost(["facebook", "instagram"])
  await queuePost(post, new Date(Date.now() + 10 * MINUTE))
  await cancelPost((await getContent(post.id))!)
  await run(11)
  assert.equal(sent.length, 0)
  const saved = (await getContent(post.id))!
  assert.equal(saved.status, "draft")
  assert.equal(saved.scheduledAt, null)
  await queuePost(saved, null)
  await run()
  assert.equal(sent.length, 2)
})

test("a post that is already sending can't be cancelled", async () => {
  const post = await makePost(["facebook"])
  fake.onStatus = () => [200, { status: "processing", results: [] }]
  await queuePost(post, null)
  await run()
  await assert.rejects(cancelPost((await getContent(post.id))!), /already being sent/)
})

test("one platform failing shows its reason, and retry only resends that one", async () => {
  fake.onStatus = (id) => {
    const job = sent.find((s) => s.key === id)
    return job?.body.platform[0] === "instagram"
      ? [200, { status: "retryable", results: [{ platform: "instagram", success: false, message: "Image too wide" }] }]
      : live(id)
  }
  const post = await makePost(["facebook", "instagram"])
  await queuePost(post, null)
  await run()
  let v = await variants(post)
  assert.equal(v.facebook.status, "published")
  assert.equal(v.instagram.status, "failed")
  assert.equal(v.instagram.errorMsg, "Image too wide")

  fake.onStatus = live
  const firstKey = sent.find((s) => s.body.platform[0] === "instagram")!.key
  await queuePost((await getContent(post.id))!, null)
  await run()
  v = await variants(post)
  assert.equal(v.instagram.status, "published")
  assert.equal(v.instagram.errorMsg, null)
  assert.equal(sent.length, 3)
  assert.notEqual(sent[2].key, firstKey)
})

test("no answer from Upload-Post: resent under the same id, then given up", async () => {
  fake.onSend = () => [502, {}]
  fake.onStatus = () => [404, { status: "not_found" }]
  const post = await makePost(["facebook"])
  await queuePost(post, null)
  await run()
  const id = (await variants(post)).facebook.distributionId!
  assert.equal((await variants(post)).facebook.status, "ready")
  await run(4) // lost: back in the queue
  assert.equal((await getDistribution(id))!.status, "queued")
  await run(5) // second hand-over
  await run(9)
  await run(10) // third
  await run(14)
  const v = (await variants(post)).facebook
  assert.equal(v.status, "failed")
  assert.match(v.errorMsg!, /Check the page/)
  assert.equal((await getDistribution(id))!.sends, 3)
})

test("a refused request fails straight away; key problems aren't shown raw", async () => {
  fake.onSend = () => [401, { message: "Invalid or expired token" }]
  const post = await makePost(["facebook"])
  await queuePost(post, null)
  await run()
  assert.match((await variants(post)).facebook.errorMsg!, /problem on our side/)
})

test("a very late post is not sent as a surprise", async () => {
  const post = await makePost(["facebook"])
  await queuePost(post, new Date(Date.now() + 10 * MINUTE))
  await run(10 + 7 * 60)
  assert.equal(sent.length, 0)
  assert.match((await variants(post)).facebook.errorMsg!, /missed its scheduled time/)
})

test("posting needs a connected account, and a chosen Page when there are several", async () => {
  fake.accounts = { facebook: { display_name: "FB" }, instagram: { handle: "ig", reauth_required: true } }
  fake.pages.push({ page_id: "222", page_name: "Other" })
  // The Page chosen while there was only one is kept.
  await syncAccounts(workspaceId)
  const account = (await getAccountForPlatform(workspaceId, "facebook"))!
  assert.equal(account.pageId, "111")
  await updateSocialAccount(account.id, { pageId: null })
  await assert.rejects(queuePost(await makePost(["facebook"]), null), /Choose which Facebook Page/)
  await assert.rejects(queuePost(await makePost(["instagram"]), null), /login has expired/)

  const scheduled = await makePost(["instagram"])
  await queuePost(scheduled, new Date(Date.now() + MINUTE))
  await run(2)
  assert.equal(sent.length, 0)
  assert.match((await variants(scheduled)).instagram.errorMsg!, /login has expired/)
})

test("things that can't be sent are refused up front", async () => {
  await assert.rejects(queuePost(await makePost(["tiktok"]), null), /isn't available yet/)
  await assert.rejects(queuePost(await makePost(["facebook"], { mediaUrl: null }), null), /photo or video/)
  await assert.rejects(queuePost(await makePost(["instagram"], { contentKind: "text" }), null), /doesn't take/)
  await assert.rejects(queuePost(await makePost(["facebook"]), new Date(Date.now() - MINUTE)), /in the past/)
})

test("each kind of post uses the right Upload-Post call", async () => {
  await queuePost(await makePost(["facebook"], { contentKind: "link", mediaUrl: null, link: "https://a.b" }), null)
  await queuePost(await makePost(["facebook"], { contentKind: "long-video", mediaUrl: "media/id/v.mp4" }), null)
  await queuePost(await makePost(["instagram"], { contentKind: "short-video", mediaUrl: "media/id/v.mp4" }), null)
  await run()
  const by = (test: (b: Record<string, any>) => boolean) => sent.find((s) => test(s.body))!
  assert.equal(by((b) => b.facebook_link_url === "https://a.b").path, "/api/upload_text")
  assert.equal(by((b) => b.facebook_media_type === "VIDEO").path, "/api/upload")
  assert.equal(by((b) => b.platform[0] === "instagram").body.video, "https://bucket/media/id/v.mp4")
})

test("long captions are shortened without losing the hashtags", async () => {
  const post = await makePost(["instagram"], { hashtags: "#keep" })
  const variant = (await getVariant((await variants(post)).instagram.id))!
  const text = postText({ ...variant, caption: "x".repeat(3000) }, post)
  assert.equal(text.length, 2200)
  assert.ok(text.endsWith("…\n\n#keep"))
})
