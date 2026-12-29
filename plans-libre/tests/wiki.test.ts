import { describe, expect, it, vi } from 'vitest';
import { adminLevel, adminSubject, toAreas } from '../src/admin';
import { monumentQuery, spread, toMonuments } from '../src/monuments';
import { frenchTitle, isPhoto } from '../src/wiki';

describe('régions, départements et monuments', () => {
  it('pays seuls de loin, puis régions, puis départements', () => {
    expect([adminLevel(2), adminLevel(5), adminLevel(8), adminLevel(12)]).toEqual([null, 4, 6, null]);
  });
  it('numéro et habitants, ou « inconnu »', () => {
    const [isere] = toAreas([{ center: { lat: 45, lon: 5.5 }, tags: { name: 'Isère', 'ref:INSEE': '38', population: '1280000' } }, { tags: { name: 'sans position' } }], 6);
    expect(adminSubject(isere!).facts![0]).toEqual(['Numéro', '38']);
    expect(adminSubject({ ...isere!, tags: {} }).facts!.map((f) => f[1])).toEqual(['inconnu', 'inconnu', 'inconnu']);
  });
  it('trouve l’article français sans appel quand OpenStreetMap le donne', async () => {
    const spy = vi.spyOn(globalThis, 'fetch');
    expect(await frenchTitle({ wikipedia: 'fr:Isère (département)' })).toBe('Isère (département)');
    expect(await frenchTitle({ wikipedia: 'de:Bayern' })).toBeNull();
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });
  it('écarte blasons et cartes', () => {
    expect(isPhoto('https://x/Grenoble.jpg')).toBe(true);
    expect(isPhoto('https://x/Blason_Is%C3%A8re.jpg')).toBe(false);
    expect(isPhoto('https://x/vue.svg.png')).toBe(false);
  });
  it('lit Wikidata et évite les pastilles superposées', () => {
    const b = { item: { value: 'http://www.wikidata.org/entity/Q243' }, itemLabel: { value: 'tour Eiffel' },
      at: { value: 'Point(2.2945 48.8584)' }, image: { value: 'http://commons.wikimedia.org/wiki/Special:FilePath/T.jpg' }, links: { value: '200' } };
    expect(toMonuments([b, b])).toEqual([{ id: 'Q243', name: 'tour Eiffel', lon: 2.2945, lat: 48.8584, fame: 200,
      image: 'https://commons.wikimedia.org/wiki/Special:FilePath/T.jpg?width=120' }]);
    expect(spread([0, 20, 100], (x) => ({ x, y: 0 }))).toEqual([0, 100]);
    expect(monumentQuery([2, 48, 3, 49])).toContain('Point(2 48)');
  });
});
