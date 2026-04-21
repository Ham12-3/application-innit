'use client';

import { useState } from 'react';
import { signIn } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Btn, Field, Input } from '@/components/ap/primitives';
import AuthAside from '../AuthAside';

export default function SignUp() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const mismatch = confirm.length > 0 && password !== confirm;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (mismatch) return;
    if (password.length < 8) {
      setError('Password must be at least 8 characters');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setError(typeof body.error === 'string' ? body.error : 'Registration failed');
        return;
      }
      const signInResult = await signIn('credentials', {
        redirect: false,
        email,
        password,
      });
      if (signInResult?.error) {
        router.push('/auth/signin');
      } else {
        router.push('/dashboard/profile');
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{ minHeight: '100vh', display: 'grid', gridTemplateColumns: '1fr 1fr' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '40px 60px',
          borderRight: '1px solid var(--rule)',
        }}
      >
        <div style={{ width: '100%', maxWidth: 380 }}>
          <Link href="/dashboard" className="brand" style={{ borderRight: 0, paddingRight: 0, marginBottom: 48 }}>
            <span className="brand-mark" />
            <span className="brand-name">
              apply<b>_</b>pilot
            </span>
          </Link>
          <div className="label" style={{ color: 'var(--accent)', marginBottom: 16 }}>
            $ apply-pilot auth signup
          </div>
          <h1
            style={{
              fontSize: 'var(--t-2xl)',
              marginBottom: 8,
              fontFamily: 'var(--f-mono)',
              fontWeight: 500,
              letterSpacing: '-0.01em',
            }}
          >
            Create account.
          </h1>
          <p className="dim" style={{ fontSize: 'var(--t-base)', marginBottom: 40, lineHeight: 1.6 }}>
            Sign up to spin up your agent. Your submissions stay yours.
          </p>
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
            <Field label="email" id="es">
              <Input
                id="es"
                type="email"
                placeholder="you@university.edu"
                required
                autoFocus
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </Field>
            <Field label="password" id="ps" help="at least 8 characters.">
              <Input
                id="ps"
                type="password"
                placeholder="••••••••"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </Field>
            <Field
              label="confirm password"
              id="ps2"
              error={mismatch ? 'does not match.' : undefined}
            >
              <Input
                id="ps2"
                type="password"
                placeholder="••••••••"
                required
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
              />
            </Field>
            {error && <div className="field-help field-err">{error}</div>}
            <Btn
              type="submit"
              variant="accent"
              size="lg"
              style={{ justifyContent: 'space-between', width: '100%' }}
              loading={loading}
              disabled={loading || mismatch}
            >
              <span>{loading ? 'creating account…' : 'create account'}</span>
              <span>↵</span>
            </Btn>
          </form>
          <div
            style={{
              marginTop: 48,
              paddingTop: 20,
              borderTop: '1px solid var(--rule-soft)',
              fontSize: 'var(--t-sm)',
              color: 'var(--fg-dim)',
            }}
          >
            already have one?{' '}
            <Link href="/auth/signin">sign in →</Link>
          </div>
        </div>
      </div>
      <div
        style={{
          padding: '40px 60px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          background: 'var(--bg-sunk)',
        }}
      >
        <AuthAside />
      </div>
    </div>
  );
}
