import { describe, expect, it } from 'vitest';
import { smoothFix, type LocationFix } from '../src/location-utils';

const fix = (lon: number, lat: number, accuracy = 10): LocationFix => ({ lon, lat, accuracy, speed: null, heading: null });

describe('lissage de position', () => {
  it('laisse passer le premier fix et les désactivations', () => {
    const next = fix(2.35, 48.85);
    expect(smoothFix(null, next)).toBe(next);
    expect(smoothFix(fix(2.34, 48.84), next, false)).toBe(next);
  });

  it('atténue un petit saut sans changer la précision déclarée', () => {
    const result = smoothFix(fix(2.35, 48.85), fix(2.351, 48.851, 30));
    expect(result.lon).toBeGreaterThan(2.35);
    expect(result.lon).toBeLessThan(2.351);
    expect(result.accuracy).toBe(30);
  });

  it('accepte immédiatement un déplacement réel important', () => {
    const next = fix(2.5, 48.9);
    expect(smoothFix(fix(2.35, 48.85), next)).toBe(next);
  });
});
