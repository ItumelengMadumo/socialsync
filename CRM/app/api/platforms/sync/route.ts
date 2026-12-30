import { NextResponse } from "next/server"
import { withWorkspaceAuth } from "@/lib/auth-helpers"
import { syncAccounts } from "@/lib/publishing/accounts"
import { withPublishingErrors } from "@/lib/publishing/route-errors"

// POST /api/platforms/sync - refresh the workspace's connections from Upload-Post
export const POST = withWorkspaceAuth(async (_req, { workspaceId }) =>
  withPublishingErrors(async () => {
    const accounts = await syncAccounts(workspaceId)
    return NextResponse.json(accounts.map(({ accessToken: _a, refreshToken: _r, ...account }) => account))
  }),
)
