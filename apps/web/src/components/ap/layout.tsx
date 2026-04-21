import { ReactNode } from 'react';

export function PageHead({
  cmd,
  title,
  subtitle,
  right,
}: {
  cmd: string;
  title: string;
  subtitle?: string;
  right?: ReactNode;
}) {
  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'flex-end',
        paddingBottom: 20,
        borderBottom: '1px solid var(--rule)',
        marginBottom: 32,
      }}
    >
      <div>
        <div className="label" style={{ color: 'var(--accent)', marginBottom: 6 }}>
          {cmd}
        </div>
        <h1
          style={{
            fontFamily: 'var(--f-mono)',
            fontSize: 'var(--t-xl)',
            fontWeight: 500,
            letterSpacing: '-0.01em',
          }}
        >
          {title}
          {subtitle && (
            <span className="dim" style={{ fontWeight: 400 }}>
              {' '}· {subtitle}
            </span>
          )}
        </h1>
      </div>
      {right}
    </div>
  );
}

export function Group({
  label,
  title,
  hint,
  right,
  children,
}: {
  label: string;
  title: string;
  hint?: string;
  right?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div style={{ marginBottom: 40 }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'baseline',
          gap: 12,
          paddingBottom: 10,
          borderBottom: '1px solid var(--rule-soft)',
          marginBottom: 20,
        }}
      >
        <span className="faint mono" style={{ fontSize: 'var(--t-xs)' }}>
          {label}
        </span>
        <span className="label" style={{ color: 'var(--fg)' }}>
          {title}
        </span>
        {hint && (
          <span className="faint" style={{ fontSize: 'var(--t-xs)' }}>
            — {hint}
          </span>
        )}
        {right && <div style={{ marginLeft: 'auto' }}>{right}</div>}
      </div>
      {children}
    </div>
  );
}
