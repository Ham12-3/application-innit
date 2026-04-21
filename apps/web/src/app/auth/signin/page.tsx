'use client';

import { useState } from 'react';
import { signIn } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Btn, Field, Input } from '@/components/ap/primitives';
import AuthAside from '../AuthAside';

export default function SignIn() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const result = await signIn('credentials', {
        redirect: false,
        email,
        password,
      });
      if (result?.error) {
        setError(result.error);
      } else {
        router.push('/dashboard');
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
            $ apply-pilot auth login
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
            Welcome back.
          </h1>
          <p className="dim" style={{ fontSize: 'var(--t-base)', marginBottom: 40, lineHeight: 1.6 }}>
            Resume your agent. Sign in to pick up where your queue left off.
          </p>
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
            <Field label="email" id="e">
              <Input
                id="e"
                type="email"
                autoFocus
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </Field>
            <Field label="password" id="p">
              <div style={{ display: 'flex', alignItems: 'center', borderBottom: '1px solid var(--rule)' }}>
                <input
                  className="inp"
                  style={{ borderBottom: 0 }}
                  type={show ? 'text' : 'password'}
                  id="p"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  onClick={() => setShow((s) => !s)}
                  className="mono faint"
                  style={{ fontSize: 'var(--t-xs)', padding: '0 4px' }}
                >
                  {show ? 'hide' : 'show'}
                </button>
              </div>
            </Field>
            {error && <div className="field-help field-err">{error}</div>}
            <Btn
              type="submit"
              variant="accent"
              size="lg"
              style={{ justifyContent: 'space-between', width: '100%' }}
              loading={loading}
              disabled={loading}
            >
              <span>{loading ? 'signing in…' : 'sign in'}</span>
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
            new here?{' '}
            <Link href="/auth/signup">create account →</Link>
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
