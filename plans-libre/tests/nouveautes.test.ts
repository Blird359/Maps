import { describe, expect, it, beforeEach } from 'vitest';
import { calibrate, createPaceMeter, cumulativeTimes, distances, forgetPace, paceFactor, timeAt } from '../src/eta';
import { createTracker } from '../src/guidance';
import { buildGraph, computeOfflineRoute, findPath, joinPaths, selectZones, wayRules, buildManeuvers } from '../src/offline-route';
import type { Route } from '../src/routing';
import type { OsmWay, ZoneData } from '../src/store';
import { linesQuery, lineColor, textOn, toNetwork } from '../src/transit/lines';
import { groupDepartures, toDepartures, toStops, waitLabel } from '../src/transit/times';
import { chrono, createSession, paceLabel } from '../src/hike/session';
import { repeatedShare, sameLoop } from '../src/daily/loop';
import { etaMessage } from '../src/ui/guide-menu';
import type { LngLat } from '../src/geo';

const way = (id: number, highway: string, coords: LngLat[], extra: Record<string, string> = {}): OsmWay =>
  ({ id, tags: { highway, ...extra }, geometry: coords.map(([lon, lat]) => ({ lon, lat })) });

// 1 km de rue lente (9 min) puis 1 km de voie rapide (1 min).
const route: Route = { mode: 'auto', coords: [[0, 0], [0.009, 0], [0.018, 0]], meters: 2000, seconds: 600,
  maneuvers: [{ instruction: 'a', type: 1, index: 0, time: 540 }, { instruction: 'b', type: 10, index: 1, time: 60 }, { instruction: 'fin', type: 4, index: 2, time: 0 }] };

describe('estimation du temps', () => {
  beforeEach(() => forgetPace());
  it('compte le temps restant tronçon par tronçon, pas au prorata des mètres', () => {
    expect(cumulativeTimes(route)).toEqual([0, 540, 600]);
    expect(createTracker(route)([0.009, 0]).seconds).toBeCloseTo(60, 0);
    expect(timeAt(distances(route.coords), [0, 540, 600], distances(route.coords)[1]! / 2)).toBeCloseTo(270, 0);
  });
  it('ajoute une marge en voiture tant qu’aucun trajet n’a été observé', () => {
    expect(calibrate(route).seconds).toBeCloseTo(660);
    expect(calibrate({ ...route, mode: 'pedestrian' }).seconds).toBe(600);
  });
  it('apprend le rythme, sans compter les longues pauses', () => {
    const meter = createPaceMeter();
    let t = 0;
    for (let raw = 0; raw <= 300; raw += 10) meter.sample((t += 15) * 1000, raw, 5); // 1,5 fois plus lent
    for (let i = 0; i < 20; i++) meter.sample((t += 15) * 1000, 300, 0); // pause de 5 minutes
    for (let raw = 310; raw <= 400; raw += 10) meter.sample((t += 15) * 1000, raw, 5);
    meter.save('auto');
    expect(paceFactor('auto')).toBeCloseTo((1.1 + 1.5) / 2, 1);
  });
});

describe('hors connexion', () => {
  it('applique les sens uniques et les accès selon le mode', () => {
    expect(wayRules({ highway: 'residential', oneway: 'yes' }, 'pedestrian')).toEqual({ forward: 4.8, backward: 4.8 });
    expect(wayRules({ highway: 'residential', oneway: '-1' }, 'auto').forward).toBe(0);
    expect(wayRules({ highway: 'residential', oneway: 'yes', 'oneway:bicycle': 'no' }, 'bicycle').backward).toBeGreaterThan(0);
    expect(wayRules({ highway: 'service', access: 'private' }, 'auto').forward).toBe(0);
    expect(wayRules({ highway: 'motorway' }, 'auto', { avoidHighways: true }).forward).toBe(0);
    expect(wayRules({ highway: 'primary', maxspeed: '50' }, 'auto').forward).toBeCloseTo(37.5);
  });
  it('part du milieu d’une rue et ignore un îlot isolé plus proche', () => {
    const graph = buildGraph([way(1, 'residential', [[0, 0], [0.01, 0]]), way(2, 'service', [[0.002, 0.0002], [0.003, 0.0002]])], 'auto');
    const path = findPath(graph, [0.0025, 0.00015], [0.008, 0])!;
    expect(path.coords[0]![1]).toBe(0);
    expect(path.meters).toBeCloseTo(612, -1);
    expect(path.times[path.times.length - 1]).toBeCloseTo(path.seconds);
  });
  it('nomme les rues et les sorties de rond-point', () => {
    const graph = buildGraph([way(1, 'residential', [[0, 0], [0.005, 0]], { name: 'Rue A' }),
      way(2, 'residential', [[0.005, 0], [0.005, 0.005]], { name: 'Rue B' }), way(3, 'residential', [[0.005, 0], [0.01, 0]])], 'auto');
    const path = findPath(graph, [0, 0], [0.005, 0.005])!;
    const text = buildManeuvers(path.coords, path.seconds, path).map((m) => m.instruction);
    expect(text).toContain('Partez sur Rue A');
    expect(text).toContain('Tournez à gauche sur Rue B');
  });
  it('assemble les étapes et les zones voisines', () => {
    const graph = buildGraph([way(1, 'residential', [[0, 0], [0.01, 0]])], 'auto');
    const whole = joinPaths([findPath(graph, [0, 0], [0.005, 0])!, findPath(graph, [0.005, 0], [0.01, 0])!]);
    expect(whole.times).toHaveLength(whole.coords.length);
    const zone = (id: string, west: number, east: number): ZoneData => ({ id, name: id, bbox: [west, -1, east, 1], ways: [], createdAt: 0 });
    const points = [{ lon: 0.5, lat: 0 }, { lon: 2.5, lat: 0 }];
    expect(selectZones([zone('a', 0, 1.6), zone('b', 1.5, 3)], points)).toHaveLength(2);
    expect(selectZones([zone('a', 0, 1), zone('b', 2, 3)], points)).toHaveLength(0);
    expect(computeOfflineRoute).toBeTypeOf('function');
  });
});

