import { ReactNode } from 'react';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '../api/auth/[...nextauth]/route';
import { redirect } from 'next/navigation';
import {
  TopNav,
  Btn,
  StatusCode,
  Status,
  Score,
  Field,
  Input,
  Live,
  Flash,
  DesignSystemPill,
} from '@/components/ap/primitives';
import { PageHead } from '@/components/ap/layout';

function Swatch({ t }: { t: string }) {
  return (
    <div>
      <div style={{ height: 56, background: `var(${t})`, borderBottom: '1px solid var(--rule)' }} />
      <div
        className="mono"
        style={{ fontSize: 'var(--t-micro)', color: 'var(--fg-dim)', marginTop: 4 }}
      >
        {t.replace('--c-', '')}
      </div>
    </div>
  );
}

function Sec({ n, title, children }: { n: string; title: string; children: ReactNode }) {
  return (
    <section style={{ marginTop: 48 }}>
      <div className="section-h">
        <span className="section-n">{n}</span>
        <h2>{title}</h2>
      </div>
      {children}
    </section>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: '120px 1fr',
        gap: 20,
        padding: '12px 0',
        borderBottom: '1px solid var(--rule-soft)',
        alignItems: 'center',
      }}
    >
      <div className="label">{label}</div>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>{children}</div>
    </div>
  );
}

function Tr({
  size,
  label,
  children,
  dim,
  upper,
}: {
  size: number;
  label: string;
  children: ReactNode;
  dim?: boolean;
  upper?: boolean;
}) {
  return (
    <>
      <div className="label" style={{ padding: '10px 0', borderBottom: '1px solid var(--rule-soft)' }}>
        {label}
      </div>
      <div
        style={{
          padding: '10px 0',
          borderBottom: '1px solid var(--rule-soft)',
          fontSize: size,
          fontFamily: 'var(--f-mono)',
          fontWeight: 500,
          letterSpacing: size >= 24 ? '-0.02em' : 0,
          lineHeight: 1.2,
          color: dim ? 'var(--fg-dim)' : 'var(--fg)',
          textTransform: upper ? 'uppercase' : 'none',
        }}
      >
        {children}
      </div>
    </>
  );
}

function Kv({ k, v }: { k: string; v: string }) {
  return (
    <div>
      <div className="label" style={{ marginBottom: 6 }}>
        {k}
      </div>
      <div className="mono" style={{ fontSize: 'var(--t-sm)', color: 'var(--fg)' }}>
        {v}
      </div>
    </div>
  );
}

