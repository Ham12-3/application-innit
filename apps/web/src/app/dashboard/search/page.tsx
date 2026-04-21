import { getServerSession } from "next-auth/next";
import { authOptions } from "../../api/auth/[...nextauth]/route";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { TopNav, Flash, DesignSystemPill } from "@/components/ap/primitives";
import { PageHead, Group } from "@/components/ap/layout";

export default async function SearchSettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ success?: string }>;
}) {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/auth/signin");

  const searchConfigs = await prisma.searchConfig.findMany({
    where: { userId: session.user.id },
    orderBy: { createdAt: 'asc' },
  });

  const { success } = await searchParams;
  const showFlash = success === 'true';

  return (
    <div>
      <TopNav active="search" email={session.user.email ?? undefined} />
      <main style={{ maxWidth: 1280, margin: '0 auto', padding: '32px 40px 80px' }}>
        <PageHead
          cmd="$ apply-pilot searches list"
          title="search configurations"
          subtitle={`${searchConfigs.length} active · runs every 6h`}
          right={
            showFlash ? (
              <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                <Flash>saved</Flash>
              </div>
            ) : undefined
          }
        />

        <form action="/api/search-config" method="POST">
          <table className="tbl tbl-compact" style={{ marginBottom: 32 }}>
            <thead>
              <tr>
                <th style={{ width: 24 }}>#</th>
                <th>query</th>
                <th>location</th>
                <th>boards</th>
                <th style={{ width: 100 }}>status</th>
                <th style={{ width: 80 }}></th>
              </tr>
            </thead>
            <tbody>
              {searchConfigs.map((config, i) => (
                <tr key={config.id}>
                  <td className="tcell-dim num">{String(i + 1).padStart(2, '0')}</td>
                  <td>
                    <input type="hidden" name={`id_${i}`} value={config.id} />
                    <input
                      className="inp"
                      style={{ borderBottom: 'none' }}
                      name={`query_${i}`}
                      defaultValue={config.query}
                    />
                  </td>
                  <td className="tcell-mute">
                    <input
                      className="inp"
                      style={{ borderBottom: 'none' }}
                      name={`location_${i}`}
                      defaultValue={config.location ?? ''}
                      placeholder="any"
                    />
                  </td>
                  <td className="tcell-dim">
                    {config.jobBoards?.length > 0 ? config.jobBoards.join(' · ') : 'all'}
                  </td>
                  <td>
                    <span
                      className={`status ${config.isActive ? 'status-applied' : 'status-skipped'}`}
                    >
                      <span className="status-dot" />
                      {config.isActive ? 'active' : 'paused'}
                    </span>
                  </td>
                  <td className="tcell-dim" style={{ textAlign: 'right' }}>
                    <span className="faint" style={{ fontSize: 'var(--t-xs)' }}>saved</span>
                  </td>
                </tr>
              ))}
              <tr style={{ background: 'var(--bg-sunk)' }}>
                <td style={{ color: 'var(--fg-faint)' }}>＋</td>
                <td colSpan={4}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 16,
                      padding: '2px 0',
                    }}
                  >
                    <input
                      className="inp"
                      name="new_query"
                      style={{ flex: 1, borderBottom: 'none' }}
                      placeholder="e.g. software engineer intern"
                    />
                    <span className="faint">@</span>
                    <input
                      className="inp"
                      name="new_location"
                      style={{ width: 200, borderBottom: 'none' }}
                      placeholder="e.g. London (optional)"
                    />
                  </div>
                </td>
                <td colSpan={2} style={{ textAlign: 'right' }}>
                  <button type="submit" className="btn btn-sm">
                    save all →
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </form>

        <Group
          label="RULES"
          title="auto-apply policy"
          hint="when apply-pilot submits on your behalf"
        >
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 40 }}>
            <div className="field">
              <label className="label">score threshold</label>
              <input className="inp" defaultValue="85" disabled />
              <div className="field-help">set via MIN_SCORE_TO_APPLY env var</div>
            </div>
            <div className="field">
              <label className="label">batch size</label>
              <input className="inp" defaultValue="5" disabled />
              <div className="field-help">per apply click</div>
            </div>
            <div className="field">
              <label className="label">boards</label>
              <input className="inp" defaultValue="greenhouse" disabled />
              <div className="field-help">ashby + lever apply coming soon</div>
            </div>
          </div>
        </Group>
      </main>
      <DesignSystemPill />
    </div>
  );
}
