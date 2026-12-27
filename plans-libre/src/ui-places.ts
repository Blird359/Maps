import { h, toast } from './dom';
import { closePanel, openPanel } from './panel';
import { deleteFolder, newFolder, saveFolder, type Folder } from './store';
import { MAX_BYTES, parseFile, type PlaceFeature } from './importers';
import { FORMATS, saveFile } from './exporters';
import { fit, folders, refreshPlaces } from './places';
import { showPlace } from './ui-place';

async function importFiles(files: File[]) {
  for (const file of files) {
    try {
      if (file.size > MAX_BYTES) throw new Error('Fichier trop volumineux (10 Mo maximum).');
      const { features, skipped } = parseFile(file.name, await file.text());
      await saveFolder(newFolder(file.name.replace(/\.[^.]+$/, ''), features));
      await refreshPlaces();
      fit(features);
      toast(`${features.length} élément(s) importé(s)${skipped ? `, ${skipped} ignoré(s)` : ''}.`);
      // Demande au navigateur de ne pas purger ces données.
      void navigator.storage?.persist?.();
    } catch (e) {
      toast(`${file.name} : ${(e as Error).message}`, 6000);
    }
  }
  showFolders();
}

export function showFolders() {
  const input = h('input', { type: 'file', multiple: true });
  // Pas d'attribut accept : iOS grise souvent les .gpx et .kml sinon.
  input.onchange = () => void importFiles([...(input.files ?? [])]);
  const list = folders.map((folder) => {
    const check = h('input', { type: 'checkbox', checked: folder.visible, 'aria-label': `Afficher ${folder.name}` });
    check.onchange = async () => { await saveFolder({ ...folder, visible: check.checked }); await refreshPlaces(); };
    const open = h('button', { className: 'item', onclick: () => showFolder(folder.id) },
      h('div', { textContent: folder.name }), h('div', { className: 'muted', textContent: `${folder.features.length} élément(s)` }));
    return h('li', {}, h('div', { className: 'option' }, check, open));
  });
  openPanel('Mes points', [
    h('div', { className: 'row' },
      h('label', { className: 'file' }, 'Importer GPX, KML, CSV', input),
      h('button', { textContent: 'Nouveau dossier', onclick: async () => {
        const name = prompt('Nom du dossier')?.trim();
        if (name) { await saveFolder(newFolder(name)); await refreshPlaces(); showFolders(); }
      } })),
    folders.length ? h('ul', { className: 'list' }, ...list)
      : h('p', { className: 'muted', textContent: 'Aucun dossier. Vos points restent uniquement sur cet appareil.' }),
  ]);
}

function showFolder(id: string) {
  const folder = folders.find((f) => f.id === id);
  if (!folder) return showFolders();
  const exports = (Object.keys(FORMATS) as (keyof typeof FORMATS)[]).map((ext) => h('button', {
    textContent: ext === 'geojson' ? 'GeoJSON' : ext.toUpperCase(),
    onclick: () => saveFile(`${folder.name.replace(/[^\p{L}\p{N} ._-]+/gu, '_')}.${ext}`, FORMATS[ext].build(folder.features), FORMATS[ext].mime),
  }));
  const items = folder.features.slice(0, 500).map((f, i) =>
    h('li', {}, h('button', { className: 'item', textContent: f.properties.name, onclick: () => openFeature(folder, i) })));
  openPanel(folder.name, [
    h('div', { className: 'row' },
      h('button', { textContent: '‹ Dossiers', onclick: showFolders }),
      h('button', { textContent: 'Voir sur la carte', onclick: () => { fit(folder.features); closePanel(); } }),
      h('button', { textContent: 'Renommer', onclick: async () => {
        const name = prompt('Nouveau nom', folder.name)?.trim();
        if (name) { await saveFolder({ ...folder, name }); await refreshPlaces(); showFolder(id); }
      } }),
      h('button', { className: 'danger', textContent: 'Supprimer', onclick: async () => {
        if (!confirm(`Supprimer « ${folder.name} » et ses ${folder.features.length} élément(s) ?`)) return;
        await deleteFolder(id); await refreshPlaces(); showFolders();
      } })),
    h('h3', { textContent: 'Exporter' }), h('div', { className: 'row' }, ...exports),
    h('ul', { className: 'list' }, ...items),
    folder.features.length > 500 && h('p', { className: 'muted', textContent: 'Liste limitée aux 500 premiers ; tous sont sur la carte.' }),
  ]);
}

/** recenter = false pour un toucher directement sur la carte : la vue ne bouge pas. */
export function openFeature(folder: Folder, index: number, recenter = true) {
  const feature = folder.features[index] as PlaceFeature | undefined;
  if (!feature) return;
  if (recenter) fit([feature]);
  const remove = async () => {
    await saveFolder({ ...folder, features: folder.features.filter((_, i) => i !== index) });
    await refreshPlaces();
    if (recenter) showFolder(folder.id); else closePanel();
  };
  if (feature.geometry.type === 'Point') {
    const [lon, lat] = feature.geometry.coordinates as [number, number];
    showPlace({ lon, lat, name: feature.properties.name, detail: feature.properties.description ?? folder.name }, remove);
  } else {
    openPanel(feature.properties.name, [
      h('p', { className: 'muted', textContent: feature.properties.description ?? folder.name }),
      h('div', { className: 'row' }, h('button', { className: 'danger', textContent: 'Retirer du dossier', onclick: remove })),
    ]);
  }
}
