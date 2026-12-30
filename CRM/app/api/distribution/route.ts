import { NextResponse } from "next/server"
import { requireWorkspaceAccess, HttpError } from "@/lib/auth-helpers"
import { listDistributionsByCampaign } from "@/lib/db/distributions"
import { getCampaign } from "@/lib/db/campaigns"

// Read-only: posts are sent through POST /api/content/[id]/publish.
// GET /api/distribution?campaignId=...&status=...
export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const campaignId = searchParams.get("campaignId")
    const status = searchParams.get("status")
    if (!campaignId) return NextResponse.json({ error: "campaignId is required" }, { status: 400 })

    const campaign = await getCampaign(campaignId)
    if (!campaign) return NextResponse.json({ error: "Not found" }, { status: 404 })
    await requireWorkspaceAccess(campaign.workspaceId)

    let distributions = await listDistributionsByCampaign(campaignId)
    if (status) distributions = distributions.filter((d) => d.status === status)
    distributions.sort((a, b) => b.createdAt.localeCompare(a.createdAt))

    return NextResponse.json(distributions)
  } catch (error) {
    if (error instanceof HttpError) return NextResponse.json({ error: error.message }, { status: error.status })
    console.error("Distribution list error:", error)
    return NextResponse.json([], { status: 200 })
  }
}
