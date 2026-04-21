export default function AuthAside() {
  return (
    <>
      <div>
        <div className="label" style={{ marginBottom: 24 }}>// runtime log — sample</div>
        <pre
          style={{
            fontFamily: 'var(--f-mono)',
            fontSize: 'var(--t-sm)',
            lineHeight: 1.8,
            color: 'var(--fg-mute)',
            margin: 0,
            whiteSpace: 'pre-wrap',
          }}
        >
{`[14:02:17] boot   › agent started
[14:02:18] search › greenhouse.io "software engineer intern"
[14:02:23] found  › 47 postings
[14:02:24] search › lever.co · ashby.com
[14:02:38] found  › +88 postings (135 total)
[14:02:40] dedupe › 118 unique
[14:02:41] score  › queued 118 roles
[14:02:48] score  › stripe·london`} <span style={{ color: 'var(--c-ok)' }}>— 92</span>{`
[14:02:49] score  › linear·remote `}<span style={{ color: 'var(--c-ok)' }}>— 88</span>{`
[14:02:50] score  › ramp·ny `}<span style={{ color: 'var(--c-ok)' }}>— 87</span>{`
[14:02:51] score  › notion·sf `}<span style={{ color: 'var(--fg-faint)' }}>— 74</span>{`
[14:02:54] tailor › stripe · generated cv, cover letter
[14:02:58] submit › stripe `}<span style={{ color: 'var(--c-ok)' }}>· ok (#4821)</span>{`
[14:03:02] submit › linear `}<span style={{ color: 'var(--c-ok)' }}>· ok (#4822)</span>{`
[14:03:04] submit › ramp `}<span style={{ color: 'var(--c-ok)' }}>· ok (#4823)</span>{`
[14:03:08] skip   › notion `}<span style={{ color: 'var(--fg-faint)' }}>· below_threshold (74 {'<'} 85)</span>{`
[14:03:12] idle   › queue empty, sleeping 6h
`}
        </pre>
      </div>
      <div>
        <hr className="hrule-strong" style={{ marginBottom: 14 }} />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 24 }}>
          <div>
            <div className="stat-value num" style={{ fontSize: 'var(--t-3xl)' }}>14,203</div>
            <div className="label" style={{ marginTop: 6 }}>submissions</div>
          </div>
          <div>
            <div className="stat-value num" style={{ fontSize: 'var(--t-3xl)' }}>31.4%</div>
            <div className="label" style={{ marginTop: 6 }}>response rate</div>
          </div>
          <div>
            <div className="stat-value num" style={{ fontSize: 'var(--t-3xl)' }}>1,827</div>
            <div className="label" style={{ marginTop: 6 }}>active users</div>
          </div>
        </div>
      </div>
    </>
  );
}
