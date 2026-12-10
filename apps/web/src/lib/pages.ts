// Pure helpers for policy/about pages (no Next.js imports, so node:test can run them).
import type { PageSlug } from '@nextzen/shared';

export const pageHref = (slug: PageSlug) => (slug === 'about' ? '/about' : `/legal/${slug}`);

export type Block =
  { type: 'h'; text: string } | { type: 'p'; text: string } | { type: 'ul'; items: string[] };

/**
 * Turns the admin's plain text into blocks: blank line = paragraph, "## " = heading,
 * "- " = bullet. Rendered as React text, so nothing in it can run as HTML.
 */
export function toBlocks(body: string): Block[] {
  const out: Block[] = [];
  for (const chunk of body.replace(/\r\n/g, '\n').split(/\n\s*\n/)) {
    let list: string[] | null = null;
    let para: string[] = [];
    const flush = () => {
      if (para.length) out.push({ type: 'p', text: para.join(' ') });
      para = [];
    };
    for (const raw of chunk.split('\n')) {
      const line = raw.trim();
      if (!line) continue;
      if (line.startsWith('## ')) {
        flush();
        list = null;
        out.push({ type: 'h', text: line.slice(3).trim() });
      } else if (/^[-•*] /.test(line)) {
        flush();
        if (!list) out.push({ type: 'ul', items: (list = []) });
        list.push(line.slice(2).trim());
      } else {
        list = null;
        para.push(line);
      }
    }
    flush();
  }
  return out;
}

/** Meta description for a page: its first paragraph(s) as plain text. */
export function pageSummary(body: string): string {
  const paras = toBlocks(body).flatMap((b) => (b.type === 'p' ? [b.text] : []));
  let out = '';
  for (const p of paras) {
    out = out ? `${out} ${p}` : p;
    if (out.length >= 120) break;
  }
  return out;
}
