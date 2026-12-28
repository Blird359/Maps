import { h, toast } from '../dom';
import { deleteFolder, newFolder, saveFolder } from '../store';
import { MAX_BYTES, parseFile, type PlaceFeature } from '../importers';
import { FORMATS, saveFile } from '../exporters';
import { fit, folders, refreshPlaces } from '../places';
import { icon } from './icons';
import { button, iconButton, row } from './kit';
import { openSheet } from './sheet';
import { back, current, push } from './nav-stack';
import { showPlace } from './place';
import { haptic } from './haptics';
import { showTrail } from './hike';
import type { LngLat } from '../geo';

const head = (title: string, onBack?: () => void) => h('div', { className: 'place-head' },
  onBack ? iconButton('back', 'Retour', onBack) : null, h('h2', { textContent: title }), iconButton('close', 'Fermer', back, 'round'));

async function importFiles(files: File[]) {
  for (const file of files) {
    try {
      if (file.size > MAX_BYTES) throw new Error('Fichier trop volumineux (10 Mo maximum).');
      const { features, skipped } = parseFile(file.name, await file.text());
      await saveFolder(newFolder(file.name.replace(/\.[^.]+$/, ''), features));
      await refreshPlaces();
      fit(features);
      toast(`${features.length} élément(s) importé(s)${skipped ? `, ${skipped} ignoré(s)` : ''}.`);
      void navigator.storage?.persist?.();
    } catch (e) {
      toast(`${file.name} : ${(e as Error).message}`, 6000);
    }
  }
  if (current() === 'saved') list();
}

function list() {
  const input = h('input', { type: 'file', multiple: true });
  // Pas d'attribut accept : iOS grise souvent les .gpx et .kml sinon.
  input.onchange = () => void importFiles([...(input.files ?? [])]);
  openSheet([
    h('div', { className: 'chips' },
      h('label', { className: 'btn file' }, icon('upload'), h('span', { textContent: 'Importer GPX, KML, CSV' }), input),
      button('Nouvelle liste', () => void (async () => {
        const name = prompt('Nom de la liste')?.trim();
        if (name) { await saveFolder(newFolder(name)); await refreshPlaces(); list(); }
      })(), { icon: 'plus' })),
    ...(folders.length ? folders.map((folder) => {
      const check = h('input', { type: 'checkbox', className: 'switch', checked: folder.visible, 'aria-label': `Afficher ${folder.name} sur la carte` });
      check.onchange = async () => { haptic(); await saveFolder({ ...folder, visible: check.checked }); await refreshPlaces(); };
      return row(folder.name === 'Domicile' ? 'home' : folder.name === 'Travail' ? 'work' : 'bookmark', folder.name,
        `${folder.features.length} élément(s)`, () => detail(folder.id), check);
    }) : [h('p', { className: 'muted pad', textContent: 'Aucun lieu enregistré. Touchez un lieu puis « Enregistrer ». Tout reste sur cet appareil.' })]),
  ], { snap: 'half', header: head('Enregistrés') });
}

export const lines = (features: PlaceFeature[]) => features.flatMap((x) => x.geometry.type === 'LineString' ? [x.geometry.coordinates as LngLat[]]
  : x.geometry.type === 'MultiLineString' ? x.geometry.coordinates as LngLat[][] : []);

function detail(id: string) {
  const folder = folders.find((f) => f.id === id);
  if (!folder) return list();
  const exports = (Object.keys(FORMATS) as (keyof typeof FORMATS)[]).map((ext) => button(ext === 'geojson' ? 'GeoJSON' : ext.toUpperCase(),
    () => saveFile(`${folder.name.replace(/[^\p{L}\p{N} ._-]+/gu, '_')}.${ext}`, FORMATS[ext].build(folder.features), FORMATS[ext].mime), { icon: 'download' }));
  openSheet([
    h('div', { className: 'chips scroll-x' },
      button('Voir sur la carte', () => fit(folder.features), { icon: 'map' }),
      ...(lines(folder.features).length ? [button('Profil et suivi', () => showTrail(folder.name, lines(folder.features)), { icon: 'walk' })] : []),
      button('Renommer', () => void (async () => {
        const name = prompt('Nouveau nom', folder.name)?.trim();
        if (name) { await saveFolder({ ...folder, name }); await refreshPlaces(); detail(id); }
      })(), { icon: 'edit' }),
      button('Supprimer', () => void (async () => {
        if (!confirm(`Supprimer « ${folder.name} » et ses ${folder.features.length} élément(s) ?`)) return;
        await deleteFolder(id); await refreshPlaces(); list();
      })(), { icon: 'trash', kind: 'danger' })),
    ...folder.features.slice(0, 500).map((f, i) => row('pin', f.properties.name, f.properties.description ?? null, () => openFeature(id, i))),
    h('h3', { textContent: 'Exporter' }), h('div', { className: 'chips' }, ...exports),
  ], { snap: 'half', header: head(folder.name, list) });
}

export function openFeature(folderId: string, index: number) {
  const folder = folders.find((f) => f.id === folderId);
  const feature = folder?.features[index] as PlaceFeature | undefined;
  if (!folder || !feature) return;
  const remove = () => void (async () => {
    await saveFolder({ ...folder, features: folder.features.filter((_, i) => i !== index) });
    await refreshPlaces();
    back();
  })();
  if (feature.geometry.type === 'Point') {
    const [lon, lat] = feature.geometry.coordinates as [number, number];
    showPlace({ lon, lat, name: feature.properties.name, detail: feature.properties.description ?? folder.name, spot: 'saved' }, remove);
  } else fit([feature]);
}

export const showSaved = () => push({ name: 'saved', show: list });
