/** Lieux enregistrés : listes, import et export GPX / KML / CSV. */
import { el } from '../fw/dom';
import { signal } from '../fw/signal';
import { deleteFolder, newFolder, saveFolder, type Folder } from '../store';
import { MAX_BYTES, parseFile, type PlaceFeature } from '../importers';
import { FORMATS, saveFile } from '../exporters';
import { fit, folders, refreshPlaces } from '../places';
import type { LngLat } from '../geo';
import { actions, button, fileButton, heading, note, row } from './ui';
import { getApp, go, router, savedVersion } from './nav';
import { toast, errorText } from '../dom';
import { showTrail } from './hike';
import { showCar } from './car';
import { showOffline } from './offline';
import { car, elapsed } from '../daily/car';

export const lines = (features: PlaceFeature[]) => features.flatMap((x) => x.geometry.type === 'LineString' ? [x.geometry.coordinates as LngLat[]]
  : x.geometry.type === 'MultiLineString' ? x.geometry.coordinates as LngLat[][] : []);

const changed = async () => { await refreshPlaces(); savedVersion.update((v) => v + 1); };
const count = (n: number) => `${n} élément${n > 1 ? 's' : ''}`;

async function importFiles(files: File[]) {
  for (const file of files) {
    try {
      if (file.size > MAX_BYTES) throw new Error('Fichier trop volumineux (10 Mo maximum).');
      const { features, skipped } = parseFile(file.name, await file.text());
      await saveFolder(newFolder(file.name.replace(/\.[^.]+$/, ''), features));
      await changed();
      fit(features);
      toast(`${count(features.length)} importé${features.length > 1 ? 's' : ''}${skipped ? `, ${skipped} ignoré(s)` : ''}.`);
      void navigator.storage?.persist?.();
    } catch (e) { toast(`${file.name} : ${errorText(e)}`, 6000); }
  }
}

export function openFeature(folderId: string, index: number) {
  const folder = folders.find((f) => f.id === folderId);
  const feature = folder?.features[index] as PlaceFeature | undefined;
  if (!folder || !feature) return;
  if (feature.geometry.type !== 'Point') return fit([feature]);
  const [lon, lat] = feature.geometry.coordinates as [number, number];
  getApp().openPlace({ lon, lat, name: feature.properties.name, detail: feature.properties.description ?? folder.name, spot: 'saved',
    remove: () => void saveFolder({ ...folder, features: folder.features.filter((_, i) => i !== index) }).then(changed).then(() => router.back()) });
}

export function showSaved() {
  const open = signal<string | null>(null);
  const icon = (name: string) => (name === 'Domicile' ? 'home' : name === 'Travail' ? 'work' : 'bookmark');

  const all = () => [
    row('car', 'Ma voiture', car() ? `Garée depuis ${elapsed(car()!.time)}` : 'Aucune place enregistrée', showCar),
    row('offline', 'Cartes hors ligne', 'Consulter la carte sans connexion', showOffline),
    heading('Mes listes'),
    actions(
      // Pas de filtre `accept` : iOS grise souvent les .gpx et .kml sinon.
      fileButton('Importer GPX, KML, CSV', (files) => void importFiles(files), { multiple: true }),
      button('Nouvelle liste', () => {
        const name = prompt('Nom de la liste')?.trim();
        if (name) void saveFolder(newFolder(name)).then(changed);
      }, { icon: 'plus' })),
    folders.length ? folders.map((f) => {
      const show = el('input', { type: 'checkbox', role: 'switch', checked: f.visible, 'aria-label': `Afficher ${f.name} sur la carte` });
      show.onchange = () => void saveFolder({ ...f, visible: show.checked }).then(changed);
      return row(icon(f.name), f.name, count(f.features.length), () => open.set(f.id), show);
    }) : note('Aucun lieu enregistré. Touchez un lieu puis « Enregistrer ». Tout reste sur cet appareil.'),
  ];

  const detail = (folder: Folder) => [
    actions(
      button('Toutes les listes', () => open.set(null), { icon: 'back' }),
      button('Voir sur la carte', () => fit(folder.features), { icon: 'map' }),
      lines(folder.features).length ? button('Profil et suivi', () => showTrail(folder.name, lines(folder.features)), { icon: 'walk' }) : null,
      button('Renommer', () => {
        const name = prompt('Nouveau nom', folder.name)?.trim();
        if (name) void saveFolder({ ...folder, name }).then(changed);
      }, { icon: 'edit' }),
      button('Supprimer', () => {
        if (confirm(`Supprimer « ${folder.name} » et son contenu (${count(folder.features.length)}) ?`))
          void deleteFolder(folder.id).then(changed).then(() => open.set(null));
      }, { icon: 'trash', kind: 'danger' })),
    heading(folder.name),
    folder.features.slice(0, 500).map((f, i) => row('pin', f.properties.name, f.properties.description ?? null, () => openFeature(folder.id, i))),
    heading('Exporter'),
    actions((Object.keys(FORMATS) as (keyof typeof FORMATS)[]).map((ext) => button(ext === 'geojson' ? 'GeoJSON' : ext.toUpperCase(),
      () => void saveFile(`${folder.name.replace(/[^\p{L}\p{N} ._-]+/gu, '_')}.${ext}`, FORMATS[ext].build(folder.features), FORMATS[ext].mime), { icon: 'download' }))),
  ];

  go({ name: 'saved', view: () => ({
    title: 'Enregistrés', snap: 'half',
    body: () => {
      savedVersion();
      const folder = folders.find((f) => f.id === open());
      return folder ? detail(folder) : all();
    },
  }) });
}
