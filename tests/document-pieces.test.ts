import { describe, expect, it } from 'vitest';
import { expandPagePieces } from '@/lib/document-pieces';

const at = { page: 2, total: 4, width: 1275, height: 1650 };

describe('expandPagePieces', () => {
  it('writes the folio with the page number and the total', () => {
    const { html } = expandPagePieces('<div data-piece="folio"></div>', at);
    expect(html).toContain('archy.com · 2 of 4');
    expect(html).toContain('data-name="Folio"');
    expect(html).not.toContain('data-piece="logo"');
  });
  it('adds the logo and the dark colour when asked', () => {
    const { html } = expandPagePieces('<div data-piece="folio" data-on="dark" data-logo="true"></div>', at);
    expect(html).toContain('data-piece="logo"');
    expect(html).toContain('var(--color-blue-tint-300)');
  });
  it('writes the cover with its label, two-colour title and meta', () => {
    const { html, problems } = expandPagePieces('<div data-piece="cover" data-label="Trial recap" data-title="Your trial," data-accent="in results." data-meta="February 4, 2027"></div>', { ...at, page: 1 });
    expect(problems).toEqual([]);
    expect(html).toContain('Cover Band');
    expect(html).toContain('Your trial, <span style="color: var(--color-blue-tint-300)">in results.</span>');
    expect(html).toContain('Trial recap');
    expect(html).toContain('February 4, 2027');
  });
  it('steps a long cover title down so it stays under the logo', () => {
    const long = expandPagePieces('<div data-piece="cover" data-title="Archy x Fortune Management" data-accent="Partnership Proposal"></div>', { ...at, page: 1 }).html;
    expect(long).toContain('font: 600 76px');
    const short = expandPagePieces('<div data-piece="cover" data-title="Your trial," data-accent="in results."></div>', { ...at, page: 1 }).html;
    expect(short).toContain('font: 600 96px');
  });
  it('lays a page body out as one column with its head and nested blocks', () => {
    const { html, problems } = expandPagePieces('<div data-piece="page-body" data-label="Terms" data-title="Clear terms" data-gap="32"><div data-name="A"><div>x</div></div><div data-name="B">y</div></div><div data-piece="folio"></div>', at);
    expect(problems).toEqual([]);
    expect(html).toContain('data-name="Page body"');
    expect(html).toContain('Clear terms');
    expect(html).toContain('gap: 32px');
    expect(html).toContain('<div data-name="A"><div>x</div></div><div data-name="B">y</div></div></div>');
    expect(html).toContain('archy.com · 2 of 4');
  });
  it('writes the page head, and asks for a title when there is none', () => {
    expect(expandPagePieces('<div data-piece="page-head" data-label="Next steps" data-title="From yes to live"></div>', at).html).toContain('From yes to live');
    expect(expandPagePieces('<div data-piece="page-head"></div>', at).problems).toEqual(['The page-head piece needs data-title.']);
  });
});
