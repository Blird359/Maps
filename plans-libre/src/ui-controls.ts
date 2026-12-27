import { $ } from './dom';
import { ICONS } from './icons';
import { state } from './map';

export function sync3dButton() {
  const button = $('btn-3d');
  button.setAttribute('aria-pressed', String(state.is3d));
  const label = button.querySelector('.button-label');
  if (label) label.textContent = state.is3d ? '2D' : '3D';
  const icon = button.querySelector<HTMLElement>('[data-icon]');
  if (icon) {
    icon.innerHTML = state.is3d ? ICONS.flat : ICONS.cube;
    icon.dataset.icon = state.is3d ? 'flat' : 'cube';
  }
  button.setAttribute('aria-label', state.is3d ? 'Passer en vue 2D' : 'Passer en vue 3D');
}
