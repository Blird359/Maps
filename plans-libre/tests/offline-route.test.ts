import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildGraph, buildManeuvers, computeOfflineRoute, downloadZone, findPath } from '../src/offline-route';
import { deleteZone, listZones, saveZone, type OsmWay, type ZoneData } from '../src/store';

const way = (id: number, highway: string, coords: [number, number][], extra: Record<string, string> = {}): OsmWay => ({
  id, tags: { highway, ...extra }, geometry: coords.map(([lon, lat]) => ({ lon, lat })),
});
// Deux rues qui se croisent au nœud partagé (0.005, 0).
const CROSSROADS: OsmWay[] = [
  way(1, 'residential', [[0, 0], [0.005, 0], [0.01, 0]]),
  way(2, 'residential', [[0.005, -0.005], [0.005, 0], [0.005, 0.005]]),
];

beforeEach(async () => {
  for (const z of await listZones()) await deleteZone(z.id);
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('graphe et plus court chemin', () => {
  it('traverse une intersection en suivant les rues', () => {
    const path = findPath(buildGraph(CROSSROADS, 'auto'), [0, 0], [0.005, 0.005])!;
    expect(path.coords).toEqual([[0, 0], [0.005, 0], [0.005, 0.005]]);
    expect(path.meters).toBeGreaterThan(1000);
    expect(path.seconds).toBeGreaterThan(0);
  });
  it('retourne null hors de portée ou sans chemin', () => {
    const graph = buildGraph(CROSSROADS, 'auto');
    expect(findPath(graph, [0, 0], [3, 3])).toBeNull();
    const disconnected = buildGraph([way(3, 'residential', [[5, 5], [5.01, 5]])], 'auto');
    expect(findPath(disconnected, [5, 5], [5.01, 5.01])).toBeNull();
  });
  it('respecte le sens unique', () => {
    const graph = buildGraph([way(1, 'residential', [[0, 0], [0.01, 0]], { oneway: 'yes' })], 'auto');
    expect(findPath(graph, [0, 0], [0.01, 0])).not.toBeNull();
    expect(findPath(graph, [0.01, 0], [0, 0])).toBeNull();
  });
  it('exclut les routes interdites au mode choisi', () => {
    const graph = buildGraph([way(1, 'motorway', [[0, 0], [0.01, 0]])], 'pedestrian');
    expect(graph.nodes).toHaveLength(0);
    expect(findPath(graph, [0, 0], [0.01, 0])).toBeNull();
  });
});

describe('buildManeuvers', () => {
  it('génère des consignes en français et l’arrivée', () => {
    const ms = buildManeuvers([[0, 0], [0.005, 0], [0.005, 0.005]], 120); // est puis nord : virage à gauche
    expect(ms[0]!.instruction).toBe('Départ');
    expect(ms.some((m) => m.instruction === 'Tournez à gauche')).toBe(true);
    expect(ms[ms.length - 1]!.instruction).toContain('arrivé');
    // Comme le serveur : chaque consigne porte la durée du tronçon qui la suit.
    expect(ms.reduce((s, m) => s + m.time, 0)).toBeCloseTo(120);
  });
  it('ignore les lignes droites', () => {
    const ms = buildManeuvers([[0, 0], [0.005, 0], [0.01, 0]], 60);
    expect(ms).toHaveLength(2);
  });
});

describe('zones hors connexion', () => {
  it('télécharge et enregistre une zone via Overpass', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ elements: [CROSSROADS[0]] }) });
    vi.stubGlobal('fetch', fetchMock);
    const zone = await downloadZone([0, 0, 0.01, 0.01], 'Ma zone');
    expect(zone.ways).toHaveLength(1);
    expect(await listZones()).toHaveLength(1);
    const body = fetchMock.mock.calls[0]![1].body as URLSearchParams;
    expect(body.get('data')).toContain('way["highway"](0,0,0.01,0.01)');
  });
  it('signale une zone vide ou Overpass injoignable', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ elements: [] }) }));
    await expect(downloadZone([0, 0, 0.01, 0.01], 'Vide')).rejects.toThrow(/Aucune route/);
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    await expect(downloadZone([0, 0, 0.01, 0.01], 'X')).rejects.toThrow(/Overpass injoignable/);
  });
});

describe('computeOfflineRoute', () => {
  it('calcule un itinéraire depuis une zone enregistrée', async () => {
    const zone: ZoneData = { id: 'zone-test', name: 'Test', bbox: [-0.01, -0.01, 0.02, 0.02], ways: CROSSROADS, createdAt: 1 };
    await saveZone(zone);
    const route = await computeOfflineRoute({ lon: 0, lat: 0 }, { lon: 0.005, lat: 0.005 }, 'auto');
    expect(route.coords.length).toBeGreaterThanOrEqual(3);
    expect(route.maneuvers.length).toBeGreaterThanOrEqual(2);
    expect(route.mode).toBe('auto');
  });
  it('exige une zone couvrant les deux points', async () => {
    await expect(computeOfflineRoute({ lon: 10, lat: 10 }, { lon: 10.01, lat: 10.01 }, 'auto'))
      .rejects.toThrow(/Zone hors connexion/);
  });
});
