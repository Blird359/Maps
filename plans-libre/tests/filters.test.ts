import { beforeEach, describe, expect, it } from 'vitest';
import { CRITERIA, claimsFor, combine, rank } from '../src/filters/criteria';
import { evaluate, setAnswer } from '../src/filters/answers';
import { elementXml } from '../src/filters/osm-upload';

const [wheelchair, terrace] = CRITERIA as [typeof CRITERIA[number], typeof CRITERIA[number]];
beforeEach(() => localStorage.clear());

describe('filtres précis', () => {
  it('trois états, rien n’est deviné', () => {
    expect(claimsFor(wheelchair, {})).toEqual([]);
    expect(combine(claimsFor(wheelchair, { wheelchair: 'limited' })).state).toBe('verifier');
    expect(combine(claimsFor(terrace, { outdoor_seating: 'sidewalk' })).state).toBe('oui');
  });
  it('signale la contradiction entre sources', () => {
    const place = { lon: 0, lat: 0, name: 'Bar', tags: { wheelchair: 'yes' } };
    setAnswer(place, 'fauteuil', 'non');
    expect(evaluate(place, wheelchair).state).toEqual({ state: 'verifier', conflict: true });
    setAnswer(place, 'fauteuil', null);
    expect(evaluate(place, wheelchair).state).toEqual({ state: 'oui', conflict: false });
  });
  it('les Oui d’abord, les inconnus ensuite, les Non à part', () => {
    expect(rank(['v', 'n', 'o'], (x) => [x === 'o' ? 'oui' : x === 'n' ? 'non' : 'verifier'])).toEqual({ yes: ['o'], unknown: ['v'], no: ['n'] });
  });
  it('conserve les étiquettes existantes et échappe le XML', () => {
    const out = elementXml({ type: 'way', id: 3, version: 2, nodes: [1, 2], tags: { name: 'A & "B"' } }, '7', 'dog', 'yes');
    expect(out).toContain('<nd ref="1"/><nd ref="2"/>');
    expect(out).toContain('v="A &#38; &#34;B&#34;"');
    expect(out).toContain('k="dog" v="yes"');
  });
});
