import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { EXPLORATION, compose } from './compose';
import type { Brand } from './brands';
import { pdfName } from './file-names';
import { renderDocumentPdf } from './renderer';
import { supabaseAdmin } from './supabase/admin';

// Documents: explorations whose formats are pages ("page-1", "page-2"…, all the same size: a letter or
// A4 page, a 16:9 slide). Each page is a design in the gallery like any other; the whole document is one
// PDF, drawn on demand from the pages' HTML, so a page fixed later is in the next download.

export const PAGE_FORMAT = /^page-(\d+)$/;
export const DOC_SIZES = { letter: { width: 1275, height: 1650 }, a4: { width: 1240, height: 1754 }, slide: { width: 1920, height: 1080 } } as const;
export type DocSize = keyof typeof DOC_SIZES;

type PageRow = { id: string; format: string; width: number; height: number; html: string | null; brand: Brand; set_title: string | null; created_at: string };

/** The document's live pages in order: the newest of each page number. */
export async function documentPages(setId: string): Promise<PageRow[]> {
  const { data } = await supabaseAdmin().from('renders').select('id, format, width, height, html, brand, set_title, created_at')
    .eq('set_id', setId).eq('template', EXPLORATION).is('archived_at', null).order('created_at', { ascending: false });
  const seen = new Set<string>();
  const pages = ((data ?? []) as PageRow[]).filter((r) => PAGE_FORMAT.test(r.format) && r.html && !seen.has(r.format) && seen.add(r.format));
  return pages.sort((a, b) => +a.format.match(PAGE_FORMAT)![1] - +b.format.match(PAGE_FORMAT)![1]);
}

export async function documentPdf(setId: string): Promise<{ pdf: Buffer; name: string }> {
  const pages = await documentPages(setId);
  if (!pages.length) throw new Error('No pages in this document.');
  const { width, height } = pages[0];
  const same = pages.filter((p) => p.width === width && p.height === height);
  const drawn = await Promise.all(same.map((p) => compose({ html: p.html!, width, height, brand: p.brand, title: p.set_title ?? undefined })));
  const title = pages.find((p) => p.set_title)?.set_title ?? 'Document';
  return { pdf: await renderDocumentPdf(drawn, width, height), name: pdfName(title) };
}

// The PDF link that works without signing in, for a few days (as File links do for a PNG).
const DAYS = 7;
const sign = (id: string, exp: number) => createHmac('sha256', process.env.FILE_LINK_SECRET || process.env.SUPABASE_SECRET_KEY || '').update(`pdf:${id}:${exp}`).digest('base64url');
export function directPdfLink(origin: string, setId: string) {
  const exp = Math.floor(Date.now() / 1000) + DAYS * 86400;
  return `${origin}/api/sets/${setId}/pdf?exp=${exp}&sig=${sign(setId, exp)}`;
}
export function directPdfOk(setId: string, exp: string | null, sig: string | null) {
  if (!exp || !sig || !/^\d+$/.test(exp) || +exp < Date.now() / 1000) return false;
  const want = Buffer.from(sign(setId, +exp)), got = Buffer.from(sig);
  return want.length === got.length && timingSafeEqual(want, got);
}
