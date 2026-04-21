'use client';

import { useState, useTransition, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { signOut } from 'next-auth/react';
import { Btn, Live, Flash, ConfirmDialog } from '@/components/ap/primitives';

const LIVE_WINDOW_MS = 5 * 60 * 1000;
const POLL_INTERVAL_MS = 3000;

interface Props {
  activeConfigCount: number;
  pendingScoreCount: number;
  pendingApplyCount: number;
  retryableCount: number;
  discoveredCount: number;
  scoredCount: number;
  appliedCount: number;
}

type Kind = 'discover' | 'score' | 'apply' | 'retry' | 'clear';

export default function DashboardActions({
  activeConfigCount,
  pendingScoreCount,
  pendingApplyCount,
  retryableCount,
  discoveredCount,
  scoredCount,
  appliedCount,
}: Props) {
  const [status, setStatus] = useState<string | null>(null);
  const [transitioning, startTransition] = useTransition();
  const [busy, setBusy] = useState<Kind | null>(null);
  const [liveUntil, setLiveUntil] = useState<number | null>(null);
  const [dialog, setDialog] = useState<Kind | null>(null);
  const [showFlash, setShowFlash] = useState(false);
  const [baseline, setBaseline] = useState<{
    kind: Kind;
    discovered: number;
    scored: number;
    applied: number;
    at: number;
  } | null>(null);
  const router = useRouter();

  useEffect(() => {
    if (!liveUntil) return;
    const interval = setInterval(() => {
      if (Date.now() > liveUntil) {
        setLiveUntil(null);
        return;
      }
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        router.refresh();
      }
    }, POLL_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [liveUntil, router]);

  useEffect(() => {
    if (!baseline) return;
    const check = () => {
      if (baseline.kind === 'discover') {
        const delta = discoveredCount - baseline.discovered;
        if (delta > 0) {
          setStatus(`+${delta} new job${delta === 1 ? '' : 's'}`);
          setShowFlash(true);
          setTimeout(() => setShowFlash(false), 3000);
          setBaseline(null);
          return;
        }
      }
      if (baseline.kind === 'score') {
        const delta = scoredCount - baseline.scored;
        if (delta > 0) {
          setStatus(`scored ${delta}`);
          setShowFlash(true);
          setTimeout(() => setShowFlash(false), 3000);
          setBaseline(null);
          return;
        }
      }
      if (baseline.kind === 'apply' || baseline.kind === 'retry') {
        const delta = appliedCount - baseline.applied;
        if (delta > 0) {
          setStatus(`submitted ${delta}`);
          setShowFlash(true);
          setTimeout(() => setShowFlash(false), 3000);
          setBaseline(null);
          return;
        }
      }
      if (baseline.kind === 'clear') {
        // handled directly in clearDiscovered
        return;
      }
      if (Date.now() - baseline.at > 120_000) {
        setStatus(`finished · no new ${baseline.kind}`);
        setBaseline(null);
      }
    };
    check();
  }, [baseline, discoveredCount, scoredCount, appliedCount]);

  async function run(kind: Exclude<Kind, 'clear'>) {
    setStatus(null);
    setBusy(kind);
    try {
      const endpoint =
        kind === 'discover'
          ? '/api/discover'
          : kind === 'score'
            ? '/api/score'
            : kind === 'apply'
              ? '/api/apply'
              : '/api/retry-failed';
      const res = await fetch(endpoint, { method: 'POST' });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatus(body.error ?? `failed: ${kind}`);
        return;
      }
      setBaseline({
        kind,
        discovered: discoveredCount,
        scored: scoredCount,
        applied: appliedCount,
        at: Date.now(),
      });
      setLiveUntil(Date.now() + LIVE_WINDOW_MS);
      startTransition(() => router.refresh());
    } finally {
      setBusy(null);
    }
  }

  async function handleClear() {
    setStatus(null);
    setBusy('clear');
    try {
      const res = await fetch('/api/applications/clear?status=DISCOVERED', { method: 'POST' });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatus(body.error ?? 'failed: clear');
        return;
      }
      setStatus(`cleared ${body.deleted}`);
      setShowFlash(true);
      setTimeout(() => setShowFlash(false), 3000);
      startTransition(() => router.refresh());
    } finally {
      setBusy(null);
    }
  }

  const locked = busy !== null || transitioning;
  const liveSeconds = liveUntil ? Math.max(0, Math.ceil((liveUntil - Date.now()) / 1000)) : 0;

  function openDialog(kind: Kind) {
    if (kind === 'apply' || kind === 'clear' || kind === 'retry') {
      setDialog(kind);
    }
  }

  function confirmDialog() {
    const k = dialog;
    setDialog(null);
    if (k === 'apply') run('apply');
    if (k === 'retry') run('retry');
    if (k === 'clear') handleClear();
  }

  return (
    <>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          padding: '20px 0',
          borderBottom: '1px solid var(--rule)',
        }}
      >
        <span className="label" style={{ marginRight: 8 }}>
          COMMANDS
        </span>
        <Btn
          variant="accent"
          onClick={() => run('discover')}
          disabled={locked || activeConfigCount === 0}
          tooltip={activeConfigCount === 0 ? 'add a search first' : undefined}
          loading={busy === 'discover'}
        >
          <span style={{ opacity: 0.6 }}>▶</span> discover
        </Btn>
        <Btn
          onClick={() => run('score')}
          disabled={locked || pendingScoreCount === 0}
          loading={busy === 'score'}
        >
          score pending <span className="dim num">· {pendingScoreCount}</span>
        </Btn>
        <Btn
          onClick={() => openDialog('apply')}
          disabled={locked || pendingApplyCount === 0}
          loading={busy === 'apply'}
        >
          apply top{' '}
          <span style={{ color: pendingApplyCount > 0 ? 'var(--c-ok)' : 'var(--fg-faint)' }}>
            · {pendingApplyCount}
          </span>
        </Btn>
        <Btn
          onClick={() => openDialog('retry')}
          disabled={locked || retryableCount === 0}
          loading={busy === 'retry'}
          tooltip={retryableCount === 0 ? 'no apply-stage failures' : undefined}
        >
          retry failed{' '}
          <span style={{ color: retryableCount > 0 ? 'var(--c-warn)' : 'var(--fg-faint)' }}>
            · {retryableCount}
          </span>
        </Btn>
        <div style={{ flex: 1 }} />
        <Btn
          variant="danger"
          onClick={() => openDialog('clear')}
          disabled={locked || discoveredCount === 0}
          loading={busy === 'clear'}
        >
          clear discovered
        </Btn>
        <Btn variant="ghost" onClick={() => signOut({ callbackUrl: '/auth/signin' })}>
          sign out
        </Btn>
      </div>
      {/* floating status row under commands */}
      {(liveUntil || showFlash || status) && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            marginTop: 12,
            fontSize: 'var(--t-sm)',
            color: 'var(--fg-dim)',
          }}
        >
          {liveUntil && (
            <Live
              seconds={liveSeconds}
              onDismiss={() => setLiveUntil(null)}
              label={busy === 'discover' ? 'DISCOVERING' : 'LIVE'}
            />
          )}
          {showFlash && <Flash>{status}</Flash>}
          {!showFlash && status && <span>{status}</span>}
        </div>
      )}
      {dialog === 'apply' && (
        <ConfirmDialog
          title={`apply to top ${pendingApplyCount} roles?`}
          desc="apply-pilot will submit tailored applications to every scored role at 85 or above. batches of 5, spaced 15-30s apart."
          warning="submissions are sent immediately and cannot be recalled."
          confirmWord="APPLY"
          confirmLabel={`apply to ${Math.min(5, pendingApplyCount)}`}
          onCancel={() => setDialog(null)}
          onConfirm={confirmDialog}
        />
      )}
      {dialog === 'retry' && (
        <ConfirmDialog
          title={`retry ${retryableCount} failed submission${retryableCount === 1 ? '' : 's'}?`}
          desc={`resubmits apply-stage failures (up to ${Math.min(5, retryableCount)} per batch). status resets to scored and the apply worker runs again with improved selectors and iframe handling.`}
          warning="each retry is still a real submission. if it succeeds this time, it cannot be recalled."
          confirmWord="RETRY"
          confirmLabel={`retry ${Math.min(5, retryableCount)}`}
          onCancel={() => setDialog(null)}
          onConfirm={confirmDialog}
        />
      )}
      {dialog === 'clear' && (
        <ConfirmDialog
          title={`clear ${discoveredCount} discovered roles?`}
          desc="removes every discovered role from the queue. scored, tailored, and applied submissions are not affected."
          warning="discovery history cannot be recovered. re-running discover will refetch any still-open roles."
          confirmWord="CLEAR"
          confirmLabel="clear discovered"
          onCancel={() => setDialog(null)}
          onConfirm={confirmDialog}
        />
      )}
    </>
  );
}
