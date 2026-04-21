import { getServerSession } from "next-auth/next";
import { authOptions } from "../api/auth/[...nextauth]/route";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { TopNav, SectionH, StatusCode, Score, DesignSystemPill } from "@/components/ap/primitives";
import type { ApStatus } from "@/components/ap/primitives";
import DashboardActions from "./DashboardActions";
import StatBig from "./StatBig";
import Link from "next/link";

function timeAgo(date: Date): string {
  const secs = Math.floor((Date.now() - date.getTime()) / 1000);
  if (secs < 60) return `${secs}s ago`;
  if (secs < 3600) return `${Math.floor(secs / 60)}m ago`;
  if (secs < 86400) return `${Math.floor(secs / 3600)}h ago`;
  return `${Math.floor(secs / 86400)}d ago`;
}

function formatTime(date: Date): string {
  const h = String(date.getHours()).padStart(2, '0');
  const m = String(date.getMinutes()).padStart(2, '0');
  const s = String(date.getSeconds()).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

export default async function DashboardPage() {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/auth/signin");

  const [
    stats,
    recentApplications,
    activeConfigCount,
    pendingScoreCount,
    pendingApplyCount,
    retryableCount,
    lastActivity,
  ] = await Promise.all([
    prisma.application.groupBy({
      by: ['status'],
      where: { userId: session.user.id },
      _count: { status: true },
    }),
    prisma.application.findMany({
      where: { userId: session.user.id },
      include: { job: true },
      orderBy: [{ score: { sort: 'desc', nulls: 'last' } }, { updatedAt: 'desc' }],
      take: 8,
    }),
    prisma.searchConfig.count({
      where: { userId: session.user.id, isActive: true },
    }),
    prisma.application.count({
      where: { userId: session.user.id, status: 'DISCOVERED' },
    }),
    prisma.application.count({
      where: {
        userId: session.user.id,
        status: 'SCORED',
        score: { gte: 85 },
        job: { source: 'greenhouse' },
      },
    }),
    prisma.application.count({
      where: {
        userId: session.user.id,
        score: { gte: 85 },
        job: { source: 'greenhouse' },
        OR: [
          { status: 'FAILED', failureReason: { startsWith: 'apply' } },
          { status: 'TAILORED' },
        ],
      },
    }),
    prisma.application.findFirst({
      where: { userId: session.user.id },
      orderBy: { updatedAt: 'desc' },
      select: { updatedAt: true },
    }),
  ]);

  const statusCounts = stats.reduce((acc, curr) => {
    acc[curr.status] = curr._count.status;
    return acc;
  }, {} as Record<string, number>);

  const discovered = statusCounts['DISCOVERED'] ?? 0;
  const scored = statusCounts['SCORED'] ?? 0;
  const applied = statusCounts['APPLIED'] ?? 0;
  const failed = statusCounts['FAILED'] ?? 0;
  const scoredPct = discovered + scored > 0 ? Math.round((scored / (discovered + scored)) * 100) : 0;

  const pad = (n: number) => String(n).padStart(2, '0');

  return (
    <div>
      <TopNav active="dashboard" email={session.user.email ?? undefined} />
      <main style={{ maxWidth: 1280, margin: '0 auto', padding: '32px 40px 80px' }}>
        {/* Command header */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            paddingBottom: 20,
            borderBottom: '1px solid var(--rule)',
          }}
        >
          <div>
            <div className="label" style={{ color: 'var(--accent)', marginBottom: 6 }}>
              $ apply-pilot ops status
            </div>
            <h1
              style={{
                fontFamily: 'var(--f-mono)',
                fontSize: 'var(--t-xl)',
                fontWeight: 500,
                letterSpacing: '-0.01em',
              }}
            >
              {activeConfigCount} search{activeConfigCount === 1 ? '' : 'es'} active
              {lastActivity && (
                <>
                  {' '}· last activity <span className="dim">{timeAgo(lastActivity.updatedAt)}</span>
                </>
              )}
            </h1>
          </div>
        </div>

        {activeConfigCount === 0 && (
          <div className="banner" style={{ marginTop: 20 }}>
            <span className="banner-title">⚠ no searches</span>
            <span>apply-pilot needs at least one saved search to discover roles.</span>
            <div className="banner-actions">
              <Link href="/dashboard/search">
                <button className="btn btn-sm">add search</button>
              </Link>
            </div>
          </div>
        )}

        <DashboardActions
          activeConfigCount={activeConfigCount}
          pendingScoreCount={pendingScoreCount}
          pendingApplyCount={pendingApplyCount}
          retryableCount={retryableCount}
          discoveredCount={discovered}
          scoredCount={scored}
          appliedCount={applied}
        />

        {/* Stats */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 0, marginTop: 0 }}>
          <StatBig label="discovered" n="01" value={pad(discovered)} meta={`${discovered} total`} />
          <StatBig
            label="scored"
            n="02"
            value={pad(scored)}
            meta={`${scoredPct}% of discovered`}
          />
          <StatBig
            label="applied"
            n="03"
            value={pad(applied)}
            meta={applied > 0 ? `${applied} submitted` : 'queue top matches'}
            accent
            hi
          />
          <StatBig
            label="failed"
            n="04"
            value={pad(failed)}
            meta={failed > 0 ? 'needs review →' : 'clean'}
            err={failed > 0}
          />
        </div>

        {/* Activity */}
        <div style={{ marginTop: 40 }}>
          <SectionH
            n="// live"
            title="activity"
            right={
              <Link href="/dashboard/applications" className="mono" style={{ fontSize: 'var(--t-sm)' }}>
                view all →
              </Link>
            }
          />
          {recentApplications.length === 0 ? (
            <div className="empty">
              <div className="empty-mark">◌</div>
              <div className="empty-title">no activity yet</div>
              <div className="empty-desc">
                add a search on /dashboard/search, then run discover to fill the queue.
              </div>
            </div>
          ) : (
            <table className="tbl">
              <thead>
                <tr>
                  <th style={{ width: 28 }}></th>
                  <th style={{ width: 90 }}>time</th>
                  <th>company</th>
                  <th>role</th>
                  <th>source</th>
                  <th style={{ textAlign: 'right', width: 120 }}>score</th>
                </tr>
              </thead>
              <tbody>
                {recentApplications.map((app) => (
                  <tr key={app.id}>
                    <td>
                      <StatusCode status={app.status as ApStatus} />
                    </td>
                    <td className="tcell-dim num">{formatTime(app.updatedAt)}</td>
                    <td style={{ fontWeight: 500 }}>{app.job.company}</td>
                    <td className="tcell-mute">
                      <a href={app.job.url} target="_blank" rel="noopener noreferrer">
                        {app.job.title}
                      </a>
                      {app.job.location && (
                        <span className="faint"> · {app.job.location}</span>
                      )}
                    </td>
                    <td className="tcell-dim" style={{ textTransform: 'lowercase' }}>
                      {app.job.source}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <Score value={app.score} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </main>
      <DesignSystemPill />
    </div>
  );
}
