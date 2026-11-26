import { describe, expect, it } from 'vitest';
import { logoColorFor, medianLuminance, ROYAL, WHITE } from '../lib/logo-on-photo';

const px = (rgb: number[][], a = 255) => Buffer.from(rgb.flatMap((c) => [...c, a]));

describe('logo over a photo', () => {
  it('reads the median luminance and skips transparent pixels', () => {
    expect(medianLuminance(px([[255, 255, 255], [255, 255, 255], [0, 0, 0]]), 4)).toBeCloseTo(1);
    expect(medianLuminance(Buffer.concat([px([[0, 0, 0]]), px([[255, 255, 255]], 0)]), 4)).toBe(0);
    expect(medianLuminance(Buffer.from([20, 20, 20, 30, 30, 30, 240, 240, 240]), 3)).toBeLessThan(0.2);
  });
  it('is Royal on a light photo and white on a dark one', () => {
    expect(logoColorFor(0.9)).toBe(ROYAL);
    expect(logoColorFor(0.1)).toBe(WHITE);
    expect(logoColorFor(0.55)).toBe(WHITE);
  });
});
