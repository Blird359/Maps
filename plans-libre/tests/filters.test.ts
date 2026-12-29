import { describe, expect, it } from 'vitest';
import { CRITERIA, evaluate, rank } from '../src/filters/criteria';

const [wheelchair, dogs] = CRITERIA as [typeof CRITERIA[number], typeof CRITERIA[number]];

describe('filtres précis', () => {
  it('trois états, rien n’est deviné', () => {
    expect(evaluate({}, wheelchair)).toEqual({ state: 'verifier' });
    expect(evaluate({ tags: { wheelchair: 'limited' } }, wheelchair).state).toBe('verifier');
    expect(evaluate({ tags: { dog: 'leashed' } }, dogs).state).toBe('oui');
  });
  it('les Oui d’abord, les inconnus ensuite, les Non à part', () => {
    expect(rank(['v', 'n', 'o'], (x) => [x === 'o' ? 'oui' : x === 'n' ? 'non' : 'verifier'])).toEqual({ yes: ['o'], unknown: ['v'], no: ['n'] });
  });
});
