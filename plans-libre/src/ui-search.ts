import { $, h } from './dom';
import { map } from './map';
import { closePanel, openPanel } from './panel';
import { photon } from './search';
import { showPlace, type Place } from './ui-place';
import { CATEGORIES, searchCategory, type CategoryDefinition } from './categories';
import { icon } from './ui-icons';
import type { IconName } from './icons';
import { motionDuration } from './preferences';

function choose(place: Place) {
  ($('search') as HTMLInputElement).blur();
  map.flyTo({ center: [place.lon, place.lat], zoom: Math.max(map.getZoom(), 15), essential: false, duration: motionDuration(500),
    offset: innerWidth < 760 ? [0, -innerHeight * 0.12] : [190, 0] });
  showPlace(place);
}

function resultList(places: Place[]) {
  return places.length
    ? h('ul', { className: 'list place-results' }, ...places.map((place) => h('li', {},
      h('button', { className: 'item', onclick: () => choose(place) },
        h('span', { className: 'result-icon' }, icon('pin')),
        h('span', { className: 'result-copy' },
          h('span', { className: 'result-name', textContent: place.name }),
          h('span', { className: 'muted', textContent: place.detail ?? '' }))))))
    : h('div', { className: 'empty-state' }, icon('search'), h('p', { textContent: 'Aucun résultat dans cette zone.' }),
      h('p', { className: 'muted', textContent: 'Essayez une autre catégorie ou déplacez la carte.' }));
}

export function initSearch() {
  const input = $<HTMLInputElement>('search');
  const clear = $<HTMLButtonElement>('search-clear');
  const chips = $('category-chips');
  let timer: number | undefined;
  let controller: AbortController | null = null;
  let activeCategory: CategoryDefinition | null = null;

  const chipButtons = CATEGORIES.map((category) => {
    const button = h('button', {
      className: 'category-chip', type: 'button', 'aria-pressed': 'false',
      onclick: () => {
        input.value = '';
        activeCategory = category;
        updateCategoryButtons();
        clear.hidden = false;
        input.placeholder = `Rechercher : ${category.label.toLowerCase()}`;
        void runCategory(category);
      },
    }, icon(category.icon as IconName), h('span', { textContent: category.label }));
    chips.append(button);
    return button;
  });

  function updateCategoryButtons() {
    chipButtons.forEach((button, index) => button.setAttribute('aria-pressed', String(CATEGORIES[index] === activeCategory)));
  }

  const showError = (title: string, error: Error) => openPanel(title, [
    h('p', { textContent: navigator.onLine ? error.message : 'Cette recherche est indisponible hors connexion.' }),
    h('button', { className: 'primary', onclick: () => activeCategory ? void runCategory(activeCategory) : void runText() },
      icon('search'), h('span', { textContent: 'Réessayer' })),
  ]);

  const runCategory = async (category: CategoryDefinition) => {
    controller?.abort();
    controller = new AbortController();
    const current = controller;
    openPanel(category.label, [h('p', { className: 'muted', textContent: 'Recherche dans la zone affichée…' })]);
    try {
      const center = map.getCenter();
      const places = await searchCategory(category, { lng: center.lng, lat: center.lat }, map.getZoom(), current.signal);
      if (current.signal.aborted) return;
      openPanel(category.label, [
        resultList(places),
        h('p', { className: 'muted source-note', textContent: 'OpenStreetMap · position de la carte arrondie pour limiter le partage' }),
      ]);
    } catch (error) {
      if ((error as Error).name === 'AbortError') return;
      showError(category.label, error as Error);
    }
  };

  const runText = async () => {
    const query = input.value.trim();
    controller?.abort();
    if (query.length < 3) {
      closePanel();
      return;
    }
    controller = new AbortController();
    const current = controller;
    openPanel('Recherche', [h('p', { className: 'muted', textContent: 'Recherche en cours…' })]);
    try {
      const places = await photon(query, map.getCenter(), map.getZoom(), current.signal);
      if (current.signal.aborted) return;
      openPanel('Résultats', [
        resultList(places),
        h('p', { className: 'muted source-note', textContent: 'Recherche Photon · données © contributeurs OpenStreetMap' }),
      ]);
    } catch (error) {
      if ((error as Error).name === 'AbortError') return;
      showError('Recherche', error as Error);
    }
  };

  input.oninput = () => {
    clearTimeout(timer);
    if (activeCategory) {
      activeCategory = null;
      updateCategoryButtons();
      input.placeholder = 'Rechercher un lieu ou une adresse';
    }
    clear.hidden = !input.value && !activeCategory;
    if (!input.value.trim()) {
      controller?.abort();
      closePanel();
      return;
    }
    timer = window.setTimeout(() => void runText(), 350);
  };
  $('search-form').onsubmit = (event) => {
    event.preventDefault();
    clearTimeout(timer);
    if (activeCategory) void runCategory(activeCategory);
    else void runText();
  };
  clear.onclick = () => {
    controller?.abort();
    input.value = '';
    activeCategory = null;
    updateCategoryButtons();
    clear.hidden = true;
    input.placeholder = 'Rechercher un lieu ou une adresse';
    closePanel();
    input.focus();
  };
}
