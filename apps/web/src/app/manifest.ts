import type { MetadataRoute } from 'next';
import { SITE_NAME } from '@/lib/seo';

/** Lets people add the site to their home screen (needed for alerts on an iPhone). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: SITE_NAME,
    short_name: 'NextZen',
    start_url: '/',
    display: 'standalone',
    background_color: '#FFFFFF',
    theme_color: '#FFFFFF',
    icons: [{ src: '/icon.png', sizes: '192x192', type: 'image/png' }],
  };
}
