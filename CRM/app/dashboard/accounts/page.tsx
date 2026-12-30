"use client"

import { Suspense, useCallback, useEffect, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { CheckCircle2, TriangleAlert } from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import PageHeader from "@/components/dashboard/page-header"
import PlatformIcon from "@/components/platform-icon"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { SOCIAL_PLATFORMS, isPublishable, platformLabel, type SocialPlatform } from "@/lib/platforms"
import { useSocialAccounts, type SocialAccount } from "@/lib/posts"
import { useWorkspace } from "@/lib/workspace-context"

interface PlatformCardProps {
  platform: SocialPlatform
  account?: SocialAccount
  loading: boolean
  /** Another request is running, so buttons wait. */
  busy: boolean
  canManage: boolean
  onConnect: () => void
  onDisconnect: () => void
  onChoosePage: (pageId: string) => void
}

function PlatformCard({
  platform,
  account,
  loading,
  busy,
  canManage,
  onConnect,
  onDisconnect,
  onChoosePage,
}: PlatformCardProps) {
  const available = isPublishable(platform.id)
  const connected = Boolean(account?.isConnected)
  const pages = connected && platform.id === "facebook" ? (account?.pages ?? []) : null
  const note = account?.needsReconnect
    ? `Your ${platform.label} login expired. Reconnect to keep posting.`
    : pages?.length === 0
      ? "This login has no Facebook Page. Posts can only go to a Page."
      : pages && !account?.pageId
        ? "Choose which Page to post to."
        : available
          ? null
          : platform.warning

  return (
    <Card className={connected ? "border-green-200" : undefined}>
      <CardContent className="flex h-full flex-col gap-3 p-4">
        <div className="flex items-start gap-3">
          <span
            className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl"
            style={{ backgroundColor: `${platform.brand}14` }}
          >
            <PlatformIcon id={platform.id} className="h-6 w-6" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-semibold text-slate-900">{platform.label}</h3>
              {connected && (
                <Badge className="bg-green-100 px-1.5 text-green-700 hover:bg-green-100">
                  <CheckCircle2 className="mr-1 h-3 w-3" /> Connected
                </Badge>
              )}
            </div>
            <p className="text-xs text-slate-500">{platform.capabilities.join(" · ")}</p>
          </div>
        </div>

        <p className="flex-1 text-sm text-slate-600">{platform.setupNote}</p>
        {note && (
          <p className="flex items-start gap-1.5 rounded-md bg-amber-50 px-2 py-1.5 text-xs text-amber-800">
            <TriangleAlert className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" />
            {note}
          </p>
        )}
        {pages && pages.length > 0 && (
          <Select value={account?.pageId ?? ""} onValueChange={onChoosePage} disabled={busy || !canManage}>
            <SelectTrigger aria-label="Facebook Page to post to">
              <SelectValue placeholder="Choose a Page" />
            </SelectTrigger>
            <SelectContent>
              {pages.map((page) => (
                <SelectItem key={page.id} value={page.id}>
                  {page.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}

        <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
          <div className="min-w-0 truncate text-xs text-slate-500">
            {loading ? <Skeleton className="h-4 w-24" /> : connected ? account!.accountName : "Not connected"}
          </div>
          {!available ? (
            <span className="text-xs font-medium text-slate-400">Coming later</span>
          ) : connected ? (
            <Button size="sm" variant="outline" disabled={busy || !canManage} onClick={onDisconnect}>
              Disconnect
            </Button>
          ) : (
            <Button size="sm" disabled={busy || loading || !canManage} onClick={onConnect}>
              {account?.needsReconnect ? "Reconnect" : "Connect"}
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  )
}

function AccountsView() {
  const { accounts, connected, reload } = useSocialAccounts()
  const { workspace, workspaceLoaded, workspaceRole } = useWorkspace()
  const router = useRouter()
  const returnedFrom = useSearchParams().get("connected")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")
  const loading = accounts === null
  const workspaceId = workspaceLoaded ? workspace?.id : undefined
  const canManage = workspaceRole !== "member"

  const call = useCallback(async (path: string, method: string, body?: unknown) => {
    setBusy(true)
    setError("")
    try {
      const res = await fetch(path, {
        method,
        headers: { "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || "That didn't work. Please try again.")
      return data
    } catch (err) {
      setError(err instanceof Error ? err.message : "That didn't work. Please try again.")
      return null
    } finally {
      setBusy(false)
    }
  }, [])

  // Sign-ins happen on Upload-Post's page, so check what's connected whenever this one opens.
  useEffect(() => {
    if (!workspaceId) return
    let cancelled = false
    call("/api/platforms/sync", "POST", { workspaceId }).then(async (synced: SocialAccount[] | null) => {
      if (cancelled || !synced) return
      await reload()
      if (!returnedFrom || !isPublishable(returnedFrom)) return
      const label = platformLabel(returnedFrom)
      const worked = synced.some((a) => a.platform === returnedFrom && a.isConnected)
      setNotice(worked ? `${label} is connected.` : "")
      if (!worked) setError(`${label} wasn't connected. Try again, and allow every permission it asks for.`)
      router.replace("/dashboard/accounts")
    })
    return () => {
      cancelled = true
    }
    // Runs once per visit; clearing ?connected= must not sync again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspaceId])

  const connect = async (platform: string) => {
    const data = await call("/api/platforms/connect", "POST", { workspaceId, platform })
    if (data?.url) window.location.assign(data.url)
  }

  const disconnect = async (platform: SocialPlatform) => {
    if (!confirm(`Disconnect ${platform.label}? Scheduled posts for it will fail until you connect again.`)) return
    setNotice("")
    if (await call(`/api/platforms?workspaceId=${workspaceId}&platform=${platform.id}`, "DELETE")) await reload()
  }

  const choosePage = async (pageId: string) => {
    if (await call("/api/platforms", "PATCH", { workspaceId, pageId })) await reload()
  }

  const groups = [
    { title: "Available now", platforms: SOCIAL_PLATFORMS.filter((p) => isPublishable(p.id)) },
    { title: "Coming later", platforms: SOCIAL_PLATFORMS.filter((p) => !isPublishable(p.id)) },
  ]

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6">
      <PageHeader
        title="Social accounts"
        description="Connect the accounts you want to post to. Each one only needs connecting once."
        actions={
          <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm">
            <span className="font-semibold text-slate-900">{loading ? "–" : connected.length}</span>
            <span className="text-slate-500"> of {groups[0].platforms.length} connected</span>
          </div>
        }
      />

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {notice && !error && (
        <Alert className="border-green-200 bg-green-50">
          <CheckCircle2 className="h-4 w-4 text-green-600" />
          <AlertDescription className="text-green-900">{notice}</AlertDescription>
        </Alert>
      )}
      {!canManage && (
        <p className="text-sm text-slate-500">Ask a workspace manager to connect or disconnect accounts.</p>
      )}

      {groups.map((group) => (
        <section key={group.title} className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">{group.title}</h2>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {group.platforms.map((p) => (
              <PlatformCard
                key={p.id}
                platform={p}
                account={accounts?.find((a) => a.platform === p.id)}
                loading={loading}
                busy={busy}
                canManage={canManage}
                onConnect={() => connect(p.id)}
                onDisconnect={() => disconnect(p)}
                onChoosePage={choosePage}
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}

export default function AccountsPage() {
  return (
    <Suspense>
      <AccountsView />
    </Suspense>
  )
}
