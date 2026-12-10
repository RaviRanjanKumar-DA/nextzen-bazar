import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';
import { palette } from '@nextzen/ui-tokens';

// Share card for WhatsApp, Facebook, X, LinkedIn etc. Inherited by every page.
export const alt = 'NextZen Bazar: Shop and book services, all in one place';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default async function OpengraphImage() {
  const logo = await readFile(join(process.cwd(), 'public/brand/logo.png'));
  const logoSrc = `data:image/png;base64,${logo.toString('base64')}`;
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        padding: '72px 88px',
        background: palette.plum[600],
        color: '#FFFFFF',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 32 }}>
        <div style={{ display: 'flex', background: '#FFFFFF', borderRadius: 24, padding: 16 }}>
          <img src={logoSrc} width={203} height={159} alt="" />
        </div>
        <div style={{ fontSize: 84, fontWeight: 800 }}>NextZen Bazar</div>
      </div>
      <div style={{ marginTop: 48, fontSize: 48, fontWeight: 600, lineHeight: 1.2 }}>
        Shop and book services, all in one place
      </div>
      <div
        style={{
          marginTop: 40,
          display: 'flex',
          alignSelf: 'flex-start',
          background: palette.marigold[500],
          color: palette.marigold[900],
          borderRadius: 999,
          padding: '12px 28px',
          fontSize: 32,
          fontWeight: 700,
        }}
      >
        Coming soon to Patna, Bihar
      </div>
    </div>,
    size,
  );
}
