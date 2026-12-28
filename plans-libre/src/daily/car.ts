/** Place de la voiture : gardée uniquement sur cet appareil. */
import { settings } from '../dom';

export interface Car { lon: number; lat: number; time: number; accuracy?: number; note?: string; photo?: string }
export const car = () => settings.get<Car | null>('car', null);

/** false si le stockage est plein (photo trop lourde). */
export function saveCar(value: Car | null) {
  try {
    localStorage.setItem('plans.car', JSON.stringify(value));
    return true;
  } catch { return false; }
}

export function elapsed(since: number, now = Date.now()) {
  const min = Math.max(0, Math.floor((now - since) / 60_000));
  if (min < 60) return `${min} min`;
  const hours = Math.floor(min / 60);
  return hours < 24 ? `${hours} h ${String(min % 60).padStart(2, '0')}` : `${Math.floor(hours / 24)} j ${hours % 24} h`;
}

/** Réduit la photo pour qu'elle tienne dans le stockage local. */
export async function shrink(file: File, side = 1000): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.72);
}
