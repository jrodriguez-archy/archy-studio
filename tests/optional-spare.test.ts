import fs from 'node:fs/promises';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chromium, type Browser, type Page } from 'playwright-core';
import { ROOT } from '@/lib/templates';

// A spare optional row the design keeps hidden (Comparison's fifth row) shows when its slot is given,
// and goes with the other empty optionals when it is not. Needs Chromium.

const html = `<div data-node="root" style="position:relative; width:1080px; height:1350px">
  <div data-name="Table" style="display:flex; flex-direction:column; height:600px">
    <div data-optional="row-4" data-name="optional-row-4" style="display:flex; align-items:center; flex:1"><div data-slot="feature-4" data-slot-type="text">Four</div></div>
    <div data-optional="row-5" data-name="optional-row-5" style="display:none; align-items:center; flex:1"><div data-slot="feature-5" data-slot-type="text">Five</div></div>
  </div>
</div>`;

describe('spare optional rows', () => {
  let browser: Browser;
  let page: Page;
  beforeAll(async () => { browser = await chromium.launch(); });
  afterAll(async () => { await browser?.close(); });

  const run = async (values: Record<string, string>) => {
    page = await browser.newPage({ viewport: { width: 1080, height: 1350 } });
    await page.setContent(`<!doctype html><html><body style="margin:0">${html}</body></html>`);
    await page.addScriptTag({ content: await fs.readFile(path.join(ROOT, 'scripts', 'fit.js'), 'utf8') });
    await page.evaluate(async (v) => {
      const w = window as unknown as { __fill: (a: unknown) => Promise<unknown> };
      await w.__fill({ format: 'post', formats: ['post'], values: v, rules: { slots: {} }, limits: {} });
    }, values);
    return page.evaluate(() => {
      const r5 = document.querySelector('[data-optional="row-5"]') as HTMLElement | null;
      return { row5: r5 ? getComputedStyle(r5).display : 'removed', text: r5?.textContent?.trim() ?? null };
    });
  };

  it('shows the hidden fifth row when it is given', async () => {
    expect(await run({ 'feature-4': 'Four', 'feature-5': 'Patient texting' })).toEqual({ row5: 'flex', text: 'Patient texting' });
  });
  it('removes it when it is left empty', async () => {
    expect((await run({ 'feature-4': 'Four', 'feature-5': '' })).row5).toBe('removed');
  });
});
