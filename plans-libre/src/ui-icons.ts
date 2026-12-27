import { h } from './dom';
import { ICONS, type IconName } from './icons';

export const icon = (name: IconName, className = 'button-icon') =>
  h('span', { className, innerHTML: ICONS[name] });
