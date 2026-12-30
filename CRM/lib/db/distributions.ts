import { randomUUID } from "crypto"
import { QueryCommand, TransactWriteCommand } from "@aws-sdk/lib-dynamodb"
import { ddb, tableName } from "./client"
import { createRepository, type BaseItem } from "./repository"
import type { VariantRecord } from "./variants"
import type { DistributionMethod, DistributionStatus } from "@/lib/types"

/** One attempt to send one variant to one platform. */
export interface DistributionRecord extends BaseItem {
  variantId: string
  contentId: string
  workspaceId: string
  campaignId?: string | null
  platform: string
  method: DistributionMethod
  status: DistributionStatus
  /** When the post should go out. */
  scheduledAt: string
  /** When the worker last picked this up, and how many times it has tried to hand it over. */
  claimedAt?: string | null
  sends?: number
  publishedAt?: string | null
  externalId?: string | null
  postUrl?: string | null
  errorMsg?: string | null
}

// GSI1 = campaignId (dashboard filtering).
// GSI2 = status, sorted by the time the work is due (the publisher's "find due work" query).
const repo = createRepository<DistributionRecord>("Distributions")
const VARIANTS_TABLE = tableName("Variants")

export async function getDistribution(id: string) {
  return repo.get(id)
}

export async function listDistributionsByCampaign(campaignId: string) {
  return repo.listByGsi1(campaignId)
}

/** The oldest work in a status whose due time has passed. */
export async function listDueDistributions(status: DistributionStatus, now: Date, limit: number) {
  const res = await ddb.send(
    new QueryCommand({
      TableName: repo.table,
      IndexName: "GSI2",
      KeyConditionExpression: "gsi2pk = :status AND gsi2sk <= :now",
      ExpressionAttributeValues: { ":status": status, ":now": now.toISOString() },
      Limit: limit,
    }),
  )
  return (res.Items as DistributionRecord[]) ?? []
}

/** Moves a distribution between statuses if nobody else has, keeping the status index in step. */
export async function transitionDistribution(
  id: string,
  from: DistributionStatus[],
  to: DistributionStatus,
  patch: Partial<DistributionRecord> = {},
) {
  return repo.transition(id, from, { ...patch, status: to, gsi2pk: to })
}

function isCancelled(error: unknown) {
  return (error as Error).name === "TransactionCanceledException"
}

/**
 * Creates a send job and marks its variant as queued, together. Returns false when the variant is
 * already queued or live, so a double click can never send a post twice.
 */
export async function queueVariant(
  variant: VariantRecord,
  job: Omit<DistributionRecord, keyof BaseItem | "variantId" | "platform" | "method" | "status">,
): Promise<boolean> {
  const now = new Date().toISOString()
  const id = randomUUID()
  const item: DistributionRecord = {
    ...job,
    id,
    variantId: variant.id,
    platform: variant.platform,
    method: "auto",
    status: "queued",
    createdAt: now,
    updatedAt: now,
    ...(job.campaignId ? { gsi1pk: job.campaignId, gsi1sk: now } : {}),
    gsi2pk: "queued",
    gsi2sk: job.scheduledAt,
  }
  try {
    await ddb.send(
      new TransactWriteCommand({
        TransactItems: [
          {
            Update: {
              TableName: VARIANTS_TABLE,
              Key: { id: variant.id },
              UpdateExpression: "SET #s = :ready, distributionId = :job, errorMsg = :none, postUrl = :none, updatedAt = :now",
              ConditionExpression: "#s IN (:pending, :failed)",
              ExpressionAttributeNames: { "#s": "status" },
              ExpressionAttributeValues: {
                ":ready": "ready",
                ":pending": "pending",
                ":failed": "failed",
                ":job": id,
                ":none": null,
                ":now": now,
              },
            },
          },
          { Put: { TableName: repo.table, Item: item } },
        ],
      }),
    )
    return true
  } catch (error) {
    if (isCancelled(error)) return false
    throw error
  }
}

/** Takes a variant back out of the queue. Returns false when the send has already started. */
export async function unqueueVariant(variant: VariantRecord): Promise<boolean> {
  if (!variant.distributionId) return false
  try {
    await ddb.send(
      new TransactWriteCommand({
        TransactItems: [
          {
            Delete: {
              TableName: repo.table,
              Key: { id: variant.distributionId },
              ConditionExpression: "#s = :queued",
              ExpressionAttributeNames: { "#s": "status" },
              ExpressionAttributeValues: { ":queued": "queued" },
            },
          },
          {
            Update: {
              TableName: VARIANTS_TABLE,
              Key: { id: variant.id },
              UpdateExpression: "SET #s = :pending, distributionId = :none, updatedAt = :now",
              ConditionExpression: "distributionId = :job",
              ExpressionAttributeNames: { "#s": "status" },
              ExpressionAttributeValues: {
                ":pending": "pending",
                ":none": null,
                ":job": variant.distributionId,
                ":now": new Date().toISOString(),
              },
            },
          },
        ],
      }),
    )
    return true
  } catch (error) {
    if (isCancelled(error)) return false
    throw error
  }
}
