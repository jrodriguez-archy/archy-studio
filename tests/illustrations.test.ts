import { describe, expect, it } from 'vitest';
import { kindOf, resolveArt } from '@/lib/art';
import { compose, withStableIds } from '@/lib/compose';
import { fileForGround, findIllustrations, illustrationIndex } from '@/lib/illustrations';

// The illustration library: found by the message, drawn in the file made for the ground (white hair on
// dark grounds), never straight on Royal.
const noImages = async (v: string) => v;

describe('illustrations', () => {
  it('has the library with dark-ground files for people', async () => {
    const { illustrations } = await illustrationIndex();
    expect(illustrations.length).toBeGreaterThanOrEqual(120);
    const team = illustrations.find((i) => i.id === 'team-table')!;
    expect(team.people && team.files.dark).toBeTruthy();
    const cal = illustrations.find((i) => i.id === 'calendar-check')!;
    expect(cal.register).toBe('sticker');
    expect(cal.files.dark).toBeUndefined();
  });
  it('picks the file for the ground and refuses Royal', async () => {
    const team = (await illustrationIndex()).illustrations.find((i) => i.id === 'team-table')!;
    const dark = fileForGround(team, 'navy');
    expect('file' in dark && dark.file.path).toMatch(/team-table-dark\.webp$/);
    const light = fileForGround(team, 'ice');
    expect('file' in light && light.file.path).toMatch(/team-table\.webp$/);
    expect(fileForGround(team, 'royal')).toHaveProperty('problem');
  });
  it('finds by the message', async () => {
    const { illustrations } = await illustrationIndex();
    const ids = findIllustrations(illustrations, { query: 'appointment reminders' }).map((i) => i.id);
    expect(ids.slice(0, 6)).toEqual(expect.arrayContaining(['reminder-at-home']));
    expect(findIllustrations(illustrations, { query: 'celebration', register: 'sticker' }).every((i) => i.register === 'sticker')).toBe(true);
    expect(findIllustrations(illustrations, { register: 'fine', people: false }).every((i) => i.register === 'fine' && !i.people)).toBe(true);
  });
  it('fills an art slot with illustration:<id>', async () => {
    expect(kindOf('illustration:team-table')).toBe('illustration');
    const ok = { accepts: ['illustration' as const, 'mascot-2d' as const] };
    const a = await resolveArt('illustration:team-table', ok, 'navy', noImages);
    expect(a.kind === 'image' && a.figure).toBe('team-table-dark');
    // only slots that list illustrations take them (a slot for an image that bleeds off the edge does not)
    await expect(resolveArt('illustration:team-table', { accepts: ['image'] }, 'white', noImages)).rejects.toThrow(/takes image/);
    await expect(resolveArt('illustration:team-table', undefined, 'white', noImages)).rejects.toThrow(/not illustration/);
    await expect(resolveArt('illustration:team-table', ok, 'royal', noImages)).rejects.toThrow(/Royal/);
    await expect(resolveArt('illustration:nope', ok, 'white', noImages)).rejects.toThrow(/unknown id/);
  });
  it('keeps a small slot to stickers and the templates that take them', async () => {
    const small = { accepts: ['mascot' as const, 'illustration' as const], illustration: ['sticker' as const] };
    await expect(resolveArt('illustration:trophy', small, 'white', noImages)).resolves.toMatchObject({ kind: 'image' });
    await expect(resolveArt('illustration:team-table', small, 'white', noImages)).rejects.toThrow(/takes sticker/);
    const { prepareFill } = await import('@/lib/fill');
    const plan = await prepareFill({ template: 'milestone', format: 'post', design: 'thank-you', theme: 'navy', slots: { 'art-mascot': 'illustration:trophy' }, fillDefaults: true });
    expect(JSON.parse(plan.fill.values['art-mascot']!).figure).toBe('trophy-dark');
    await expect(prepareFill({ template: 'milestone', format: 'post', design: 'thank-you', theme: 'royal', slots: { 'art-mascot': 'illustration:trophy' }, fillDefaults: true })).rejects.toThrow(/White or Navy theme/);
    await expect(prepareFill({ template: 'holiday', format: 'post', design: 'peek', theme: 'navy', slots: { 'art-mascot': 'illustration:gift-box' }, fillDefaults: true })).rejects.toThrow(/takes mascot/);
  });
  it('draws data-piece="illustration" in an exploration', async () => {
    const html = withStableIds('<div data-piece="illustration" data-id="team-table" data-ground="white" style="position: absolute; left: 140px; top: 600px; width: 800px"></div><div data-piece="illustration" data-id="team-table" data-ground="royal" style="position: absolute; left: 140px; top: 100px; width: 400px"></div>');
    const out = await compose({ html, width: 1080, height: 1350, brand: 'archy' });
    expect(out.page).toMatch(/data-figure="team-table-light"[^>]*team-table\.webp/);
    expect(out.images.some((u) => u.endsWith('team-table.webp'))).toBe(true);
    expect(out.problems.join(' ')).toMatch(/Royal/);
  });
});

describe('night out templates', () => {
  it('retires Night Out Scorecard for Night Out Scene', async () => {
    const { listTemplates } = await import('@/lib/templates');
    const ids = (await listTemplates('archy', true)).map((m) => m.id);
    expect(ids).toContain('night-out-scene');
    expect(ids).not.toContain('night-out-scorecard');
  });
  it('takes a sticker in Night Out Illustration and an ink scene in Night Out Scene', async () => {
    const { prepareFill } = await import('@/lib/fill');
    const ill = await prepareFill({ template: 'night-out-illustration', format: 'post', slots: { 'art-illustration': 'illustration:microphone' }, fillDefaults: true });
    expect(JSON.parse(ill.fill.values['art-illustration']!)).toMatchObject({ figure: 'microphone-dark', stay: true });
    await expect(prepareFill({ template: 'night-out-illustration', format: 'post', slots: { 'art-illustration': 'illustration:golf-event' }, fillDefaults: true })).rejects.toThrow(/takes sticker/);
    const scene = await prepareFill({ template: 'night-out-scene', format: 'og', slots: { 'art-scene': 'illustration:golf-event' }, fillDefaults: true });
    expect(JSON.parse(scene.fill.values['art-scene']!).figure).toBe('golf-event-dark');
    await expect(prepareFill({ template: 'night-out-scene', format: 'og', slots: { 'art-scene': 'illustration:trophy' }, fillDefaults: true })).rejects.toThrow(/takes ink or fine/);
  });
});
