import type { Folder, ZoneData } from './store';
import { saveFile } from './exporters';

export interface FolderBackup {
  version: string;
  exportedAt: string;
  app: string;
  folders: Folder[];
  zones: ZoneData[];
}

const BACKUP_VERSION = '1.0';
const APP_ID = 'plans-libre';

/**
 * Exporte tous les dossiers et zones dans un fichier JSON de sauvegarde.
 */
export async function exportBackup(folders: Folder[], zones: ZoneData[]): Promise<void> {
  const backup: FolderBackup = {
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    app: APP_ID,
    folders,
    zones,
  };
  const content = JSON.stringify(backup, null, 2);
  const date = new Date().toISOString().slice(0, 10);
  await saveFile(`plans-libre-backup-${date}.json`, content, 'application/json');
}

/**
 * Parse et valide un fichier de sauvegarde.
 */
export function parseBackup(content: string): { folders: Folder[]; zones: ZoneData[] } {
  let data: unknown;
  try {
    data = JSON.parse(content);
  } catch {
    throw new Error('Fichier JSON invalide.');
  }

  const backup = data as Partial<FolderBackup>;
  if (backup.app !== APP_ID) {
    throw new Error('Ce fichier n\'est pas une sauvegarde Plans libre.');
  }
  if (backup.version !== BACKUP_VERSION) {
    throw new Error(`Version de sauvegarde non supportée : ${backup.version}`);
  }
  if (!Array.isArray(backup.folders) || !Array.isArray(backup.zones)) {
    throw new Error('Structure de sauvegarde invalide.');
  }

  return { folders: backup.folders, zones: backup.zones };
}

/**
 * Génère un lien de partage avec les coordonnées (geo: URI).
 */
export function generateGeoUri(lat: number, lon: number, label?: string): string {
  const params = new URLSearchParams();
  if (label) params.set('q', `${lat},${lon} (${label})`);
  else params.set('q', `${lat},${lon}`);
  params.set('z', '16');
  return `geo:${lat},${lon}?${params.toString()}`;
}

/**
 * Génère un lien web (Google Maps, OpenStreetMap) pour partager une position.
 */
export function generateShareUrl(lat: number, lon: number, label?: string): string {
  const encodedLabel = label ? encodeURIComponent(label) : '';
  const query = label ? `?q=${lat},${lon}(${encodedLabel})` : `?mlat=${lat}&mlon=${lon}`;
  return `https://www.openstreetmap.org/${query}#map=16/${lat}/${lon}`;
}

/**
 * Copie un texte dans le presse-papiers avec fallback.
 */
export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Fallback pour les navigateurs plus anciens
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const success = document.execCommand('copy');
    textarea.remove();
    return success;
  }
}
