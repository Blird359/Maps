/** Ce que les écrans reçoivent : le routeur et la façon d'ouvrir les autres écrans. */
import type { Router } from '../fw/router';
import type { Snap } from '../fw/sheet';
import type { Category } from '../categories';
import type { Place } from '../place';

export type View =
  | { kind: 'sheet'; header: Node; body: Node; top?: Node; snap?: Snap; peek?: number }
  | { kind: 'page'; body: Node; focus?: HTMLElement }
  | { kind: 'hud'; top?: Node; bottom?: Node; overlay?: Node };

export interface App {
  router: Router<View>;
  openSearch(options?: { title?: string; pick?: (p: Place | 'me') => void }): void;
  openPlace(place: Place): void;
  openCategory(category: Category): void;
  /** Masque ou rend les boutons autour de la carte. */
  toggleImmersive(): void;
}
