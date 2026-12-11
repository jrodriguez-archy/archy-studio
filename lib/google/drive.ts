import 'server-only';

// Drive and Docs calls with a person's access token (scope drive.file).

const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const PPTX = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';

async function google<T>(token: string, url: string, init: RequestInit = {}): Promise<T> {
  const r = await fetch(url, { ...init, headers: { authorization: `Bearer ${token}`, ...(init.headers ?? {}) }, signal: AbortSignal.timeout(90_000) });
  if (!r.ok) {
    const body = await r.text().catch(() => '');
    throw new Error(`Google ${r.status}: ${body.slice(0, 300)}`);
  }
  return (r.headers.get('content-type') ?? '').includes('json') ? ((await r.json()) as T) : ((await r.arrayBuffer()) as T);
}

// An Office file becomes its Google kind in the person's Drive (My Drive), named `name`.
async function uploadConverted(token: string, name: string, file: Buffer, from: string, to: string, edit: string): Promise<{ id: string; url: string }> {
  const boundary = `studio${Date.now()}`;
  const meta = JSON.stringify({ name, mimeType: to });
  const body = Buffer.concat([
    Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${boundary}\r\nContent-Type: ${from}\r\n\r\n`),
    file, Buffer.from(`\r\n--${boundary}--`),
  ]);
  const f = await google<{ id: string; webViewLink: string }>(token, 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink', {
    method: 'POST', headers: { 'content-type': `multipart/related; boundary=${boundary}` }, body,
  });
  return { id: f.id, url: f.webViewLink ?? `${edit}${f.id}/edit` };
}
// A file this app made, rewritten in place from a new Office file: the same id and link, its sharing and
// folder kept (a fixed version the requester may already have sent around). drive.file reaches only files
// Studio created, so another id fails and the caller makes a new one instead.
async function updateConverted(token: string, id: string, name: string, file: Buffer, from: string, edit: string): Promise<{ id: string; url: string }> {
  const boundary = `studio${Date.now()}`;
  const body = Buffer.concat([
    Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name })}\r\n--${boundary}\r\nContent-Type: ${from}\r\n\r\n`),
    file, Buffer.from(`\r\n--${boundary}--`),
  ]);
  const f = await google<{ id: string; webViewLink: string }>(token, `https://www.googleapis.com/upload/drive/v3/files/${id}?uploadType=multipart&fields=id,webViewLink`, {
    method: 'PATCH', headers: { 'content-type': `multipart/related; boundary=${boundary}` }, body,
  });
  return { id: f.id, url: f.webViewLink ?? `${edit}${f.id}/edit` };
}
export const updateDoc = (token: string, id: string, name: string, docx: Buffer) => updateConverted(token, id, name, docx, DOCX, 'https://docs.google.com/document/d/');
export const updateSlides = (token: string, id: string, name: string, pptx: Buffer) => updateConverted(token, id, name, pptx, PPTX, 'https://docs.google.com/presentation/d/');
export const uploadAsDoc = (token: string, name: string, docx: Buffer) =>
  uploadConverted(token, name, docx, DOCX, 'application/vnd.google-apps.document', 'https://docs.google.com/document/d/');
export const uploadAsSlides = (token: string, name: string, pptx: Buffer) =>
  uploadConverted(token, name, pptx, PPTX, 'application/vnd.google-apps.presentation', 'https://docs.google.com/presentation/d/');

type Para = { startIndex: number; endIndex: number; paragraph?: { elements?: { textRun?: { content?: string } }[] } };

// The checklist lines (plain paragraphs in the upload) become native Google checklists.
export async function makeChecklists(token: string, id: string, items: string[]): Promise<number> {
  // Throws with Google's answer, so the tool can say why the boxes are missing.
  if (!items.length) return 0;
  const doc = await google<{ revisionId: string; body: { content: Para[] } }>(token,
    `https://docs.googleapis.com/v1/documents/${id}?fields=revisionId,body.content(startIndex,endIndex,paragraph(elements(textRun(content))))`);
  const want = new Set(items.map((t) => t.trim()));
  const ranges: { startIndex: number; endIndex: number }[] = [];
  for (const el of doc.body.content) {
    const text = (el.paragraph?.elements ?? []).map((e) => e.textRun?.content ?? '').join('').trim();
    if (!el.paragraph || !want.has(text)) continue;
    const last = ranges[ranges.length - 1];
    if (last && last.endIndex === el.startIndex) last.endIndex = el.endIndex;
    else ranges.push({ startIndex: el.startIndex, endIndex: el.endIndex });
  }
  if (!ranges.length) return 0;
  await google(token, `https://docs.googleapis.com/v1/documents/${id}:batchUpdate`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      // Google's checklist sits 36 pt in; the master's bullets start at the margin, so the boxes do too.
      requests: ranges.flatMap((range) => [
        { createParagraphBullets: { range, bulletPreset: 'BULLET_CHECKBOX' } },
        { updateParagraphStyle: { range, paragraphStyle: { indentFirstLine: { magnitude: 0, unit: 'PT' }, indentStart: { magnitude: 20, unit: 'PT' } }, fields: 'indentFirstLine,indentStart' } },
      ]),
      writeControl: { requiredRevisionId: doc.revisionId },
    }),
  });
  return ranges.length;
}

// When Studio last wrote a file, kept on the file itself (Drive appProperties, private to this app): a
// fixed version may rewrite it only while nobody has changed it by hand since.
export async function stampWritten(token: string, id: string): Promise<void> {
  await google(token, `https://www.googleapis.com/drive/v3/files/${id}?fields=id`, {
    method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ appProperties: { studioWrittenAt: new Date().toISOString() } }),
  }).catch(() => {});
}
/** Changed in Google after Studio's last write (two minutes of slack for Google's own processing)? null: unknown. */
export async function editedSinceStudio(token: string, id: string): Promise<{ edited: boolean; at: string } | null> {
  try {
    const f = await google<{ modifiedTime?: string; appProperties?: { studioWrittenAt?: string } }>(token, `https://www.googleapis.com/drive/v3/files/${id}?fields=modifiedTime,appProperties`);
    const wrote = f.appProperties?.studioWrittenAt;
    if (!wrote || !f.modifiedTime) return null;
    return { edited: Date.parse(f.modifiedTime) - Date.parse(wrote) > 120_000, at: f.modifiedTime };
  } catch {
    return null;
  }
}

// The Doc or deck as Google lays it out (its PDF export), for the page or slide check.
export async function exportPdf(token: string, id: string): Promise<Uint8Array | null> {
  try {
    return new Uint8Array(await google<ArrayBuffer>(token, `https://www.googleapis.com/drive/v3/files/${id}/export?mimeType=application/pdf`));
  } catch {
    return null;
  }
}

// A Doc or deck this app made, to the person's trash (when a new version replaces it). drive.file only reaches
// files Studio created, so another file id simply fails.
export async function trashDoc(token: string, id: string): Promise<boolean> {
  try {
    await google(token, `https://www.googleapis.com/drive/v3/files/${id}?fields=id`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ trashed: true }) });
    return true;
  } catch {
    return false;
  }
}
export const docIdOf = (urlOrId: string) => urlOrId.match(/\/document\/d\/([\w-]{20,})/)?.[1] ?? (/^[\w-]{20,}$/.test(urlOrId) ? urlOrId : null);
export const slidesIdOf = (urlOrId: string) => urlOrId.match(/\/presentation\/d\/([\w-]{20,})/)?.[1] ?? (/^[\w-]{20,}$/.test(urlOrId) ? urlOrId : null);
