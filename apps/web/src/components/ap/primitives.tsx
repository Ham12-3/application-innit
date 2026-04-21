'use client';

import Link from 'next/link';
import { ReactNode, ButtonHTMLAttributes, InputHTMLAttributes, useEffect, useState } from 'react';
import ThemeToggle from './ThemeToggle';

// ---------------- Button ----------------

type BtnVariant = 'default' | 'accent' | 'ghost' | 'danger' | 'dashed';
type BtnSize = 'sm' | 'md' | 'lg' | 'xl';

interface BtnProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: BtnVariant;
  size?: BtnSize;
  loading?: boolean;
  iconOnly?: boolean;
  tooltip?: string;
}

export function Btn({
  variant = 'default',
  size = 'md',
  loading,
  iconOnly,
  tooltip,
  className = '',
  children,
  ...props
}: BtnProps) {
  const v = variant === 'default' ? '' : `btn-${variant}`;
  const s = size === 'md' ? '' : `btn-${size}`;
  const icn = iconOnly ? 'btn-icon' : '';
  const btn = (
    <button className={`btn ${v} ${s} ${icn} ${className}`.trim()} {...props}>
      {loading && <span className="spinner" />}
      {children}
    </button>
  );
  if (!tooltip) return btn;
  return (
    <span className="tt-host">
      {btn}
      <span className="tt">{tooltip}</span>
    </span>
  );
}

// ---------------- Status ----------------

export type ApStatus =
  | 'DISCOVERED'
  | 'SCORED'
  | 'TAILORED'
  | 'APPLIED'
  | 'FAILED'
  | 'SKIPPED';

const STATUS_LETTER: Record<ApStatus, string> = {
  DISCOVERED: 'D',
  SCORED: 'S',
  TAILORED: 'T',
  APPLIED: 'A',
  FAILED: 'F',
  SKIPPED: 'X',
};

export function StatusCode({ status }: { status: ApStatus }) {
  const l = STATUS_LETTER[status] ?? '?';
  const titleCase = status.charAt(0) + status.slice(1).toLowerCase();
  return (
    <span className={`code code-${l}`} title={titleCase}>
      {l}
    </span>
  );
}

export function Status({ status }: { status: ApStatus }) {
  const titleCase = status.charAt(0) + status.slice(1).toLowerCase();
  const key = titleCase.toLowerCase();
  return (
    <span className={`status status-${key}`}>
      <span className="status-dot" />
      {titleCase}
    </span>
  );
}

// ---------------- Score ----------------

export function Score({ value }: { value: number | null | undefined }) {
  if (value == null) return <span className="faint mono">——</span>;
  const cls = value >= 85 ? 'score-hi' : value >= 60 ? 'score-mid' : 'score-lo';
  return (
    <span className={`score ${cls}`}>
      <span className="score-bar">
        <span style={{ width: `${value}%` }} />
      </span>
      <span className="num">{value}</span>
    </span>
  );
}

// ---------------- Field / Input ----------------

interface FieldProps {
  label?: string;
  help?: string;
  error?: string;
  hint?: string;
  id?: string;
  children: ReactNode;
}

export function Field({ label, help, error, hint, id, children }: FieldProps) {
  return (
    <div className="field">
      {label && (
        <label className="label" htmlFor={id}>
          {label}
          {hint && (
            <span
              className="faint"
              style={{ marginLeft: 8, textTransform: 'none', letterSpacing: 0 }}
            >
              {hint}
            </span>
          )}
        </label>
      )}
      {children}
      {(help || error) && (
        <div className={`field-help ${error ? 'field-err' : ''}`.trim()}>
          {error || help}
        </div>
      )}
    </div>
  );
}

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  bordered?: boolean;
}

export function Input({ bordered, className = '', ...props }: InputProps) {
  return (
    <input
      className={`inp ${bordered ? 'inp-bordered' : ''} ${className}`.trim()}
      {...props}
    />
  );
}

// ---------------- Live indicator ----------------

export function Live({
  seconds,
  onDismiss,
  label = 'RUN',
}: {
  seconds: number;
  onDismiss?: () => void;
  label?: string;
}) {
  return (
    <span className="live" role="status">
      <span className="live-dot" />
      {label}
      <span className="live-num num">{String(Math.max(0, seconds)).padStart(2, '0')}s</span>
      {onDismiss && (
        <button className="live-x" onClick={onDismiss} aria-label="Stop">
          ×
        </button>
      )}
    </span>
  );
}

