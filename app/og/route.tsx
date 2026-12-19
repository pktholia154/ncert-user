import { ImageResponse } from 'next/og';
import type { NextRequest } from 'next/server';
import { SITE_NAME } from '@/lib/seo/structured-data';

export const runtime = 'edge';

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const rawTitle = (searchParams.get('title') || `${SITE_NAME} — NCERT Notes, Solutions & Quizzes`).trim();
  const rawSubtitle = (
    searchParams.get('subtitle') ||
    'Structured CBSE & NCERT revision notes, step-by-step solutions, and tiered MCQ practice.'
  ).trim();
  const rawBadge = (searchParams.get('badge') || `${SITE_NAME} Curriculum Library · Classes 6–12`).trim();

  const title = rawTitle.slice(0, 92);
  const subtitle = rawSubtitle.slice(0, 140);
  const badge = rawBadge.slice(0, 56);

  return new ImageResponse(
    (
      <div
        style={{
          width: '1200px',
          height: '630px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '64px 72px',
          background: 'linear-gradient(135deg, #0b1120 0%, #1e1b4b 58%, #312e81 100%)',
          color: '#f8fafc',
          fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
        }}
      >
        {/* Top Row: Brand & Badge */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            width: '100%',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <div
              style={{
                width: '48px',
                height: '48px',
                borderRadius: '12px',
                background: '#16a34a',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '26px',
                fontWeight: 800,
                color: '#ffffff',
              }}
            >
              ✓
            </div>
            <div style={{ fontSize: '28px', fontWeight: 700, letterSpacing: '-0.02em' }}>
              {SITE_NAME}
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              padding: '10px 20px',
              borderRadius: '10px',
              background: 'rgba(99, 102, 241, 0.22)',
              border: '1px solid rgba(165, 180, 252, 0.35)',
              color: '#e0e7ff',
              fontSize: '20px',
              fontWeight: 600,
            }}
          >
            {badge}
          </div>
        </div>

        {/* Center Content: Title + Subtitle */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', maxWidth: '1020px' }}>
          <div
            style={{
              fontSize: title.length > 58 ? '48px' : '56px',
              fontWeight: 800,
              lineHeight: 1.15,
              letterSpacing: '-0.03em',
              color: '#ffffff',
            }}
          >
            {title}
          </div>
          <div
            style={{
              fontSize: '26px',
              fontWeight: 400,
              lineHeight: 1.4,
              color: '#cbd5e1',
            }}
          >
            {subtitle}
          </div>
        </div>

        {/* Bottom Bar */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingTop: '24px',
            borderTop: '1px solid rgba(148, 163, 184, 0.25)',
            fontSize: '20px',
            color: '#94a3b8',
          }}
        >
          <div style={{ display: 'flex', gap: '24px', color: '#c7d2fe', fontWeight: 600 }}>
            <span>Overview</span>
            <span>·</span>
            <span>Revision Notes</span>
            <span>·</span>
            <span>NCERT Solutions</span>
            <span>·</span>
            <span>MCQ Quizzes</span>
          </div>
          <div style={{ fontWeight: 600, color: '#e2e8f0' }}>ncert-ed.com</div>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      headers: {
        'Cache-Control': 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400',
      },
    },
  );
}
