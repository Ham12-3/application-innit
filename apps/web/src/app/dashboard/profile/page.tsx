import { getServerSession } from "next-auth/next";
import { authOptions } from "../../api/auth/[...nextauth]/route";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { TopNav, Flash, DesignSystemPill } from "@/components/ap/primitives";
import { PageHead, Group } from "@/components/ap/layout";

function strengthOf(profile: {
  fullName: string | null;
  phone: string | null;
  baseCvText: string;
  skills: string[];
  experience: string;
} | null): { pct: number; checks: { label: string; done: boolean }[] } {
  const checks = [
    { label: 'contact info', done: Boolean(profile?.fullName && profile?.phone) },
    { label: 'base cv uploaded', done: Boolean(profile?.baseCvText && profile.baseCvText.length > 100) },
    { label: 'skills listed', done: Boolean(profile?.skills && profile.skills.length >= 3) },
    { label: 'experience summary', done: Boolean(profile?.experience && profile.experience.length > 20) },
  ];
  const pct = Math.round((checks.filter(c => c.done).length / checks.length) * 100);
  return { pct, checks };
}

function Check({ done, label }: { done: boolean; label: string }) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        fontSize: 'var(--t-sm)',
        color: done ? 'var(--fg)' : 'var(--fg-faint)',
        padding: '6px 0',
      }}
    >
      <span
        style={{
          width: 14,
          height: 14,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          border: done ? 'none' : '1px dashed var(--rule)',
          color: 'var(--c-ok)',
          flexShrink: 0,
          fontFamily: 'var(--f-mono)',
        }}
      >
        {done ? '✓' : ''}
      </span>
      {label}
    </div>
  );
}

export default async function ProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ success?: string }>;
}) {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/auth/signin");

  const profile = await prisma.profile.findUnique({
    where: { userId: session.user.id },
  });

  const { success } = await searchParams;
  const showFlash = success === 'true';
  const { pct, checks } = strengthOf(profile);

  return (
    <div>
      <TopNav active="profile" email={session.user.email ?? undefined} />
      <main style={{ maxWidth: 1280, margin: '0 auto', padding: '32px 40px 80px' }}>
        <PageHead
          cmd="$ apply-pilot profile"
          title="your cv and details"
          subtitle="used to tailor each application."
          right={showFlash ? <Flash>saved</Flash> : undefined}
        />

        <form
          action="/api/profile"
          method="POST"
          style={{ display: 'grid', gridTemplateColumns: '260px 1fr', gap: 56 }}
        >
          <aside style={{ position: 'sticky', top: 64, alignSelf: 'start' }}>
            <div className="label" style={{ marginBottom: 10 }}>
              PROFILE STRENGTH
            </div>
            <div
              style={{
                fontSize: 'var(--t-3xl)',
                fontFamily: 'var(--f-mono)',
                letterSpacing: '-0.02em',
              }}
            >
              <span className="num">{pct}</span>
              <span className="faint" style={{ fontSize: 'var(--t-lg)' }}>/100</span>
            </div>
            <div
              style={{
                height: 2,
                background: 'var(--rule-soft)',
                marginTop: 12,
                marginBottom: 20,
              }}
            >
              <div
                style={{ height: '100%', width: `${pct}%`, background: 'var(--accent)' }}
              />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              {checks.map((c) => (
                <Check key={c.label} done={c.done} label={c.label} />
              ))}
            </div>
          </aside>

          <div>
            <Group label="01" title="contact">
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 32 }}>
                <div className="field">
                  <label className="label" htmlFor="fullName">
                    full name
                  </label>
                  <input
                    className="inp"
                    id="fullName"
                    name="fullName"
                    defaultValue={profile?.fullName ?? ''}
                    placeholder="Abdulhamid Sonaike"
                  />
                </div>
                <div className="field">
                  <label className="label" htmlFor="phone">
                    phone
                  </label>
                  <input
                    className="inp"
                    id="phone"
                    name="phone"
                    type="tel"
                    defaultValue={profile?.phone ?? ''}
                    placeholder="+44 7700 900123"
                  />
                </div>
              </div>
            </Group>

            <Group label="02" title="base cv">
              <textarea
                className="textarea"
                name="baseCvText"
                rows={12}
                defaultValue={profile?.baseCvText ?? ''}
                placeholder="Paste your CV here. apply-pilot will rewrite it per role."
              />
            </Group>

            <Group label="03" title="skills" hint="comma-separated">
              <input
                className="inp"
                name="skills"
                defaultValue={profile?.skills?.join(', ') ?? ''}
                placeholder="TypeScript, Go, Python, React, PostgreSQL, Playwright"
              />
            </Group>

            <Group
              label="04"
              title="experience summary"
              hint="2–3 sentences · injected into cover letters"
            >
              <textarea
                className="textarea"
                name="experience"
                rows={4}
                defaultValue={profile?.experience ?? ''}
                placeholder="Final-year CS student at Queen Mary University of London. Backend experience at a fintech. Open source contributor. Looking for internships or new-grad roles in infra or product eng."
              />
            </Group>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                marginTop: 32,
                paddingTop: 20,
                borderTop: '1px solid var(--rule)',
              }}
            >
              <button type="submit" className="btn btn-accent btn-lg">
                save profile
              </button>
              <button type="reset" className="btn btn-ghost btn-lg">
                discard
              </button>
            </div>
          </div>
        </form>
      </main>
      <DesignSystemPill />
    </div>
  );
}
