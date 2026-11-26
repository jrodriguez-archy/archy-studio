import { describe, expect, it } from 'vitest';
import { compose, withStableIds } from '@/lib/compose';
import { mascot2dIndex, pickFigure, renderFor } from '@/lib/mascot2d';

// The 2D mascot: a library render picked by pose or face and camera, in the file made for its ground.

const piece = (attrs: string, style = 'position: absolute; left: 400px; top: 640px; width: 560px') =>
  withStableIds(`<div data-piece="mascot-2d" ${attrs} style="${style}"></div>`);

describe('2D mascot', () => {
  it('maps each ground to its render', () => {
    expect(renderFor('white')).toBe('plain');
    expect(renderFor('ice')).toBe('shell');
    expect(renderFor('navy')).toBe('navy');
    expect(renderFor('royal')).toBe('royal');
    expect(renderFor('orange')).toBeNull();
  });
  it('picks by pose, face and facing, front first', async () => {
    const { figures } = await mascot2dIndex();
    expect(figures.length).toBeGreaterThan(200);
    const laugh = pickFigure(figures, { pose: 'laugh' });
    expect('figure' in laugh && laugh.figure.id).toBe('body-laugh-front');
    const love = pickFigure(figures, { expression: 'love', facing: 'left' });
    expect('figure' in love && love.figure.id).toBe('expr-love-q3r');
    const head = pickFigure(figures, { form: 'head', expression: 'wink', move: 'tilt', camera: 'q3l' });
    expect('figure' in head && head.figure.id).toBe('head-wink-q3l-tilt');
    expect('problem' in pickFigure(figures, { pose: 'dance' })).toBe(true);
  });
  it('draws the render for the ground, its height from the width', async () => {
    const out = await compose({ html: piece('data-pose="tilt" data-ground="royal"'), width: 1080, height: 1350, brand: 'archy' });
    expect(out.problems).toEqual([]);
    const tag = out.page.match(/<div[^>]*data-figure="[^"]*"[^>]*>/)![0];
    expect(tag).toMatch(/data-figure="body-tilt-front-royal"/);
    expect(tag).toMatch(/kit\/mascot2d\/v1\/body-tilt-front-royal\.webp/);
    expect(tag).toMatch(/height: \d+(\.\d)?px/);
  });
  it('names a missing ground, a missing width and a figure cut by the margins', async () => {
    const a = await compose({ html: piece('data-pose="tilt"'), width: 1080, height: 1350, brand: 'archy' });
    expect(a.problems.join(' ')).toMatch(/needs data-ground/);
    const b = await compose({ html: piece('data-ground="navy"', 'position: absolute; left: 80px; top: 80px'), width: 1080, height: 1350, brand: 'archy' });
    expect(b.problems.join(' ')).toMatch(/needs a width/);
    const c = await compose({ html: piece('data-ground="navy"', 'position: absolute; left: 700px; top: 900px; width: 560px'), width: 1080, height: 1350, brand: 'archy' });
    expect(c.problems.join(' ')).toMatch(/inside the 80 px margins/);
  });
});
