/** Ce que les écrans reçoivent : le routeur et la façon d'ouvrir les autres écrans. */
import type { Router } from '../fw/router';
import type { Snap } from '../fw/sheet';
import type { Category } from '../categories';
import type { Place } from '../place';

export type View =
  | { kind: 'sheet'; header: Node; body: Node; snap?: Snap; peek?: number }
  | { kind: 'page'; body: Node; focus?: HTMLElement };

export interface App {
  router: Router<View>;
  openSearch(): void;
  openPlace(place: Place): void;
  openCategory(category: Category): void;
}
