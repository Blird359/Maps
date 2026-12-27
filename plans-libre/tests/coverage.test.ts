import { describe, expect, it } from 'vitest';
import { FRANCE, SPAIN, zoneAt } from '../src/coverage';

describe('couverture des couches nationales', () => {
  it.each([
    ['Paris', [2.35, 48.85], 'metropole', undefined],
    ['Ajaccio', [8.74, 41.92], 'corse', undefined],
    ['Saint-Denis', [55.45, -20.88], 'reunion', undefined],
    ['Madrid', [-3.7, 40.42], undefined, 'peninsule'],
    ['Santa Cruz de Tenerife', [-16.25, 28.46], undefined, 'canaries'],
    ['Barcelone', [2.17, 41.39], undefined, 'peninsule'],
    ['Lisbonne', [-9.14, 38.72], undefined, undefined],
    ['Londres', [-0.12, 51.5], undefined, undefined],
  ] as [string, [number, number], string | undefined, string | undefined][])('%s', (_, p, fr, es) => {
    expect(zoneAt(FRANCE, p)?.id).toBe(fr);
    expect(zoneAt(SPAIN, p)?.id).toBe(es);
  });
});
