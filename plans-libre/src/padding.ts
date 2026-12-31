/** Place prise par l'interface autour de la carte : chaque interface déclare la sienne. */
export interface Padding { top: number; bottom: number; left: number; right: number }
let source: () => Padding = () => ({ top: 40, bottom: 40, left: 40, right: 40 });
export const setPaddingSource = (fn: () => Padding) => void (source = fn);
export const mapPadding = () => source();
