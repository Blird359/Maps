import { describe, expect, it } from 'vitest';
import { createCarElement } from '../src/car-marker';

describe('createCarElement', () => {
  it('crée un marqueur voiture avec SVG inline', () => {
    const el = createCarElement();
    expect(el.classList.contains('me')).toBe(true);
    expect(el.classList.contains('car')).toBe(true);
    expect(el.querySelector('svg')).not.toBeNull();
    expect(el.querySelector('svg')!.getAttribute('aria-hidden')).toBe('true');
  });
});
