import { describe, expect, it } from 'vitest';
import { buildStyle } from '../src/map-style';
import { exitsQuery, exitTitle, toExits } from '../src/transit/exits';
import { mergeStops } from '../src/transit/times';

const stop = (id: string, name: string, lon: number, lat: number) => ({ id, name, lon, lat });

describe('arrêts réunis', () => {
  it('fait un seul point par nom proche, sans mélanger les autres', () => {
    const merged = mergeStops([
      stop('metro', 'Étienne Marcel', 2.3489, 48.8638),
      stop('bus-a', 'Etienne-Marcel', 2.3470, 48.8641),
      stop('bus-b', 'Tiquetonne', 2.3510, 48.8650),
      stop('loin', 'Étienne Marcel', 2.3600, 48.8638),
    ]);
    expect(merged.map((s) => s.id)).toEqual(['metro', 'bus-b', 'loin']);
    expect(merged[0]!.radius).toBeGreaterThan(150);
  });
});

describe('sorties de métro', () => {
  it('lit le numéro, le nom et l’accès en fauteuil', () => {
    const [a, b] = toExits([{ id: 1, lat: 1, lon: 2, tags: { ref: '3', name: 'Rue de Turbigo', wheelchair: 'no' } }, { id: 2, lat: 1, lon: 2 }]);
    expect(a).toMatchObject({ ref: '3', name: 'Rue de Turbigo', wheelchair: false });
    expect([exitTitle(a!), exitTitle(b!)]).toEqual(['Sortie 3', 'Sortie de métro']);
    expect(exitsQuery([1, 2, 3, 4])).toContain('(2,1,4,3)');
  });
});

describe('carte épurée', () => {
  it('cache forêts, parcs et ferries vus de loin', () => {
    const layers = buildStyle('sombre').layers;
    for (const id of ['wood', 'grass', 'park', 'ferry']) expect(layers.find((l) => l.id === id)!.minzoom).toBeGreaterThanOrEqual(9);
  });
});