export default async function DesignSystemPage() {
  const session = await getServerSession(authOptions);
  if (!session) redirect('/auth/signin');

  return (
    <div>
      <TopNav email={session.user.email ?? undefined} />
      <main style={{ maxWidth: 1280, margin: '0 auto', padding: '32px 40px 80px' }}>
        <PageHead
          cmd="$ apply-pilot design-system"
          title="operator design system"
          subtitle="tokens, components, patterns"
        />

        <Sec n="01" title="surfaces">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 2 }}>
            {[
              '--c-paper',
              '--c-paper-2',
              '--c-paper-3',
              '--c-ink',
              '--c-ink-2',
              '--c-ink-3',
              '--c-ink-4',
              '--c-ink-5',
              '--c-ink-6',
              '--c-rule',
              '--c-rule-soft',
              '--c-accent',
            ].map((t) => (
              <Swatch key={t} t={t} />
            ))}
          </div>
        </Sec>

        <Sec n="02" title="semantic · data colors">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 2 }}>
            {['--c-ok', '--c-ok-dim', '--c-warn', '--c-warn-dim', '--c-err', '--c-err-dim'].map(
              (t) => (
                <Swatch key={t} t={t} />
              )
            )}
          </div>
        </Sec>

        <Sec n="03" title="type · monospace-first">
          <div style={{ display: 'grid', gridTemplateColumns: '180px 1fr', gap: '0 32px' }}>
            <Tr size={56} label="display / 56">14,203</Tr>
            <Tr size={34} label="h1 / 34">3 searches active</Tr>
            <Tr size={24} label="h2 / 24">apply-pilot ops status</Tr>
            <Tr size={19} label="h3 / 19">Recent Activity</Tr>
            <Tr size={14} label="body / 14">apply-pilot discovers openings and scores each against your profile.</Tr>
            <Tr size={13} label="small / 13" dim>last discovered 2 minutes ago.</Tr>
            <Tr size={11} label="label / 11" upper>PROFILE STRENGTH</Tr>
          </div>
        </Sec>

        <Sec n="04" title="buttons">
          <Row label="DEFAULT">
            <Btn size="sm">small</Btn>
            <Btn>medium</Btn>
            <Btn size="lg">large</Btn>
            <Btn loading>applying</Btn>
            <Btn disabled>disabled</Btn>
          </Row>
          <Row label="ACCENT">
            <Btn variant="accent" size="sm">save</Btn>
            <Btn variant="accent">discover →</Btn>
            <Btn variant="accent" size="lg">continue ↵</Btn>
          </Row>
          <Row label="DANGER">
            <Btn variant="danger">clear discovered</Btn>
            <Btn variant="danger" size="lg">apply to top · 8</Btn>
          </Row>
          <Row label="GHOST / DASHED">
            <Btn variant="ghost">cancel</Btn>
            <Btn variant="ghost">sign out</Btn>
            <Btn variant="dashed">add search</Btn>
          </Row>
        </Sec>

        <Sec n="05" title="status">
          <Row label="CODE">
            <StatusCode status="DISCOVERED" />
            <StatusCode status="SCORED" />
            <StatusCode status="TAILORED" />
            <StatusCode status="APPLIED" />
            <StatusCode status="FAILED" />
            <StatusCode status="SKIPPED" />
            <span className="faint" style={{ fontSize: 'var(--t-xs)', marginLeft: 16 }}>
              D / S / T / A / F / X — dense table code
            </span>
          </Row>
          <Row label="WORD">
            <Status status="DISCOVERED" />
            <Status status="SCORED" />
            <Status status="TAILORED" />
            <Status status="APPLIED" />
            <Status status="FAILED" />
            <Status status="SKIPPED" />
          </Row>
          <Row label="SCORE">
            <Score value={92} />
            <Score value={78} />
            <Score value={54} />
            <Score value={null} />
          </Row>
        </Sec>

        <Sec n="06" title="input">
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 40, maxWidth: 720 }}>
            <Field label="email" id="e-d"><Input id="e-d" defaultValue="you@university.edu" /></Field>
            <Field label="password" id="p-d" help="at least 8 characters.">
              <Input id="p-d" type="password" defaultValue="••••••••" />
            </Field>
            <Field label="role keyword" id="k-d"><Input id="k-d" defaultValue="software engineer intern" /></Field>
            <Field label="score threshold" id="t-d" help="auto-apply when score ≥ this value">
              <Input id="t-d" defaultValue="85" />
            </Field>
            <Field label="invalid state" id="er-d" error="email already registered.">
              <Input id="er-d" defaultValue="alex@taken.com" />
            </Field>
            <Field label="disabled" id="ds-d"><Input id="ds-d" defaultValue="can't edit" disabled /></Field>
          </div>
          <div style={{ marginTop: 32, maxWidth: 720 }}>
            <Field label="textarea" id="ta-d">
              <textarea
                className="textarea"
                id="ta-d"
                rows={4}
                defaultValue="Final-year CS student at Queen Mary University of London."
              />
            </Field>
          </div>
        </Sec>

        <Sec n="07" title="live · flash · banner">
          <Row label="LIVE">
            <Live seconds={14} label="DISCOVERING" />
            <Live seconds={8} label="AUTO-REFRESH" />
            <Flash>saved</Flash>
          </Row>
          <div style={{ marginTop: 20 }}>
            <div className="banner">
              <span className="banner-title">⚠ no searches</span>
              <span>apply-pilot needs at least one saved search to discover roles.</span>
              <div className="banner-actions">
                <Btn size="sm">add search</Btn>
              </div>
            </div>
          </div>
        </Sec>

        <Sec n="08" title="destructive dialog">
          <div
            style={{
              background: 'var(--bg-sunk)',
              padding: 40,
              display: 'flex',
              justifyContent: 'center',
            }}
          >
            <div className="dlg">
              <div className="dlg-head">
                <span className="label">DESTRUCTIVE ACTION</span>
                <span className="kbd">ESC</span>
              </div>
              <div className="dlg-body">
                <div className="dlg-title caret">apply to top 8 roles?</div>
                <div className="dlg-desc">
                  apply-pilot will submit tailored applications to every scored role at 85 or above.
                </div>
                <div className="dlg-warn">
                  <strong>irreversible.</strong> submissions are sent immediately and cannot be recalled.
                </div>
                <div className="dlg-confirm">
                  <Field label="Type APPLY to proceed">
                    <input className="inp" placeholder="APPLY" />
                  </Field>
                </div>
              </div>
              <div className="dlg-actions">
                <Btn variant="ghost">cancel</Btn>
                <Btn variant="danger">apply to 8 roles</Btn>
              </div>
            </div>
          </div>
        </Sec>

        <Sec n="09" title="motion · geometry">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 24 }}>
            <Kv k="dur-1" v="80ms" />
            <Kv k="dur-2" v="150ms" />
            <Kv k="dur-3" v="240ms" />
            <Kv k="ease" v="cubic-bezier(0.2, 0, 0, 1)" />
            <Kv k="radius" v="0 · 2 · 4 px (sparingly)" />
            <Kv k="shadow" v="none" />
            <Kv k="border" v="1px solid" />
            <Kv k="grid" v="baseline 4px" />
          </div>
        </Sec>
      </main>
      <DesignSystemPill active />
    </div>
  );
}
