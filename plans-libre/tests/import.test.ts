import { describe, expect, it } from 'vitest';
import { parseCsv, parseFile } from '../src/importers';
import { toCsv, toGpx, toKml } from '../src/exporters';

const GPX = `<?xml version="1.0"?><gpx version="1.1" creator="t" xmlns="http://www.topografix.com/GPX/1/1">
<wpt lat="28.27" lon="-16.64"><name>Teide &amp; co</name></wpt>
<trk><name>Balade</name><trkseg><trkpt lat="28.1" lon="-16.1"/><trkpt lat="28.2" lon="-16.2"/></trkseg></trk></gpx>`;

describe('import', () => {
  it('lit les points et tracés GPX', () => {
    const { features } = parseFile('a.gpx', GPX);
    expect(features.map((f) => `${f.geometry.type}:${f.properties.name}`).sort()).toEqual(['LineString:Balade', 'Point:Teide & co']);
  });
  it('lit un CSV français (point-virgule, virgule décimale) et ignore les lignes invalides', () => {
    const r = parseCsv('\uFEFFNom;Latitude;Longitude\nA;28,46;-16,25\nB;;\nC;999;0');
    expect(r.features).toHaveLength(1);
    expect(r.skipped).toBe(2);
    expect(r.features[0]!.geometry).toEqual({ type: 'Point', coordinates: [-16.25, 28.46] });
  });
  it('refuse un CSV sans coordonnées, un XML cassé et un format inconnu', () => {
    expect(() => parseCsv('a,b\n1,2')).toThrow(/latitude/);
    expect(() => parseFile('a.gpx', '<gpx')).toThrow();
    expect(() => parseFile('a.pdf', 'x')).toThrow(/Format/);
  });
  it('fait un aller-retour GPX, KML et CSV', () => {
    const { features } = parseFile('a.gpx', GPX);
    for (const [ext, out] of [['gpx', toGpx(features)], ['kml', toKml(features)]] as const) {
      const back = parseFile(`x.${ext}`, out).features;
      expect(back.map((f) => f.properties.name).sort()).toEqual(['Balade', 'Teide & co']);
    }
    expect(parseCsv(toCsv(features)).features[0]!.geometry).toEqual({ type: 'Point', coordinates: [-16.64, 28.27] });
  });
  it('neutralise les formules dans le CSV', () => {
    const csv = toCsv([{ type: 'Feature', geometry: { type: 'Point', coordinates: [-1, 2] }, properties: { name: '=SOMME(A1)' } }]);
    expect(csv).toContain("'=SOMME");
    expect(csv).toContain(',-1,');
  });
});
