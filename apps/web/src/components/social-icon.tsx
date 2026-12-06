import {
  siFacebook,
  siGooglemaps,
  siInstagram,
  siPinterest,
  siTelegram,
  siThreads,
  siWhatsapp,
  siX,
  siYoutube,
} from 'simple-icons';

/** Brand marks (simple-icons, CC0) + a few drawn here. All 24×24, filled. */
const PATHS: Record<string, { path: string; color: string }> = {
  instagram: { path: siInstagram.path, color: '#E4405F' },
  facebook: { path: siFacebook.path, color: '#0866FF' },
  youtube: { path: siYoutube.path, color: '#FF0000' },
  x: { path: siX.path, color: 'currentColor' },
  telegram: { path: siTelegram.path, color: '#26A5E4' },
  pinterest: { path: siPinterest.path, color: '#BD081C' },
  threads: { path: siThreads.path, color: 'currentColor' },
  googleMaps: { path: siGooglemaps.path, color: '#4285F4' },
  whatsapp: { path: siWhatsapp.path, color: '#25D366' },
  linkedin: {
    // Rounded square with "in".
    path: 'M4 2h16a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Zm2.2 7.5V18h2.7V9.5H6.2Zm1.35-4.2a1.55 1.55 0 1 0 0 3.1 1.55 1.55 0 0 0 0-3.1ZM10.6 9.5V18h2.7v-4.4c0-1.2.4-2.2 1.7-2.2 1.2 0 1.4 1 1.4 2.3V18h2.7v-4.9c0-2.6-.6-3.8-3.1-3.8-1.3 0-2.2.7-2.6 1.4V9.5h-2.8Z',
    color: '#0A66C2',
  },
  website: {
    path: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm6.9 6h-3a15.7 15.7 0 0 0-1.4-3.6A8 8 0 0 1 18.9 8ZM12 4.1c.8 1.1 1.5 2.4 1.9 3.9h-3.8c.4-1.5 1.1-2.8 1.9-3.9ZM4.3 14a8.2 8.2 0 0 1 0-4h3.4a16.5 16.5 0 0 0 0 4H4.3Zm.8 2h3a15.7 15.7 0 0 0 1.4 3.6A8 8 0 0 1 5.1 16Zm3-8h-3a8 8 0 0 1 4.4-3.6C8.9 5.5 8.4 6.7 8.1 8ZM12 19.9c-.8-1.1-1.5-2.4-1.9-3.9h3.8c-.4 1.5-1.1 2.8-1.9 3.9Zm2.3-5.9H9.7a14.7 14.7 0 0 1 0-4h4.6a14.7 14.7 0 0 1 0 4Zm.2 5.6c.6-1.1 1.1-2.3 1.4-3.6h3a8 8 0 0 1-4.4 3.6Zm1.8-5.6a16.5 16.5 0 0 0 0-4h3.4a8.2 8.2 0 0 1 0 4h-3.4Z',
    color: 'currentColor',
  },
  phone: {
    path: 'M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1l-2.2 2.23Z',
    color: 'currentColor',
  },
  email: {
    path: 'M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm0 4.2V18h16V8.2l-8 5-8-5ZM4.4 6 12 10.8 19.6 6H4.4Z',
    color: 'currentColor',
  },
};

export function SocialIcon({
  name,
  size = 20,
  brand = true,
  className,
}: {
  name: string;
  size?: number;
  brand?: boolean; // brand colour, or the surrounding text colour
  className?: string;
}) {
  const icon = PATHS[name] ?? PATHS.website!;
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      aria-hidden
      focusable="false"
      className={className}
      fill={brand ? icon.color : 'currentColor'}
    >
      <path d={icon.path} />
    </svg>
  );
}