// ---------------- Flash ----------------

export function Flash({ children }: { children: ReactNode }) {
  return <span className="flash">{children}</span>;
}

// ---------------- Top nav ----------------

const NAV_ITEMS: { key: string; label: string; num: string; href: string }[] = [
  { key: 'dashboard', label: 'OPS', num: '01', href: '/dashboard' },
  { key: 'applications', label: 'APPLICATIONS', num: '02', href: '/dashboard/applications' },
  { key: 'search', label: 'SEARCHES', num: '03', href: '/dashboard/search' },
  { key: 'profile', label: 'PROFILE', num: '04', href: '/dashboard/profile' },
];

export function TopNav({ active, email }: { active?: string; email?: string }) {
  return (
    <nav className="topnav">
      <Link href="/dashboard" className="brand">
        <span className="brand-mark" />
        <span className="brand-name">
          apply<b>_</b>pilot
        </span>
      </Link>
      <div className="nav-links">
        {NAV_ITEMS.map((it) => (
          <Link
            key={it.key}
            href={it.href}
            className={`nav-link ${active === it.key ? 'active' : ''}`.trim()}
          >
            <span className="nav-key">{it.num}</span>
            {it.label}
          </Link>
        ))}
      </div>
      <div className="nav-right">
        <ThemeToggle />
        <span className="dim">v0.8.2</span>
        {email && <span className="nav-user">{email}</span>}
      </div>
    </nav>
  );
}

export function DesignSystemPill({ active }: { active?: boolean }) {
  return (
    <Link
      href="/design-system"
      className="label"
      style={{
        position: 'fixed',
        bottom: 20,
        left: 20,
        padding: '6px 10px',
        background: 'var(--bg)',
        border: '1px solid var(--rule)',
        textDecoration: 'none',
        color: active ? 'var(--accent)' : 'var(--fg-dim)',
        zIndex: 40,
      }}
    >
      // design system
    </Link>
  );
}

// ---------------- Section header ----------------

export function SectionH({
  n,
  title,
  right,
}: {
  n?: string;
  title: string;
  right?: ReactNode;
}) {
  return (
    <div className="section-h">
      {n && <span className="section-n mono">{n}</span>}
      <h2>{title}</h2>
      {right && <div className="section-right">{right}</div>}
    </div>
  );
}

// ---------------- Empty state ----------------

export function EmptyTab({
  mark,
  title,
  desc,
}: {
  mark: string;
  title: string;
  desc: string;
}) {
  return (
    <div className="empty">
      <div className="empty-mark">{mark}</div>
      <div className="empty-title">{title}</div>
      <div className="empty-desc">{desc}</div>
    </div>
  );
}

// ---------------- Confirm dialog ----------------

export function ConfirmDialog({
  title,
  desc,
  warning,
  confirmWord,
  confirmLabel,
  onCancel,
  onConfirm,
}: {
  title: string;
  desc: string;
  warning?: string;
  confirmWord?: string;
  confirmLabel: string;
  onCancel: () => void;
  onConfirm: () => void | Promise<void>;
}) {
  const [typed, setTyped] = useState('');
  const disabled = confirmWord ? typed.trim().toUpperCase() !== confirmWord.toUpperCase() : false;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);

  return (
    <div className="scrim" role="dialog" aria-modal="true">
      <div className="dlg">
        <div className="dlg-head">
          <span className="label">DESTRUCTIVE ACTION</span>
          <span className="kbd">ESC</span>
        </div>
        <div className="dlg-body">
          <div className="dlg-title caret">{title}</div>
          <div className="dlg-desc">{desc}</div>
          {warning && (
            <div className="dlg-warn">
              <strong>irreversible.</strong> {warning}
            </div>
          )}
          {confirmWord && (
            <div className="dlg-confirm">
              <Field label={`Type ${confirmWord} to proceed`} id="cw">
                <input
                  className="inp"
                  id="cw"
                  value={typed}
                  onChange={(e) => setTyped(e.target.value.toUpperCase())}
                  placeholder={confirmWord}
                  autoFocus
                />
              </Field>
            </div>
          )}
        </div>
        <div className="dlg-actions">
          <Btn variant="ghost" onClick={onCancel}>
            cancel
          </Btn>
          <Btn variant="danger" disabled={disabled} onClick={() => onConfirm()}>
            {confirmLabel}
          </Btn>
        </div>
      </div>
    </div>
  );
}
