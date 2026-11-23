import { describe, expect, it } from 'vitest';
import { placeNote, rejectNote } from '@/lib/archybot/why';

describe('what the placer says about where Archy went', () => {
  it('asks for another photo when the photo is the problem', () => {
    const n = placeNote({ kind: 'between', float: true, pitch: 12, why: { surface: { code: 'too_close', text: 'the free surface is less than 1.1 m from the camera' } } })!;
    expect(n).toContain('too_close');
    expect(n).toContain('another reading will not help');
    expect(n).toContain('archybot_plate');
  });
  it('asks for another reading when a rule ruled the surface out', () => {
    const n = placeNote({ float: true, why: { surface: { code: 'hands', text: "Archy would touch or cover someone's hands" } } })!;
    expect(n).toContain('read the photo again');
    expect(n).toContain('good result');
  });
  it('falls back to the camera pitch when the service gives no reason', () => {
    expect(placeNote({ float: true, pitch: -1.3 })).toContain('almost edge on');
    expect(placeNote({ float: true, pitch: 12 })).toContain('no free spot');
  });
  it('says when he stands away from the target, and nothing when all went as read', () => {
    expect(placeNote({ kind: 'surface', why: { surface: null, target: { code: 'hands', text: 'it covered a hand' }, target_distance: 0.2 } })).toContain('it covered a hand');
    expect(placeNote({ kind: 'surface', why: { surface: null, target: { code: 'hands' }, target_distance: 0.03 } })).toBeNull();
    expect(placeNote({ kind: 'surface' })).toBeNull();
    expect(placeNote()).toBeNull();
  });
  it('says why there was no place at all', () => {
    // The refusal from the test of 2026-11-23: keep-out boxes covered the desk.
    const keepout = rejectNote({ kind: 'reject', why: { surface: { code: 'keepout', text: 'on a keep-out object' } } });
    expect(keepout).toContain('keepout (on a keep-out object)');
    expect(keepout).toContain('archybot_place, same job');
    expect(rejectNote({ why: { surface: { code: 'too_close' } } })).toContain('Another reading will not help');
    expect(rejectNote()).toContain('archybot_plate');
  });
});