describe('transports', () => {
  it('garde les couleurs officielles et range les lignes côte à côte', () => {
    const member = { type: 'way', ref: 1, geometry: [{ lat: 0, lon: 0 }, { lat: 0, lon: 1 }] };
    const rel = (id: number, ref: string, colour: string) => ({ type: 'relation', id, tags: { route: 'tram', ref, colour }, members: [member] });
    const network = toNetwork([rel(1, 'B', '#0072bc'), rel(2, 'A', 'red'), rel(3, 'A', 'red')]);
    expect(network.lines.map((l) => [l.ref, l.color])).toEqual([['A', '#d32f2f'], ['B', '#0072bc']]);
    expect(network.segments.map((s) => s.offset).sort()).toEqual([-0.5, 0.5]);
    expect(lineColor('javascript:x', 'tram:1')).toMatch(/^#[0-9a-f]{6}$/);
    expect(textOn('#ffffff')).toBe('#000000');
    expect(linesQuery([0, 0, 1, 1], false)).not.toContain('bus');
  });
  it('lit les passages, en direct ou théoriques', () => {
    const now = Date.now();
    const at = (min: number) => new Date(now + min * 60_000).toISOString();
    const list = toDepartures([9, 3].map((min) => ({ mode: 'TRAM', realTime: true, headsign: 'Centre', routeShortName: '1', routeColor: 'e30613',
      place: { name: 'x', lat: 0, lon: 0, departure: at(min), scheduledDeparture: at(min - 1) } })));
    expect(list.map((d) => waitLabel(d, now))).toEqual(['3 min', '9 min']);
    expect(list[0]!.color).toBe('#e30613');
    expect(groupDepartures(list)).toHaveLength(1);
    expect(toStops([{ name: 'a', stopId: '1', parentId: 'p', lat: 0, lon: 0 }, { name: 'a', stopId: '2', parentId: 'p', lat: 0, lon: 0 }])).toHaveLength(1);
  });
});

describe('sortie sportive', () => {
  it('mesure distance, temps en mouvement, kilomètres, sans les pauses', () => {
    const s = createSession();
    let split = null;
    for (let i = 0; i <= 110; i++) split = s.add({ lon: i * 0.0001, lat: 0, accuracy: 5, time: i * 4000 }, 100 + i) ?? split;
    expect(s.meters).toBeCloseTo(1224, -1);
    expect(s.moving).toBeCloseTo(440, 0);
    expect(split).toMatchObject({ km: 1 });
    expect(s.up).toBeGreaterThan(90);
    s.pause(true);
    expect(s.add({ lon: 1, lat: 0, accuracy: 5, time: 1e9 }, null)).toBeNull();
    s.pause(false);
    s.add({ lon: 1, lat: 0, accuracy: 5, time: 1e9 }, null);
    expect(s.meters).toBeCloseTo(1224, -1);
    expect(chrono(3725)).toBe('1:02:05');
    expect(paceLabel(330)).toBe('5:30');
    expect(paceLabel(null)).toBe('–');
  });
});

describe('boucles et partage', () => {
  it('repère les allers-retours et les boucles en double', () => {
    const square: LngLat[] = [[0, 0], [0.01, 0], [0.01, 0.01], [0, 0.01], [0, 0]];
    expect(repeatedShare(square)).toBe(0);
    expect(repeatedShare([[0, 0], [0.01, 0], [0, 0]])).toBeCloseTo(0.5);
    expect(sameLoop(square, [...square].reverse())).toBe(true);
  });
  it('rédige l’heure d’arrivée', () => {
    expect(etaMessage('la gare', 600, 2000, new Date(2026, 11, 29, 18, 0))).toBe('J’arrive à la gare vers 18:10 (encore 10 min, 2 km).');
  });
});
