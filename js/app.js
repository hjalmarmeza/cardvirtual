/* ==========================================================================
   Application Controller — Lacre Studio v3.0 (Luxury Cinema & Stationery)
   ========================================================================== */

import {
  OCCASIONS,
  FORMATS,
  TEMPLATES,
  TEMPLATE_CATEGORIES,
  VIDEO_SCENES,
  INSTRUMENTS,
  FOIL_FINISHES,
  BG_PATTERNS,
  STICKER_CATALOG,
  INSPIRATION_PRESETS,
  FONT_PAIRINGS,
  COLOR_MOODS,
  ENVELOPE_COLORS,
  ENVELOPE_LINERS,
  SEAL_COLORS,
  VIDEO_PACES,
  EMBLEMS,
  PHOTO_FILTERS,
  PHOTO_FRAMES,
  getDefaultState,
  getOccasionById,
  getTemplateById,
  getFormatById,
  getVideoPaceById,
  resolveEnvelopeStyle,
} from './templates.js';
import { renderPostcard, preloadArtwork } from './renderer.js';
import { hitTestSticker } from './stickers.js';
import { musicBox, createAudioContextUnlocked, MELODY_OPTIONS } from './audio.js';
import { SnowOverlay } from './snow.js';
import { listSavedCards, saveCardSnapshot, deleteSavedCard, duplicateSavedCard } from './storage.js';
import {
  buildShareUrl,
  parseShareUrl,
  buildWhatsAppText,
  downloadPostcardPng,
  sharePostcardNativeOrDownload,
} from './share.js';
import { exportEnvelopeVideo, isVideoExportSupported, renderSceneSnapshot } from './videoExporter.js';

const state = getDefaultState('cumpleanos');
let activeView = 'catalog'; // 'catalog' | 'studio'
let catalogOccasionFilter = 'all';
let catalogCategoryFilter = 'all';
let catalogSearchQuery = '';
let selectedTemplateCategory = 'all';
let loadedPhotos = []; // [{ img, dataUrl, name }] (up to 3)
let selectedStickerId = null;
let presetCycleIndex = {};
let renderQueued = false;
let isSharedVisitorMode = false;
let hasCustomText = false;
let videoAbortController = null;
let lastVideoResult = null;

// Voice Note / Custom Audio state
let voiceArrayBuffer = null;
let voiceObjectUrl = null;
let voiceRecorder = null;
let voiceRecordTimer = null;
let voiceSecondsLeft = 0;

// Personal Video-Tarjeta (up to 45 s) & Visual Trimmer state
const MAX_PERSONAL_VIDEO_SEC = 45;
let activeMediaTab = 'photo'; // 'photo' | 'video'
let personalVideoBlob = null;
let personalVideoUrl = null;
let personalVideoDuration = 0;
let personalVideoTrimStart = 0;
let personalVideoTrimDuration = 15;
let personalVideoPreviewTimer = null;
let cameraStream = null;
let cameraRecorder = null;
let cameraRecordInterval = null;
let cameraCountdownTimer = null;

// DOM References
const $ = (id) => document.getElementById(id);

const previewCanvas = $('previewCanvas');
const envelopeCanvas = $('envelopeCanvas');
const stageSnowCanvas = $('stageSnow');
const envelopeSnowCanvas = $('envelopeSnow');

const stageSnow = new SnowOverlay(stageSnowCanvas, 36);
const envelopeSnow = new SnowOverlay(envelopeSnowCanvas, 56);

function getPhotoImages() {
  if (personalVideoBlob) {
    const vid = $('trimPreviewVideo');
    if (vid && vid.readyState >= 2 && vid.videoWidth > 0) {
      return [vid];
    }
  }
  return loadedPhotos.map((p) => p.img).filter(Boolean);
}

function getActiveMelodyId() {
  if (state.melodyId && state.melodyId !== 'auto') return state.melodyId;
  return getOccasionById(state.occasionId).melodyId;
}

function getActiveMelodyLabel() {
  if (state.melodyId && state.melodyId !== 'auto') {
    const found = MELODY_OPTIONS.find((m) => m.id === state.melodyId);
    if (found) return found.label;
  }
  return getOccasionById(state.occasionId).melodyName;
}

/* ---------- Toast Helper ---------- */

function showToast(message, variant = 'default') {
  const stack = $('toastStack');
  const el = document.createElement('div');
  el.className = `toast ${variant === 'success' ? 'toast--success' : ''}`;
  el.innerHTML = `<span class="toast-dot"></span><span></span>`;
  el.querySelector('span:last-child').textContent = message;
  stack.appendChild(el);

  setTimeout(() => {
    el.classList.add('is-leaving');
    setTimeout(() => el.remove(), 220);
  }, 2900);
}

/* ---------- Rendering Pipeline ---------- */

function scheduleRender() {
  if (renderQueued) return;
  renderQueued = true;
  requestAnimationFrame(() => {
    renderQueued = false;
    const imgs = getPhotoImages();
    renderPostcard(previewCanvas, state, imgs, {
      selectedStickerId,
      onArtReady: () => scheduleRender(),
    });
    if ($('envelopeOverlay').classList.contains('is-open')) {
      renderPostcard(envelopeCanvas, state, imgs, {
        selectedStickerId: null,
        isExport: true,
        onArtReady: () => scheduleRender(),
      });
    }
    updateStageMeta();
    syncEnvelopeMiniPreview();
    syncStickerBar();
    syncPhotoBlockContext();
    syncShareLinkNotice();
  });
}

function updateStageMeta() {
  const occ = getOccasionById(state.occasionId);
  const fmt = getFormatById(state.formatId);
  const tpl = getTemplateById(state.templateId);
  $('stageOccasionLabel').textContent = occ.label;
  $('stageFormatLabel').textContent = `${fmt.label} · ${fmt.width} × ${fmt.height} px`;
  $('stageTemplateLabel').textContent = tpl.name;
  const activePill = $('studioActiveCardName');
  if (activePill) activePill.textContent = tpl.name;
}

function setMediaTab(tab) {
  activeMediaTab = tab === 'video' ? 'video' : 'photo';
  const photoPane = $('mediaPhotoPane');
  const videoPane = $('mediaVideoPane');
  const btnPhoto = $('btnMediaModePhoto');
  const btnVideo = $('btnMediaModeVideo');
  if (photoPane) photoPane.hidden = activeMediaTab !== 'photo';
  if (videoPane) videoPane.hidden = activeMediaTab !== 'video';
  if (btnPhoto) {
    btnPhoto.classList.toggle('is-active', activeMediaTab === 'photo');
    btnPhoto.setAttribute('aria-selected', String(activeMediaTab === 'photo'));
  }
  if (btnVideo) {
    btnVideo.classList.toggle('is-active', activeMediaTab === 'video');
    btnVideo.setAttribute('aria-selected', String(activeMediaTab === 'video'));
  }
}

function syncPhotoBlockContext() {
  const block = $('photoQuickBlock');
  if (!block) return;
  const tpl = getTemplateById(state.templateId);
  const supportsPhoto = Boolean(tpl.photoSlots && tpl.photoSlots > 0);
  block.classList.toggle('is-featured', supportsPhoto);
  block.hidden = !supportsPhoto && loadedPhotos.length === 0 && !personalVideoBlob;
  const titleEl = block.querySelector('.dropzone-title');
  if (titleEl) {
    titleEl.textContent =
      tpl.photoSlots > 1
        ? `Añade hasta ${tpl.photoSlots} fotos para ${tpl.name}`
        : `Añadir foto para ${tpl.name}`;
  }
  if (tpl.supportsVideo && !loadedPhotos.length && activeMediaTab !== 'video') {
    setMediaTab('video');
  }
}

function syncShareLinkNotice() {
  // Share links removed in v5.0 — all cards render locally to MP4 / PNG
}

/* ---------- Theme & 2-View Boutique Navigation ---------- */

function applyTheme(theme) {
  const isDark = theme === 'dark';
  if (isDark) {
    document.documentElement.dataset.theme = 'dark';
  } else {
    delete document.documentElement.dataset.theme;
  }
  const sun = $('iconThemeSun');
  const moon = $('iconThemeMoon');
  if (sun) sun.hidden = !isDark;
  if (moon) moon.hidden = isDark;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', isDark ? '#0f1012' : '#f7f3ec');
  try {
    localStorage.setItem('lumie-theme', isDark ? 'dark' : 'light');
  } catch {
    // Ignore storage errors
  }
}

function initTheme() {
  let saved = 'light';
  try {
    saved = localStorage.getItem('lumie-theme') || localStorage.getItem('lacre-studio-theme') || 'light';
  } catch {
    saved = 'light';
  }
  applyTheme(saved);
}

function activateStudioTab(target) {
  document.querySelectorAll('.tab-btn').forEach((t) => {
    const active = t.dataset.tab === target;
    t.classList.toggle('is-active', active);
    t.setAttribute('aria-selected', String(active));
  });
  document.querySelectorAll('.tab-panel').forEach((p) => {
    p.classList.toggle('is-active', p.dataset.panel === target);
  });
}

function switchView(viewName, stepTab = null) {
  activeView = viewName === 'studio' ? 'studio' : 'catalog';
  const catalogEl = $('catalogView');
  const studioEl = $('studioView');
  if (catalogEl) catalogEl.hidden = activeView !== 'catalog';
  if (studioEl) studioEl.hidden = activeView !== 'studio';

  const btnCat = $('btnViewCatalog');
  const btnStu = $('btnViewStudio');
  if (btnCat) {
    btnCat.classList.toggle('is-active', activeView === 'catalog');
    btnCat.setAttribute('aria-pressed', String(activeView === 'catalog'));
  }
  if (btnStu) {
    btnStu.classList.toggle('is-active', activeView === 'studio');
    btnStu.setAttribute('aria-pressed', String(activeView === 'studio'));
  }

  if (activeView === 'studio') {
    if (stepTab) activateStudioTab(stepTab);
    scheduleRender();
    syncSnow();
  } else {
    stageSnow.stop();
    renderBoutiqueGrid();
  }
  window.scrollTo({ top: 0, behavior: 'instant' });
}

/* ---------- Boutique Catalog View (Bird Postal + Kisseo Storefront) ---------- */

function renderCatalogOccasionBar() {
  const bar = $('catalogOccasionBar');
  if (!bar) return;
  bar.innerHTML = '';

  const makePill = (id, label) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `occ-pill ${catalogOccasionFilter === id ? 'is-active' : ''}`;
    btn.textContent = label;
    btn.addEventListener('click', () => {
      catalogOccasionFilter = id;
      renderCatalogOccasionBar();
      renderBoutiqueGrid();
    });
    return btn;
  };

  const occasionsRow = document.createElement('div');
  occasionsRow.className = 'filter-ribbon-row';
  const occTag = document.createElement('span');
  occTag.className = 'filter-group-tag';
  occTag.textContent = 'Ocasiones';
  occasionsRow.appendChild(occTag);
  occasionsRow.appendChild(makePill('all', '✦ Todas'));
  OCCASIONS.filter((o) => o.group !== 'people').forEach((occ) => {
    occasionsRow.appendChild(makePill(occ.id, `${occ.glyph} ${occ.label}`));
  });

  const peopleRow = document.createElement('div');
  peopleRow.className = 'filter-ribbon-row';
  const peopleTag = document.createElement('span');
  peopleTag.className = 'filter-group-tag';
  peopleTag.textContent = 'Familia y Amigos';
  peopleRow.appendChild(peopleTag);
  OCCASIONS.filter((o) => o.group === 'people').forEach((occ) => {
    peopleRow.appendChild(makePill(occ.id, `${occ.glyph} ${occ.label}`));
  });

  bar.appendChild(occasionsRow);
  bar.appendChild(peopleRow);
}

function renderCatalogCategoryBar() {
  const bar = $('catalogCategoryBar');
  if (!bar) return;
  bar.innerHTML = '';

  TEMPLATE_CATEGORIES.forEach((cat) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `cat-pill ${catalogCategoryFilter === cat.id ? 'is-active' : ''}`;
    btn.textContent = cat.label;
    btn.addEventListener('click', () => {
      catalogCategoryFilter = cat.id;
      renderCatalogCategoryBar();
      renderBoutiqueGrid();
    });
    bar.appendChild(btn);
  });
}

function selectBoutiqueCard(tpl) {
  // Determine best matching occasion cleanly
  let targetOccId = state.occasionId;
  if (catalogOccasionFilter !== 'all') {
    targetOccId = catalogOccasionFilter;
  } else if (tpl.occasions && tpl.occasions.length && !tpl.occasions.includes(state.occasionId)) {
    targetOccId = tpl.occasions[0];
  }

  const occChanged = targetOccId !== state.occasionId;
  state.occasionId = targetOccId;
  state.templateId = tpl.id;
  state.colorMoodId = 'auto';
  state.foilFinishId = 'none';

  const occ = getOccasionById(state.occasionId);
  if (occChanged) {
    state.emblemId = occ.defaultEmblemId;
    if (!hasCustomText) {
      state.recipient = occ.defaultContent.recipient;
      state.title = occ.defaultContent.title;
      state.message = occ.defaultContent.message;
      state.footer = occ.defaultContent.footer;
    }
  }

  if (tpl.artSrc) preloadArtwork(tpl.artSrc);

  renderAllControls();
  syncInputsFromState();
  syncOccasionExperience();
  switchView('studio', 'text');
  showToast(`Editando "${tpl.name}"`);
}

function normalizeSearchText(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function renderBoutiqueGrid() {
  const grid = $('boutiqueGrid');
  if (!grid) return;
  grid.innerHTML = '';

  const q = normalizeSearchText(catalogSearchQuery).trim();
  let list = TEMPLATES.slice();
  if (catalogCategoryFilter === 'video') {
    list = list.filter((t) => Boolean(t.supportsVideo));
  } else if (catalogCategoryFilter !== 'all') {
    list = list.filter((t) => t.category === catalogCategoryFilter);
  }
  if (catalogOccasionFilter !== 'all') {
    if (catalogCategoryFilter === 'estudio' || catalogCategoryFilter === 'video') {
      // Show all Video-Tarjeta or Studio designs regardless of occasion
    } else if (catalogCategoryFilter === 'foto') {
      // Photo & Video designs tailored to this occasion + versatile multi-photo collages
      const artPhoto = list.filter((t) => t.artSrc && t.occasions && t.occasions.includes(catalogOccasionFilter));
      const collages = list.filter((t) => !t.artSrc && t.photoSlots >= 2);
      list = [...artPhoto, ...collages];
    } else {
      // Dedicated illustrated artworks for this occasion ONLY (zero repetitive filler!)
      const exactArt = list.filter(
        (t) => t.artSrc && !t.supportsVideo && t.occasions && t.occasions.includes(catalogOccasionFilter)
      );
      list = exactArt.length ? exactArt : list.filter((t) => t.artSrc && !t.supportsVideo);
    }
  }

  if (q) {
    const terms = q.split(/\s+/).filter(Boolean);
    list = list.filter((t) => {
      const occLabels = (t.occasions || [])
        .map((id) => {
          const o = OCCASIONS.find((x) => x.id === id);
          return o ? `${o.id} ${o.label}` : id;
        })
        .join(' ');
      const haystack = normalizeSearchText(
        `${t.name} ${t.description} ${t.badge} ${t.sampleTitle || ''} ${t.category} ${occLabels}`
      );
      return terms.every((term) => haystack.includes(term));
    });
  }

  const countLabel = $('catalogCountLabel');
  if (countLabel) {
    countLabel.textContent = `${list.length} ${list.length === 1 ? 'diseño' : 'diseños'}`;
  }

  if (!list.length) {
    const empty = document.createElement('div');
    empty.className = 'catalog-empty-state';
    empty.innerHTML = `
      <p class="catalog-empty-title">No encontramos tarjetas con «${catalogSearchQuery.replace(/[<>&"]/g, '')}»</p>
      <p class="catalog-empty-sub">Prueba con otra palabra (como boda, café, flores, abuela, graduación) o limpia los filtros.</p>
      <button type="button" class="btn btn-outline btn-sm" id="btnResetCatalogFilters">Ver todos los diseños</button>
    `;
    grid.appendChild(empty);
    const resetBtn = empty.querySelector('#btnResetCatalogFilters');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        catalogOccasionFilter = 'all';
        catalogCategoryFilter = 'all';
        catalogSearchQuery = '';
        const input = $('catalogSearchInput');
        if (input) input.value = '';
        const clearBtn = $('btnClearSearch');
        if (clearBtn) clearBtn.hidden = true;
        renderCatalogOccasionBar();
        renderCatalogCategoryBar();
        renderBoutiqueGrid();
      });
    }
    return;
  }

  const activeOcc = catalogOccasionFilter !== 'all' ? getOccasionById(catalogOccasionFilter) : null;

  list.forEach((tpl) => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = `boutique-card ${state.templateId === tpl.id ? 'is-selected' : ''}`;

    const sampleTitle = tpl.sampleTitle || (activeOcc ? activeOcc.defaultContent.title : tpl.name);
    const inkColor = tpl.palette?.textPrimary || (tpl.isLight ? '#241c1a' : '#faf6ee');
    const accentColor = tpl.palette?.accent || tpl.swatchColor || '#8c2d3b';

    if (tpl.artSrc) {
      const overlayMod =
        tpl.artLayout === 'photo'
          ? 'boutique-sample-overlay--photo'
          : tpl.artLayout === 'top'
            ? 'boutique-sample-overlay--top'
            : 'boutique-sample-overlay--center';

      card.innerHTML = `
        <span class="boutique-card-stage">
          <img class="boutique-art-img" src="${tpl.artSrc}" alt="${tpl.name}" loading="lazy" decoding="async" />
          ${tpl.artLayout === 'photo' ? '<span class="boutique-photo-hint">Tu foto aquí</span>' : ''}
          <span class="boutique-sample-overlay ${overlayMod}" style="color:${inkColor};">
            <span class="boutique-sample-title">${sampleTitle}</span>
            <span class="boutique-sample-sub" style="color:${accentColor};">Personalizable</span>
          </span>
          <span class="boutique-badge">${tpl.badge}</span>
          <span class="boutique-hover-cta">Personalizar →</span>
        </span>
        <span class="boutique-card-meta">
          <span class="boutique-card-name">${tpl.name}</span>
          <span class="boutique-card-desc">${tpl.description}</span>
        </span>
      `;
    } else {
      card.innerHTML = `
        <span class="boutique-card-stage">
          <span class="boutique-studio-preview" style="background:${tpl.swatchBg};color:${tpl.swatchColor};">
            <span class="boutique-studio-frame">
              <span class="boutique-studio-glyph">${tpl.swatchGlyph}</span>
              <span class="boutique-studio-title">${sampleTitle}</span>
            </span>
          </span>
          <span class="boutique-badge">${tpl.badge}</span>
          <span class="boutique-hover-cta">Personalizar →</span>
        </span>
        <span class="boutique-card-meta">
          <span class="boutique-card-name">${tpl.name}</span>
          <span class="boutique-card-desc">${tpl.description}</span>
        </span>
      `;
    }

    card.addEventListener('click', () => selectBoutiqueCard(tpl));
    grid.appendChild(card);
  });
}

function syncStickerBar() {
  const bar = $('stickerFloatingBar');
  if (!bar) return;
  const active = state.stickers.find((s) => s.id === selectedStickerId);
  bar.hidden = !active;
}

function syncEnvelopeMiniPreview() {
  const env = resolveEnvelopeStyle(state);
  const miniCanvas = $('sceneMiniCanvas');
  const caption = $('envelopeMiniCaption');
  if (miniCanvas) {
    renderSceneSnapshot(miniCanvas, state);
  }
  if (!caption) return;
  const sceneLabel = VIDEO_SCENES.find((s) => s.id === state.videoSceneId)?.label || 'Sobre Deluxe';
  const linerName = ENVELOPE_LINERS.find((l) => l.id === env.linerId)?.label || 'Estelar';
  caption.textContent = `${sceneLabel} · ${env.label} · Forro ${linerName}`;
}

function syncOccasionExperience() {
  const occ = getOccasionById(state.occasionId);
  stageSnow.setMode(occ.particleMode);
  envelopeSnow.setMode(occ.particleMode);
  musicBox.setMelody(getActiveMelodyId());
  musicBox.setInstrument(state.instrumentId);

  $('particleToggleTitle').textContent = occ.particleLabel;
  $('particleToggleSub').textContent = occ.particleSub;
  $('musicToggleSub').textContent = `Melodía: ${getActiveMelodyLabel()}`;
  $('presetsOccasionLabel').textContent = `Dedicatorias · ${occ.label}`;
}

function syncSnow() {
  const occ = getOccasionById(state.occasionId);
  stageSnow.setMode(occ.particleMode);
  if (state.snow) {
    stageSnowCanvas.classList.add('is-visible');
    stageSnow.start();
  } else {
    stageSnowCanvas.classList.remove('is-visible');
    stageSnow.stop();
  }
}

/* ---------- Build Dynamic Controls ---------- */

function renderOccasionPicker() {
  const wrap = $('occasionPicker');
  wrap.innerHTML = '';
  OCCASIONS.forEach((occ) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `chip ${state.occasionId === occ.id ? 'is-selected' : ''}`;
    btn.textContent = `${occ.glyph} ${occ.label}`;
    btn.addEventListener('click', () => {
      if (state.occasionId === occ.id) return;
      state.occasionId = occ.id;
      state.emblemId = occ.defaultEmblemId;
      state.templateId = occ.defaultTemplateId;
      presetCycleIndex = {};

      if (!hasCustomText) {
        state.recipient = occ.defaultContent.recipient;
        state.title = occ.defaultContent.title;
        state.message = occ.defaultContent.message;
        state.footer = occ.defaultContent.footer;
      }

      renderOccasionPicker();
      renderTemplateGrid();
      renderEmblemPicker();
      renderPresetChips();
      syncInputsFromState();
      syncOccasionExperience();
      scheduleRender();
      showToast(hasCustomText ? `Modo "${occ.label}" activado (tu texto se conservó)` : `Modo "${occ.label}" aplicado`);
    });
    wrap.appendChild(btn);
  });
}

function renderFormatPicker() {
  const container = $('formatPicker');
  container.innerHTML = '';
  Object.values(FORMATS).forEach((fmt) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `seg-btn ${state.formatId === fmt.id ? 'is-active' : ''}`;
    btn.innerHTML = `<span>${fmt.label}</span><small>${fmt.sub}</small>`;
    btn.addEventListener('click', () => {
      state.formatId = fmt.id;
      renderFormatPicker();
      scheduleRender();
    });
    container.appendChild(btn);
  });
}

function renderTemplateCategoryBar() {
  const bar = $('templateCategoryBar');
  bar.innerHTML = '';
  TEMPLATE_CATEGORIES.forEach((cat) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `cat-pill ${selectedTemplateCategory === cat.id ? 'is-active' : ''}`;
    btn.textContent = cat.label;
    btn.addEventListener('click', () => {
      selectedTemplateCategory = cat.id;
      renderTemplateCategoryBar();
      renderTemplateGrid();
    });
    bar.appendChild(btn);
  });
}

function renderTemplateGrid() {
  const grid = $('templateGrid');
  if (!grid) return;
  grid.innerHTML = '';
  const list =
    selectedTemplateCategory === 'all'
      ? TEMPLATES
      : TEMPLATES.filter((t) => t.category === selectedTemplateCategory);

  list.forEach((tpl) => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = `template-card ${state.templateId === tpl.id ? 'is-selected' : ''}`;
    const visualHtml = tpl.artSrc
      ? `<span class="template-swatch"><img src="${tpl.artSrc}" alt="" loading="lazy" decoding="async" /><span class="template-badge">${tpl.badge}</span></span>`
      : `<span class="template-swatch" style="background:${tpl.swatchBg};color:${tpl.swatchColor};font-size:20px;">${tpl.swatchGlyph}<span class="template-badge">${tpl.badge}</span></span>`;
    card.innerHTML = `
      ${visualHtml}
      <span class="template-name">${tpl.name}</span>
      <span class="template-desc">${tpl.description}</span>
    `;
    card.addEventListener('click', () => {
      state.templateId = tpl.id;
      if (tpl.artSrc) preloadArtwork(tpl.artSrc);
      renderTemplateGrid();
      scheduleRender();
    });
    grid.appendChild(card);
  });
}

function renderSwatchPicker(containerId, items, currentId, onSelect) {
  const wrap = $(containerId);
  wrap.innerHTML = '';
  items.forEach((item) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `swatch-btn ${currentId === item.id ? 'is-selected' : ''}`;
    btn.innerHTML = `<span class="swatch-dot" style="background:${item.swatch};"></span><span>${item.label}</span>`;
    btn.addEventListener('click', () => onSelect(item.id));
    wrap.appendChild(btn);
  });
}

function renderFoilFinishPicker() {
  renderSwatchPicker('foilFinishPicker', FOIL_FINISHES, state.foilFinishId, (id) => {
    state.foilFinishId = id;
    if (id !== 'none') {
      state.colorMoodId = 'auto';
      renderColorMoodPicker();
    }
    renderFoilFinishPicker();
    scheduleRender();
  });
}

function renderBgPatternPicker() {
  const wrap = $('bgPatternPicker');
  wrap.innerHTML = '';
  BG_PATTERNS.forEach((pat) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `chip ${state.bgPatternId === pat.id ? 'is-selected' : ''}`;
    btn.textContent = pat.label;
    btn.addEventListener('click', () => {
      state.bgPatternId = pat.id;
      renderBgPatternPicker();
      scheduleRender();
    });
    wrap.appendChild(btn);
  });
}

function renderStickerTray() {
  const wrap = $('stickerTray');
  wrap.innerHTML = '';
  STICKER_CATALOG.forEach((st) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chip';
    btn.textContent = `${st.glyph} ${st.label}`;
    btn.addEventListener('click', () => {
      const id = `st-${Date.now()}-${Math.floor(Math.random() * 999)}`;
      const offset = (state.stickers.length % 4) * 0.04;
      state.stickers.push({
        id,
        type: st.id,
        x: Math.min(0.84, 0.78 - offset),
        y: Math.min(0.84, 0.18 + offset * 1.4),
        scale: 1,
        rot: 0,
      });
      selectedStickerId = id;
      scheduleRender();
      showToast(`Sticker "${st.label}" añadido — arrástralo sobre la tarjeta`);
    });
    wrap.appendChild(btn);
  });
}

function renderVideoScenePicker() {
  const wrap = $('videoScenePicker');
  wrap.innerHTML = '';
  VIDEO_SCENES.forEach((sc) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `scene-card ${state.videoSceneId === sc.id ? 'is-selected' : ''}`;
    btn.innerHTML = `
      <span class="scene-glyph">${sc.glyph}</span>
      <span class="scene-meta">
        <span class="scene-title">${sc.label}</span>
        <span class="scene-sub">${sc.sub}</span>
      </span>
    `;
    btn.addEventListener('click', () => {
      state.videoSceneId = sc.id;
      renderVideoScenePicker();
      syncEnvelopeMiniPreview();
      showToast(`Escena de video: "${sc.label}"`);
    });
    wrap.appendChild(btn);
  });
}

function renderInstrumentPicker() {
  const select = $('melodySelect');
  if (select) {
    select.innerHTML = '';
    MELODY_OPTIONS.forEach((m) => {
      const opt = document.createElement('option');
      opt.value = m.id;
      opt.textContent =
        m.id === 'auto' ? `Automática (${getOccasionById(state.occasionId).melodyName})` : m.label;
      select.appendChild(opt);
    });
    select.value = state.melodyId || 'auto';
  }

  const wrap = $('instrumentPicker');
  wrap.innerHTML = '';
  INSTRUMENTS.forEach((inst) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `chip ${state.instrumentId === inst.id ? 'is-selected' : ''}`;
    btn.textContent = inst.label;
    btn.addEventListener('click', () => {
      state.instrumentId = inst.id;
      musicBox.previewInstrument(inst.id);
      renderInstrumentPicker();
      showToast(`Instrumento: ${inst.label}`);
    });
    wrap.appendChild(btn);
  });
}

function renderFontStylePicker() {
  const wrap = $('fontStylePicker');
  wrap.innerHTML = '';
  FONT_PAIRINGS.forEach((fp) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `chip ${state.fontStyleId === fp.id ? 'is-selected' : ''}`;
    btn.textContent = fp.label;
    btn.addEventListener('click', () => {
      state.fontStyleId = fp.id;
      renderFontStylePicker();
      scheduleRender();
    });
    wrap.appendChild(btn);
  });
}

function renderColorMoodPicker() {
  renderSwatchPicker('colorMoodPicker', COLOR_MOODS, state.colorMoodId, (id) => {
    state.colorMoodId = id;
    if (id !== 'auto') {
      state.foilFinishId = 'none';
      renderFoilFinishPicker();
    }
    renderColorMoodPicker();
    scheduleRender();
  });
}

function renderEnvelopeColorPicker() {
  renderSwatchPicker('envelopeColorPicker', ENVELOPE_COLORS, state.envelopeColorId, (id) => {
    state.envelopeColorId = id;
    renderEnvelopeColorPicker();
    syncEnvelopeMiniPreview();
  });
}

function renderSealColorPicker() {
  renderSwatchPicker('sealColorPicker', SEAL_COLORS, state.sealColorId, (id) => {
    state.sealColorId = id;
    renderSealColorPicker();
    scheduleRender();
  });
}

function renderEnvelopeLinerPicker() {
  const wrap = $('envelopeLinerPicker');
  wrap.innerHTML = '';
  ENVELOPE_LINERS.forEach((liner) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `chip ${state.envelopeLinerId === liner.id ? 'is-selected' : ''}`;
    btn.textContent = liner.label;
    btn.addEventListener('click', () => {
      state.envelopeLinerId = liner.id;
      renderEnvelopeLinerPicker();
      syncEnvelopeMiniPreview();
    });
    wrap.appendChild(btn);
  });
}

function renderVideoPacePicker() {
  const container = $('videoPacePicker');
  container.innerHTML = '';
  VIDEO_PACES.forEach((pace) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `seg-btn ${state.videoPaceId === pace.id ? 'is-active' : ''}`;
    btn.innerHTML = `<span>${pace.label}</span><small>${pace.sub}</small>`;
    btn.addEventListener('click', () => {
      state.videoPaceId = pace.id;
      renderVideoPacePicker();
    });
    container.appendChild(btn);
  });
}

function renderEmblemPicker() {
  const wrap = $('emblemPicker');
  wrap.innerHTML = '';
  EMBLEMS.forEach((emb) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `chip ${state.emblemId === emb.id ? 'is-selected' : ''}`;
    btn.textContent = `${emb.glyph} ${emb.label}`;
    btn.addEventListener('click', () => {
      state.emblemId = emb.id;
      renderEmblemPicker();
      scheduleRender();
    });
    wrap.appendChild(btn);
  });
}

function renderPhotoFrameChips() {
  const wrap = $('photoFrameChips');
  wrap.innerHTML = '';
  PHOTO_FRAMES.forEach((fr) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `chip ${state.photoFrameId === fr.id ? 'is-selected' : ''}`;
    btn.textContent = fr.label;
    btn.addEventListener('click', () => {
      state.photoFrameId = fr.id;
      renderPhotoFrameChips();
      scheduleRender();
    });
    wrap.appendChild(btn);
  });
}

function renderFilterChips() {
  const wrap = $('filterChips');
  wrap.innerHTML = '';
  PHOTO_FILTERS.forEach((flt) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `chip ${state.photoFilterId === flt.id ? 'is-selected' : ''}`;
    btn.textContent = flt.label;
    btn.addEventListener('click', () => {
      state.photoFilterId = flt.id;
      renderFilterChips();
      scheduleRender();
    });
    wrap.appendChild(btn);
  });
}

function applyPresetObject(preset, label) {
  state.recipient = preset.recipient;
  state.title = preset.title;
  state.message = preset.message;
  state.footer = preset.footer;
  hasCustomText = false;
  syncInputsFromState();
  scheduleRender();
  if (label) showToast(`Dedicatoria "${label}" aplicada`);
}

function renderPresetChips() {
  const wrap = $('presetChips');
  wrap.innerHTML = '';
  const occ = getOccasionById(state.occasionId);
  Object.entries(occ.presets).forEach(([key, group]) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chip';
    btn.textContent = group.label;
    btn.addEventListener('click', () => {
      const cycleKey = `${occ.id}:${key}`;
      const idx = presetCycleIndex[cycleKey] || 0;
      const preset = group.items[idx % group.items.length];
      presetCycleIndex[cycleKey] = idx + 1;
      applyPresetObject(preset, group.label);
    });
    wrap.appendChild(btn);
  });
}

function renderInspirationGallery() {
  const grid = $('inspirationGrid');
  grid.innerHTML = '';
  INSPIRATION_PRESETS.forEach((item) => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'inspiration-card';
    card.innerHTML = `
      <div class="inspiration-banner" style="background:${item.swatch};">
        <span class="inspiration-badge">${item.badge}</span>
      </div>
      <span class="inspiration-title">${item.title}</span>
      <span class="inspiration-sub">${item.subtitle}</span>
    `;
    card.addEventListener('click', () => {
      Object.assign(state, {
        ...item.patch,
        stickers: (item.patch.stickers || []).map((s) => ({ ...s })),
      });
      selectedStickerId = null;
      hasCustomText = false;
      renderAllControls();
      syncInputsFromState();
      syncOccasionExperience();
      syncSnow();
      scheduleRender();
      $('inspirationModal').classList.remove('is-open');
      switchView('studio', 'text');
      showToast(`Estilo "${item.title}" cargado`, 'success');
    });
    grid.appendChild(card);
  });
}

function renderSavedCardsList() {
  const list = $('savedList');
  const cards = listSavedCards();
  $('savedCountBadge').textContent = `${cards.length}`;
  const topBadge = $('savedTopBadge');
  if (topBadge) {
    topBadge.textContent = `${cards.length}`;
    topBadge.hidden = cards.length === 0;
  }
  list.innerHTML = '';

  if (!cards.length) {
    list.innerHTML = `
      <div class="empty-state">
        <strong>Aún no tienes tarjetas guardadas</strong>
        <span>Pulsa "Guardar" en el editor para reutilizar tus diseños en cualquier ocasión.</span>
      </div>
    `;
    return;
  }

  cards.forEach((item) => {
    const occ = getOccasionById(item.state.occasionId || 'cumpleanos');
    const tpl = getTemplateById(item.state.templateId);
    const row = document.createElement('div');
    row.className = 'saved-item';
    row.innerHTML = `
      <div class="saved-info" title="Cargar esta tarjeta">
        <div class="saved-title"></div>
        <div class="saved-meta"></div>
      </div>
      <div class="saved-actions">
        <button class="btn btn-ghost btn-sm" data-act="dup" type="button" title="Duplicar">Duplicar</button>
        <button class="btn btn-ghost btn-sm" data-act="del" type="button" title="Eliminar">Borrar</button>
      </div>
    `;
    row.querySelector('.saved-title').textContent = item.label;
    row.querySelector('.saved-meta').textContent = `${occ.label} · ${tpl.name} · ${item.state.title || 'Sin título'}`;

    row.querySelector('.saved-info').addEventListener('click', () => {
      applyStateSnapshot({ occasionId: 'cumpleanos', ...item.state });
      $('savedModal').classList.remove('is-open');
      switchView('studio', 'text');
      showToast(`Tarjeta "${item.label}" cargada`);
    });

    row.querySelector('[data-act="dup"]').addEventListener('click', () => {
      duplicateSavedCard(item.id);
      renderSavedCardsList();
      showToast('Tarjeta duplicada');
    });

    row.querySelector('[data-act="del"]').addEventListener('click', () => {
      deleteSavedCard(item.id);
      renderSavedCardsList();
      showToast('Tarjeta eliminada');
    });

    list.appendChild(row);
  });
}

/* ---------- Multi-Photo Manager (Up to 3 Photos) ---------- */

function renderPhotoSlots() {
  const list = $('photoSlotsList');
  const controls = $('photoAdjustControls');
  $('photoCountHint').textContent = `${loadedPhotos.length}/3`;
  list.innerHTML = '';

  if (!loadedPhotos.length) {
    list.hidden = true;
    controls.hidden = true;
    return;
  }

  list.hidden = false;
  controls.hidden = false;

  loadedPhotos.forEach((item, idx) => {
    const row = document.createElement('div');
    row.className = 'photo-preview-bar';
    row.innerHTML = `
      <img class="photo-thumb" alt="Foto ${idx + 1}" />
      <div class="photo-meta">
        <div class="photo-name"></div>
        <div class="photo-status">Toma #${idx + 1} aplicada</div>
      </div>
      <button class="btn btn-ghost btn-sm" type="button">Quitar</button>
    `;
    row.querySelector('img').src = item.dataUrl;
    row.querySelector('.photo-name').textContent = item.name || `Foto ${idx + 1}`;
    row.querySelector('button').addEventListener('click', () => {
      loadedPhotos.splice(idx, 1);
      syncStatePhotosFromLoaded();
      renderPhotoSlots();
      scheduleRender();
      showToast('Foto quitada');
    });
    list.appendChild(row);
  });
}

function syncStatePhotosFromLoaded() {
  state.photos = loadedPhotos.map((p) => ({ dataUrl: p.dataUrl, name: p.name }));
  state.photoDataUrl = loadedPhotos[0]?.dataUrl || null;
  state.photoName = loadedPhotos[0]?.name || '';
}

function addPhotoFromDataUrl(dataUrl, name = 'Foto personal') {
  if (!dataUrl) return;
  const img = new Image();
  img.onload = () => {
    if (loadedPhotos.length >= 3) {
      loadedPhotos.shift();
    }
    loadedPhotos.push({ img, dataUrl, name });
    syncStatePhotosFromLoaded();
    renderPhotoSlots();
    scheduleRender();
  };
  img.src = dataUrl;
}

function handlePhotoFiles(fileList) {
  const files = [...fileList].filter((f) => f && f.type.startsWith('image/')).slice(0, 3);
  if (!files.length) {
    showToast('Por favor selecciona imágenes JPG, PNG o WebP');
    return;
  }
  state.photoZoom = 1;
  state.photoOffsetX = 0;
  state.photoOffsetY = 0;
  syncInputsFromState();

  files.forEach((file) => {
    const reader = new FileReader();
    reader.onload = (e) => addPhotoFromDataUrl(e.target.result, file.name);
    reader.readAsDataURL(file);
  });
  showToast(files.length > 1 ? `${files.length} fotos aplicadas` : 'Foto aplicada a tu tarjeta', 'success');
}

/* ---------- Voice Note & Custom Audio Manager ---------- */

function clearVoiceNote() {
  voiceArrayBuffer = null;
  if (voiceObjectUrl) {
    URL.revokeObjectURL(voiceObjectUrl);
    voiceObjectUrl = null;
  }
  const player = $('voicePreviewPlayer');
  player.pause();
  player.removeAttribute('src');
  player.hidden = true;
  $('btnClearVoice').hidden = true;
  $('voiceStatusText').textContent = 'Graba un saludo con tu voz para incrustarlo directo en el video MP4.';
}

async function setVoiceBlob(blob, label = 'Nota de voz lista') {
  clearVoiceNote();
  voiceArrayBuffer = await blob.arrayBuffer();
  voiceObjectUrl = URL.createObjectURL(blob);
  const player = $('voicePreviewPlayer');
  player.src = voiceObjectUrl;
  player.hidden = false;
  $('btnClearVoice').hidden = false;
  $('voiceStatusText').textContent = `${label} — se mezclará automáticamente en el video.`;
}

function stopVoiceRecording() {
  if (voiceRecordTimer) {
    clearInterval(voiceRecordTimer);
    voiceRecordTimer = null;
  }
  if (voiceRecorder && voiceRecorder.state !== 'inactive') {
    voiceRecorder.stop();
  }
  const btn = $('btnRecordVoice');
  btn.classList.remove('btn-recording');
  btn.textContent = '● Grabar voz';
}

async function toggleVoiceRecording() {
  if (voiceRecorder && voiceRecorder.state === 'recording') {
    stopVoiceRecording();
    return;
  }

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    showToast('Tu navegador no permite grabar micrófono aquí; puedes subir un archivo de audio.');
    return;
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const chunks = [];
    const rec = new MediaRecorder(stream);
    voiceRecorder = rec;

    rec.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };

    rec.onstop = async () => {
      stream.getTracks().forEach((tr) => tr.stop());
      voiceRecorder = null;
      if (chunks.length) {
        const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
        await setVoiceBlob(blob, 'Nota de voz grabada');
        showToast('Nota de voz lista para el video', 'success');
      }
    };

    rec.start();
    voiceSecondsLeft = 8;
    const btn = $('btnRecordVoice');
    btn.classList.add('btn-recording');
    btn.textContent = `■ Detener (${voiceSecondsLeft}s)`;
    $('voiceStatusText').textContent = 'Grabando tu saludo... habla cerca del micrófono.';

    voiceRecordTimer = setInterval(() => {
      voiceSecondsLeft -= 1;
      if (voiceSecondsLeft <= 0) {
        stopVoiceRecording();
      } else {
        btn.textContent = `■ Detener (${voiceSecondsLeft}s)`;
      }
    }, 1000);
  } catch {
    showToast('No se pudo acceder al micrófono (verifica permisos del navegador).');
  }
}

/* ---------- Direct Canvas Drag (Stickers + 2D Photo Pan) ---------- */

function wireDirectCanvasInteraction() {
  let dragMode = null; // 'sticker' | 'photo'
  let dragStart = null;

  const getNormCoords = (e) => {
    const rect = previewCanvas.getBoundingClientRect();
    return {
      nx: (e.clientX - rect.left) / Math.max(rect.width, 1),
      ny: (e.clientY - rect.top) / Math.max(rect.height, 1),
    };
  };

  previewCanvas.addEventListener('pointerdown', (e) => {
    const { nx, ny } = getNormCoords(e);
    const hit = hitTestSticker(state, nx, ny);

    if (hit) {
      selectedStickerId = hit.id;
      dragMode = 'sticker';
      dragStart = { nx, ny, sx: hit.x, sy: hit.y };
      previewCanvas.classList.add('is-dragging');
      previewCanvas.setPointerCapture(e.pointerId);
      scheduleRender();
      return;
    }

    if (selectedStickerId) {
      selectedStickerId = null;
      scheduleRender();
    }

    if (loadedPhotos.length > 0) {
      dragMode = 'photo';
      dragStart = { nx, ny, ox: state.photoOffsetX, oy: state.photoOffsetY };
      previewCanvas.classList.add('is-dragging');
      previewCanvas.setPointerCapture(e.pointerId);
    }
  });

  previewCanvas.addEventListener('pointermove', (e) => {
    if (!dragMode || !dragStart) return;
    const { nx, ny } = getNormCoords(e);

    if (dragMode === 'sticker') {
      const st = state.stickers.find((s) => s.id === selectedStickerId);
      if (st) {
        st.x = Math.max(0.06, Math.min(0.94, dragStart.sx + (nx - dragStart.nx)));
        st.y = Math.max(0.06, Math.min(0.94, dragStart.sy + (ny - dragStart.ny)));
        scheduleRender();
      }
    } else if (dragMode === 'photo') {
      state.photoOffsetX = Math.max(-100, Math.min(100, Math.round(dragStart.ox + (nx - dragStart.nx) * 200)));
      state.photoOffsetY = Math.max(-100, Math.min(100, Math.round(dragStart.oy + (ny - dragStart.ny) * 200)));
      $('rangeOffsetY').value = String(state.photoOffsetY);
      $('offsetYValue').textContent =
        state.photoOffsetY === 0 ? 'Centro' : `${state.photoOffsetY > 0 ? '+' : ''}${state.photoOffsetY}%`;
      scheduleRender();
    }
  });

  const endDrag = (e) => {
    if (!dragMode) return;
    dragMode = null;
    dragStart = null;
    previewCanvas.classList.remove('is-dragging');
    try {
      previewCanvas.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  previewCanvas.addEventListener('pointerup', endDrag);
  previewCanvas.addEventListener('pointercancel', endDrag);
}

/* ---------- Sync Inputs & Snapshot Restore ---------- */

function syncInputsFromState() {
  $('inputRecipient').value = state.recipient;
  $('inputTitle').value = state.title;
  $('inputMessage').value = state.message;
  $('inputSender').value = state.sender;
  $('inputFooter').value = state.footer;

  $('inputEventDate').value = state.eventDate || '';
  $('inputEventTime').value = state.eventTime || '';
  $('inputEventPlace').value = state.eventPlace || '';

  $('rangeTitleScale').value = String(state.titleScale || 1);
  $('titleScaleValue').textContent = `${Math.round((state.titleScale || 1) * 100)}%`;
  $('toggleTitleUpper').setAttribute('aria-checked', String(Boolean(state.titleUppercase)));

  $('toggleSnow').setAttribute('aria-checked', String(state.snow));
  $('toggleFoley').setAttribute('aria-checked', String(state.foleyEnabled !== false));
  $('toggleMusicOnOpen').setAttribute('aria-checked', String(state.music));
  $('toggleMuteMusicVideo')?.setAttribute('aria-checked', String(Boolean(state.muteMusicDuringVideo)));
  if ($('melodySelect')) $('melodySelect').value = state.melodyId || 'auto';

  $('rangeZoom').value = String(state.photoZoom);
  $('zoomValue').textContent = `${Math.round(state.photoZoom * 100)}%`;

  $('rangeOffsetY').value = String(state.photoOffsetY);
  $('offsetYValue').textContent =
    state.photoOffsetY === 0 ? 'Centro' : `${state.photoOffsetY > 0 ? '+' : ''}${state.photoOffsetY}%`;

  $('rangeBrightness').value = String(state.photoBrightness || 100);
  $('brightnessValue').textContent = `${state.photoBrightness || 100}%`;

  $('rangeContrast').value = String(state.photoContrast || 100);
  $('contrastValue').textContent = `${state.photoContrast || 100}%`;

  updateCharCounters();
}

function updateCharCounters() {
  $('countRecipient').textContent = `${state.recipient.length}/40`;
  $('countTitle').textContent = `${state.title.length}/32`;
  $('countMessage').textContent = `${state.message.length}/240`;
}

function applyStateSnapshot(snapshot) {
  const occId = snapshot.occasionId || state.occasionId || 'cumpleanos';
  Object.assign(state, getDefaultState(occId), snapshot);
  state.stickers = Array.isArray(snapshot.stickers) ? snapshot.stickers.map((s) => ({ ...s })) : [];
  selectedStickerId = null;
  hasCustomText = true;

  loadedPhotos = [];
  if (Array.isArray(snapshot.photos) && snapshot.photos.length) {
    snapshot.photos.slice(0, 3).forEach((p) => addPhotoFromDataUrl(p.dataUrl, p.name));
  } else if (snapshot.photoDataUrl) {
    addPhotoFromDataUrl(snapshot.photoDataUrl, snapshot.photoName);
  } else {
    renderPhotoSlots();
  }

  renderAllControls();
  syncInputsFromState();
  syncOccasionExperience();
  syncSnow();
  scheduleRender();
}

function renderAllControls() {
  renderOccasionPicker();
  renderFormatPicker();
  renderTemplateCategoryBar();
  renderTemplateGrid();
  renderFoilFinishPicker();
  renderBgPatternPicker();
  renderStickerTray();
  renderFontStylePicker();
  renderColorMoodPicker();
  renderVideoScenePicker();
  renderEnvelopeColorPicker();
  renderEnvelopeLinerPicker();
  renderSealColorPicker();
  renderVideoPacePicker();
  renderInstrumentPicker();
  renderEmblemPicker();
  renderPhotoFrameChips();
  renderFilterChips();
  renderPresetChips();
  renderInspirationGallery();
  renderSavedCardsList();
}

/* ---------- Interactive Envelope Overlay ---------- */

function openEnvelopeOverlay(visitorMode = false) {
  isSharedVisitorMode = visitorMode;
  document.body.classList.toggle('is-recipient-mode', visitorMode);

  const occ = getOccasionById(state.occasionId);
  const env = resolveEnvelopeStyle(state);
  const overlay = $('envelopeOverlay');
  const closed = $('envelopeClosed');
  const revealed = $('envelopeRevealed');
  const box = $('envelopeBox');

  box.classList.remove('is-opening');
  box.classList.toggle('is-airmail', Boolean(env.airmail));
  box.style.setProperty('--env-body', env.cssBody);
  box.style.setProperty('--env-flap', env.cssFlap);
  box.style.setProperty('--env-pocket', env.cssPocket);
  box.style.setProperty('--env-border', env.envStroke);
  box.style.setProperty('--seal-bg', `radial-gradient(circle at 35% 30%, ${env.sealTop} 0%, ${env.sealBottom} 100%)`);
  box.style.setProperty('--seal-ink', env.sealInk);

  closed.classList.remove('is-hidden');
  revealed.classList.remove('is-visible');

  $('envelopePretitle').textContent = occ.pretitle;

  const cleanRecipient = (state.recipient || '').trim();
  $('envelopeRecipient').textContent = !cleanRecipient
    ? 'Para ti'
    : /^para\b/i.test(cleanRecipient)
      ? cleanRecipient
      : `Para ${cleanRecipient}`;

  const fromEl = $('envelopeFrom');
  if (state.sender && state.sender.trim()) {
    fromEl.textContent = `Enviada con cariño por ${state.sender.trim()}`;
    fromEl.hidden = false;
  } else {
    fromEl.hidden = true;
  }

  const sealGlyph = EMBLEMS.find((e) => e.id === state.emblemId)?.glyph || '✦';
  $('envelopeSeal').textContent =
    state.emblemId === 'monogram' ? (state.sender || 'L').slice(0, 2).toUpperCase() : sealGlyph;

  $('btnCloseEnvelope').hidden = visitorMode;
  $('btnEnvelopeMusic').hidden = !state.music;
  $('btnCreateOwn').hidden = !visitorMode;

  const tpl = getTemplateById(state.templateId);
  if (tpl.artSrc) {
    preloadArtwork(tpl.artSrc).then(() => {
      renderPostcard(envelopeCanvas, state, getPhotoImages(), { selectedStickerId: null, isExport: true });
      $('envelopePeekImg').src = envelopeCanvas.toDataURL('image/jpeg', 0.84);
    });
  }
  renderPostcard(envelopeCanvas, state, getPhotoImages(), { selectedStickerId: null, isExport: true });
  $('envelopePeekImg').src = envelopeCanvas.toDataURL('image/jpeg', 0.84);

  overlay.classList.add('is-open');

  envelopeSnow.setMode(occ.particleMode);
  if (state.snow) envelopeSnow.start();
  updateMusicButtonsUI();
}

function formatVideoTime(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

function stopTrimPreviewPlayback() {
  if (personalVideoPreviewTimer) {
    clearInterval(personalVideoPreviewTimer);
    personalVideoPreviewTimer = null;
  }
  const vid = $('trimPreviewVideo');
  if (vid && !vid.paused) vid.pause();
  const btn = $('btnPreviewTrim');
  if (btn) btn.textContent = '▶ Probar fragmento';
}

function syncTrimUI() {
  if (!personalVideoBlob || !personalVideoDuration) return;
  const maxDur = Math.min(MAX_PERSONAL_VIDEO_SEC, Math.max(1, personalVideoDuration));
  personalVideoTrimDuration = Math.max(1, Math.min(maxDur, personalVideoTrimDuration));
  const maxStart = Math.max(0, personalVideoDuration - personalVideoTrimDuration);
  personalVideoTrimStart = Math.max(0, Math.min(maxStart, personalVideoTrimStart));

  const startSlider = $('trimStartSlider');
  const durSlider = $('trimDurationSlider');
  if (startSlider) {
    startSlider.max = String(+maxStart.toFixed(1));
    startSlider.value = String(+personalVideoTrimStart.toFixed(1));
    startSlider.disabled = maxStart <= 0.1;
  }
  if (durSlider) {
    durSlider.min = String(Math.min(2, +maxDur.toFixed(1)));
    durSlider.max = String(+maxDur.toFixed(1));
    durSlider.value = String(+personalVideoTrimDuration.toFixed(1));
  }

  const endSec = personalVideoTrimStart + personalVideoTrimDuration;
  const durRounded = Math.round(personalVideoTrimDuration);
  if ($('trimStartLabel')) $('trimStartLabel').textContent = formatVideoTime(personalVideoTrimStart);
  if ($('trimDurationLabel')) $('trimDurationLabel').textContent = `${durRounded} s`;
  if ($('trimSummaryBadge')) {
    $('trimSummaryBadge').textContent = `${formatVideoTime(personalVideoTrimStart)} → ${formatVideoTime(endSec)} · ${durRounded} s`;
  }
  const fill = $('trimRangeHighlight');
  if (fill && personalVideoDuration > 0) {
    const leftPct = (personalVideoTrimStart / personalVideoDuration) * 100;
    const widthPct = Math.min(100 - leftPct, (personalVideoTrimDuration / personalVideoDuration) * 100);
    fill.style.left = `${leftPct.toFixed(2)}%`;
    fill.style.width = `${Math.max(4, widthPct).toFixed(2)}%`;
  }
  const longNotice = $('trimLongNotice');
  if (longNotice) {
    longNotice.hidden = personalVideoDuration <= MAX_PERSONAL_VIDEO_SEC + 0.5;
    if (!longNotice.hidden) {
      longNotice.textContent = `Tu video dura ${formatVideoTime(personalVideoDuration)} — ajusta «Desde» y «Duración» para elegir exactamente los 45 s que saldrán en tu tarjeta.`;
    }
  }
  const hint = $('photoCountHint');
  if (hint) hint.textContent = `Video · ${durRounded} s`;
}

function clearPersonalVideo() {
  stopTrimPreviewPlayback();
  stopCameraRecording(false);
  personalVideoBlob = null;
  personalVideoDuration = 0;
  personalVideoTrimStart = 0;
  personalVideoTrimDuration = 15;
  if (personalVideoUrl) {
    URL.revokeObjectURL(personalVideoUrl);
    personalVideoUrl = null;
  }
  const vid = $('trimPreviewVideo');
  if (vid) {
    vid.pause();
    vid.removeAttribute('src');
    vid.load();
  }
  if ($('videoTrimEditor')) $('videoTrimEditor').hidden = true;
  if ($('videoSourcePicker')) $('videoSourcePicker').hidden = false;
  if ($('videoSourceHint')) $('videoSourceHint').hidden = false;
  renderPhotoSlots();
  scheduleRender();
}

function loadPersonalVideoBlob(blob, label = 'Video cargado') {
  stopTrimPreviewPlayback();
  if (personalVideoUrl) {
    URL.revokeObjectURL(personalVideoUrl);
    personalVideoUrl = null;
  }
  personalVideoBlob = blob;
  personalVideoUrl = URL.createObjectURL(blob);

  const vid = $('trimPreviewVideo');
  if (!vid) return;
  vid.src = personalVideoUrl;
  vid.load();

  const onMetaReady = () => {
    let dur = vid.duration;
    if (!Number.isFinite(dur) || dur <= 0) dur = 15;
    personalVideoDuration = dur;
    personalVideoTrimStart = 0;
    personalVideoTrimDuration = Math.min(MAX_PERSONAL_VIDEO_SEC, Math.max(1, dur));
    if ($('videoTrimEditor')) $('videoTrimEditor').hidden = false;
    if ($('videoSourcePicker')) $('videoSourcePicker').hidden = true;
    if ($('videoSourceHint')) $('videoSourceHint').hidden = true;
    setMediaTab('video');
    syncTrimUI();
    try {
      vid.currentTime = Math.min(0.08, Math.max(0, dur - 0.05));
    } catch {
      // Ignore seek error
    }
    showToast(`${label} (${formatVideoTime(dur)})`, 'success');
  };

  vid.addEventListener('loadedmetadata', onMetaReady, { once: true });
  vid.addEventListener(
    'seeked',
    () => {
      scheduleRender();
    },
    { once: true }
  );
  vid.addEventListener(
    'loadeddata',
    () => {
      scheduleRender();
    },
    { once: true }
  );
}

function togglePreviewTrimmedVideo() {
  const vid = $('trimPreviewVideo');
  const btn = $('btnPreviewTrim');
  if (!vid || !personalVideoBlob) return;

  if (!vid.paused) {
    stopTrimPreviewPlayback();
    return;
  }

  if (musicBox.isPlaying) {
    musicBox.stop();
    updateMusicButtonsUI();
  }

  const endSec = personalVideoTrimStart + personalVideoTrimDuration;
  vid.currentTime = personalVideoTrimStart;
  const p = vid.play();
  if (p && typeof p.catch === 'function') p.catch(() => {});
  if (btn) btn.textContent = '■ Detener fragmento';

  personalVideoPreviewTimer = setInterval(() => {
    scheduleRender();
    if (vid.paused || vid.ended || vid.currentTime >= endSec) {
      stopTrimPreviewPlayback();
      try {
        vid.currentTime = personalVideoTrimStart;
      } catch {
        // Ignore
      }
    }
  }, 80);
}

function stopCameraRecording(saveRecorded = true) {
  if (cameraCountdownTimer) {
    clearInterval(cameraCountdownTimer);
    cameraCountdownTimer = null;
  }
  if (cameraRecordInterval) {
    clearInterval(cameraRecordInterval);
    cameraRecordInterval = null;
  }
  if (cameraRecorder && cameraRecorder.state !== 'inactive') {
    cameraRecorder._shouldSave = saveRecorded;
    try {
      cameraRecorder.stop();
    } catch {
      // Ignore
    }
  } else {
    if (cameraStream) {
      cameraStream.getTracks().forEach((t) => t.stop());
      cameraStream = null;
    }
    if ($('cameraRecorderBox')) $('cameraRecorderBox').hidden = true;
    if (!personalVideoBlob) {
      if ($('videoSourcePicker')) $('videoSourcePicker').hidden = false;
      if ($('videoSourceHint')) $('videoSourceHint').hidden = false;
    }
  }
}

async function startCameraRecording() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') {
    showToast('Tu navegador no permite grabar cámara aquí; usa "Subir video" desde tu dispositivo.');
    return;
  }
  if (musicBox.isPlaying) {
    musicBox.stop();
    updateMusicButtonsUI();
  }

  try {
    cameraStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 720 }, height: { ideal: 720 } },
      audio: true,
    });
  } catch {
    showToast('Permiso de cámara o micrófono denegado — puedes subir un video ya grabado');
    return;
  }

  const box = $('cameraRecorderBox');
  const camVid = $('cameraPreviewVideo');
  const countdownEl = $('cameraCountdown');
  const timerEl = $('cameraTimerBadge');

  if ($('videoSourcePicker')) $('videoSourcePicker').hidden = true;
  if ($('videoSourceHint')) $('videoSourceHint').hidden = true;
  if ($('videoTrimEditor')) $('videoTrimEditor').hidden = true;
  if (box) box.hidden = false;
  if (camVid) {
    camVid.srcObject = cameraStream;
    camVid.play().catch(() => {});
  }

  // Smooth 3-2-1 countdown before recording
  let count = 3;
  if (countdownEl) {
    countdownEl.hidden = false;
    countdownEl.textContent = String(count);
  }
  if (timerEl) timerEl.textContent = 'Prepárate…';

  cameraCountdownTimer = setInterval(() => {
    count -= 1;
    if (count > 0) {
      if (countdownEl) countdownEl.textContent = String(count);
      return;
    }
    clearInterval(cameraCountdownTimer);
    cameraCountdownTimer = null;
    if (countdownEl) countdownEl.hidden = true;

    const mimeCandidates = [
      'video/mp4;codecs=avc1,mp4a.40.2',
      'video/mp4',
      'video/webm;codecs=vp8,opus',
      'video/webm',
    ];
    const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || '';
    const chunks = [];
    const rec = mimeType ? new MediaRecorder(cameraStream, { mimeType }) : new MediaRecorder(cameraStream);
    rec._shouldSave = true;
    cameraRecorder = rec;

    rec.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };
    rec.onstop = () => {
      if (cameraRecordInterval) {
        clearInterval(cameraRecordInterval);
        cameraRecordInterval = null;
      }
      if (cameraStream) {
        cameraStream.getTracks().forEach((t) => t.stop());
        cameraStream = null;
      }
      if (camVid) camVid.srcObject = null;
      if (box) box.hidden = true;
      cameraRecorder = null;

      if (rec._shouldSave && chunks.length) {
        const blob = new Blob(chunks, { type: rec.mimeType || mimeType || 'video/webm' });
        loadPersonalVideoBlob(blob, 'Video grabado');
      } else if (!personalVideoBlob) {
        if ($('videoSourcePicker')) $('videoSourcePicker').hidden = false;
        if ($('videoSourceHint')) $('videoSourceHint').hidden = false;
      }
    };

    let elapsed = 0;
    if (timerEl) timerEl.textContent = `● 0:00 / 0:${MAX_PERSONAL_VIDEO_SEC}`;
    rec.start(250);

    cameraRecordInterval = setInterval(() => {
      elapsed += 1;
      if (timerEl) timerEl.textContent = `● ${formatVideoTime(elapsed)} / 0:${MAX_PERSONAL_VIDEO_SEC}`;
      if (elapsed >= MAX_PERSONAL_VIDEO_SEC) {
        stopCameraRecording(true);
      }
    }, 1000);
  }, 1000);
}

function triggerEnvelopeReveal() {
  const box = $('envelopeBox');
  if (box.classList.contains('is-opening')) return;
  box.classList.add('is-opening');

  if (state.music) {
    musicBox.start(getActiveMelodyId(), state.instrumentId);
    updateMusicButtonsUI();
  }

  setTimeout(() => {
    $('envelopeClosed').classList.add('is-hidden');
    $('envelopeRevealed').classList.add('is-visible');
    renderPostcard(envelopeCanvas, state, getPhotoImages(), { selectedStickerId: null });
  }, 820);
}

function closeEnvelopeOverlay() {
  $('envelopeOverlay').classList.remove('is-open');
  document.body.classList.remove('is-recipient-mode');
  envelopeSnow.stop();
  musicBox.stop();
  updateMusicButtonsUI();
  if (isSharedVisitorMode) {
    isSharedVisitorMode = false;
    history.replaceState(null, '', window.location.pathname);
  }
}

/* ---------- Video Export Modal (4 Scenes + Voice + Foley) ---------- */

function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function revokeLastVideoUrl() {
  if (lastVideoResult && lastVideoResult.objectUrl) {
    URL.revokeObjectURL(lastVideoResult.objectUrl);
  }
  lastVideoResult = null;
}

function closeVideoModal() {
  if (videoAbortController) {
    videoAbortController.abort();
    videoAbortController = null;
  }
  const player = $('videoResultPlayer');
  if (player) {
    player.pause();
    player.currentTime = 0;
  }
  $('videoModal').classList.remove('is-open');
}

async function startVideoExport() {
  if (!isVideoExportSupported()) {
    showToast('Tu navegador no soporta grabación de video local. Prueba en Chrome, Edge o Safari.');
    return;
  }

  if (musicBox.isPlaying) {
    musicBox.stop();
    updateMusicButtonsUI();
  }

  // Create & unlock AudioContext synchronously inside user click gesture (critical for Safari/iOS)
  const needsAudio =
    Boolean(state.music) || state.foleyEnabled !== false || Boolean(voiceArrayBuffer) || Boolean(personalVideoBlob);
  const exportAudioCtx = needsAudio ? createAudioContextUnlocked() : null;
  stopTrimPreviewPlayback();

  // Ensure illustrated artwork is fully decoded before rendering frame 0 of the video
  const activeTpl = getTemplateById(state.templateId);
  if (activeTpl.artSrc) {
    await preloadArtwork(activeTpl.artSrc);
  }

  // Render clean card without dashed sticker selection halo or empty-photo helper text
  const prevSelected = selectedStickerId;
  selectedStickerId = null;
  renderPostcard(previewCanvas, state, getPhotoImages(), { selectedStickerId: null, isExport: true });
  selectedStickerId = prevSelected;

  revokeLastVideoUrl();

  const pace = getVideoPaceById(state.videoPaceId);
  const sceneName = VIDEO_SCENES.find((s) => s.id === state.videoSceneId)?.label || 'Sobre Deluxe';
  const renderCanvas = $('videoRenderCanvas');
  const player = $('videoResultPlayer');
  const progressWrap = $('videoProgressWrap');
  const progressStage = $('videoProgressStage');
  const progressPct = $('videoProgressPct');
  const progressBar = $('videoProgressBar');
  const doneActions = $('videoDoneActions');
  const nativeShareBtn = $('btnShareVideoNative');

  $('videoModalTitle').textContent = `Grabando · ${sceneName}`;
  $('videoModalSubtitle').textContent = `Renderizando escena cinematográfica, brillo foil y audio (${pace.sub})...`;

  renderCanvas.hidden = false;
  player.hidden = true;
  player.pause();
  player.removeAttribute('src');
  player.load();

  progressWrap.hidden = false;
  progressStage.textContent = 'Preparando escena cinematográfica...';
  progressPct.textContent = '0%';
  progressBar.style.transform = 'scaleX(0)';

  $('btnCancelVideo').textContent = 'Cancelar';
  doneActions.hidden = true;
  nativeShareBtn.hidden = true;

  $('videoModal').classList.add('is-open');
  videoAbortController = new AbortController();

  try {
    const result = await exportEnvelopeVideo({
      postcardCanvas: previewCanvas,
      previewCanvas: renderCanvas,
      state,
      voiceArrayBuffer,
      personalVideo: personalVideoBlob
        ? {
            blob: personalVideoBlob,
            trimStart: personalVideoTrimStart,
            trimDuration: personalVideoTrimDuration,
            muteMusicDuringVideo: Boolean(state.muteMusicDuringVideo),
          }
        : null,
      onVideoFrame: personalVideoBlob
        ? (vidEl) => {
            renderPostcard(previewCanvas, state, [vidEl], { selectedStickerId: null, isExport: true });
          }
        : null,
      audioContext: exportAudioCtx,
      signal: videoAbortController.signal,
      onProgress: (pct, stageText) => {
        progressStage.textContent = stageText;
        progressPct.textContent = `${pct}%`;
        progressBar.style.transform = `scaleX(${Math.max(0, Math.min(1, pct / 100))})`;
      },
    });

    videoAbortController = null;

    const objectUrl = URL.createObjectURL(result.blob);
    lastVideoResult = { ...result, objectUrl };

    renderCanvas.hidden = true;
    progressWrap.hidden = true;
    player.src = objectUrl;
    player.hidden = false;

    $('videoModalTitle').textContent = '¡Video cinematográfico listo!';
    $('videoModalSubtitle').textContent = result.isMp4
      ? 'Descargado en MP4. Ya puedes enviarlo directo como video o Estado de WhatsApp.'
      : 'Descargado en WebM. Ya puedes compartirlo directo desde tu dispositivo.';

    $('btnCancelVideo').textContent = 'Cerrar';
    doneActions.hidden = false;

    if (typeof navigator !== 'undefined' && typeof navigator.canShare === 'function') {
      try {
        const testFile = new File([result.blob], result.filename, { type: result.mimeType });
        nativeShareBtn.hidden = !navigator.canShare({ files: [testFile] });
      } catch {
        nativeShareBtn.hidden = true;
      }
    }

    triggerBlobDownload(result.blob, result.filename);
    showToast(`Video "${result.filename}" descargado`, 'success');
  } catch (err) {
    videoAbortController = null;
    if (err && err.name === 'AbortError') {
      showToast('Generación de video cancelada');
    } else {
      showToast(err?.message || 'No se pudo generar el video en este navegador');
    }
    $('videoModal').classList.remove('is-open');
  }
}

function updateMusicButtonsUI() {
  const playing = musicBox.isPlaying;
  $('musicBtnLabel').textContent = playing ? 'Silenciar' : 'Música';
  $('envelopeMusicLabel').textContent = playing ? 'Silenciar' : 'Activar música';
  $('btnMusicToggle')?.classList.toggle('is-playing', playing);
  $('btnEnvelopeMusic')?.classList.toggle('is-playing', playing);
  const studioBtn = $('btnStudioMusicTest');
  if (studioBtn) {
    studioBtn.textContent = playing ? '■ Detener melodía' : '♫ Escuchar melodía';
    studioBtn.classList.toggle('is-playing', playing);
  }
}

musicBox.onChange = () => updateMusicButtonsUI();

/* ---------- Event Listeners ---------- */

function wireEvents() {
  // Topbar Boutique Navigation & Theme Toggle
  $('btnGoCatalog').addEventListener('click', () => switchView('catalog'));
  $('btnViewCatalog').addEventListener('click', () => switchView('catalog'));
  $('btnViewStudio').addEventListener('click', () => switchView('studio'));
  $('btnBackToCatalog').addEventListener('click', () => switchView('catalog'));
  $('btnThemeToggle').addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    applyTheme(next);
  });

  // Saved Cards Modal
  $('btnOpenSaved').addEventListener('click', () => {
    renderSavedCardsList();
    $('savedModal').classList.add('is-open');
  });
  $('btnCloseSaved').addEventListener('click', () => $('savedModal').classList.remove('is-open'));
  $('savedModal').addEventListener('click', (e) => {
    if (e.target === $('savedModal')) $('savedModal').classList.remove('is-open');
  });

  // Sidebar Guided Step Tabs
  document.querySelectorAll('.tab-btn').forEach((tab) => {
    tab.addEventListener('click', () => activateStudioTab(tab.dataset.tab));
  });

  // Catalog Quick Search
  const searchInput = $('catalogSearchInput');
  const clearSearchBtn = $('btnClearSearch');
  if (searchInput) {
    searchInput.addEventListener('input', () => {
      catalogSearchQuery = searchInput.value;
      if (clearSearchBtn) clearSearchBtn.hidden = !catalogSearchQuery.trim();
      renderBoutiqueGrid();
    });
    searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && searchInput.value) {
        searchInput.value = '';
        catalogSearchQuery = '';
        if (clearSearchBtn) clearSearchBtn.hidden = true;
        renderBoutiqueGrid();
      }
    });
  }
  if (clearSearchBtn) {
    clearSearchBtn.addEventListener('click', () => {
      if (searchInput) {
        searchInput.value = '';
        searchInput.focus();
      }
      catalogSearchQuery = '';
      clearSearchBtn.hidden = true;
      renderBoutiqueGrid();
    });
  }

  // Inspiration Gallery Modal
  $('btnOpenInspiration').addEventListener('click', () => $('inspirationModal').classList.add('is-open'));
  $('btnCloseInspiration').addEventListener('click', () => $('inspirationModal').classList.remove('is-open'));
  $('inspirationModal').addEventListener('click', (e) => {
    if (e.target === $('inspirationModal')) $('inspirationModal').classList.remove('is-open');
  });

  // Floating Sticker Inspector Actions
  $('btnStickerSmaller').addEventListener('click', () => {
    const st = state.stickers.find((s) => s.id === selectedStickerId);
    if (!st) return;
    st.scale = Math.max(0.55, +(st.scale - 0.15).toFixed(2));
    scheduleRender();
  });

  $('btnStickerLarger').addEventListener('click', () => {
    const st = state.stickers.find((s) => s.id === selectedStickerId);
    if (!st) return;
    st.scale = Math.min(1.85, +(st.scale + 0.15).toFixed(2));
    scheduleRender();
  });

  $('btnStickerRotate').addEventListener('click', () => {
    const st = state.stickers.find((s) => s.id === selectedStickerId);
    if (!st) return;
    st.rot = (st.rot || 0) + Math.PI / 12;
    scheduleRender();
  });

  $('btnStickerDelete').addEventListener('click', () => {
    state.stickers = state.stickers.filter((s) => s.id !== selectedStickerId);
    selectedStickerId = null;
    scheduleRender();
    showToast('Sticker eliminado');
  });

  $('btnStickerDone').addEventListener('click', () => {
    selectedStickerId = null;
    scheduleRender();
  });

  // Inspire Me button
  $('btnInspireMe').addEventListener('click', () => {
    const occ = getOccasionById(state.occasionId);
    const allPresets = Object.values(occ.presets).flatMap((g) => g.items.map((item) => ({ item, label: g.label })));
    if (!allPresets.length) return;
    const key = `inspire:${occ.id}`;
    const idx = presetCycleIndex[key] || 0;
    const pick = allPresets[idx % allPresets.length];
    presetCycleIndex[key] = idx + 1;
    applyPresetObject(pick.item, pick.label);
  });

  // Text & Event Inputs
  const bindInput = (id, key, markCustom = false) => {
    $(id).addEventListener('input', (e) => {
      state[key] = e.target.value;
      if (markCustom) hasCustomText = true;
      updateCharCounters();
      scheduleRender();
    });
  };
  bindInput('inputRecipient', 'recipient');
  bindInput('inputTitle', 'title', true);
  bindInput('inputMessage', 'message', true);
  bindInput('inputSender', 'sender');
  bindInput('inputFooter', 'footer');
  bindInput('inputEventDate', 'eventDate');
  bindInput('inputEventTime', 'eventTime');
  bindInput('inputEventPlace', 'eventPlace');

  $('rangeTitleScale').addEventListener('input', (e) => {
    state.titleScale = parseFloat(e.target.value);
    $('titleScaleValue').textContent = `${Math.round(state.titleScale * 100)}%`;
    scheduleRender();
  });

  $('toggleTitleUpper').addEventListener('click', () => {
    state.titleUppercase = !state.titleUppercase;
    $('toggleTitleUpper').setAttribute('aria-checked', String(state.titleUppercase));
    scheduleRender();
  });

  // Switches
  $('toggleSnow').addEventListener('click', () => {
    state.snow = !state.snow;
    $('toggleSnow').setAttribute('aria-checked', String(state.snow));
    syncSnow();
  });

  $('toggleFoley').addEventListener('click', () => {
    state.foleyEnabled = !state.foleyEnabled;
    $('toggleFoley').setAttribute('aria-checked', String(state.foleyEnabled));
  });

  $('toggleMusicOnOpen').addEventListener('click', () => {
    state.music = !state.music;
    $('toggleMusicOnOpen').setAttribute('aria-checked', String(state.music));
  });

  // Voice Note & Audio Upload
  $('btnRecordVoice').addEventListener('click', toggleVoiceRecording);
  $('btnUploadAudio').addEventListener('click', () => $('audioUploadInput').click());
  $('audioUploadInput').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await setVoiceBlob(file, `Audio: ${file.name}`);
    $('audioUploadInput').value = '';
    showToast('Audio cargado para tu video', 'success');
  });
  $('btnClearVoice').addEventListener('click', () => {
    clearVoiceNote();
    showToast('Audio personal quitado');
  });

  // Melody Selector
  $('melodySelect')?.addEventListener('change', (e) => {
    state.melodyId = e.target.value || 'auto';
    syncOccasionExperience();
    showToast(`Melodía: ${getActiveMelodyLabel()}`);
  });

  // Music Controls
  const toggleMusicHandler = () => {
    const playing = musicBox.toggle(getActiveMelodyId(), state.instrumentId);
    updateMusicButtonsUI();
    const instName = INSTRUMENTS.find((i) => i.id === state.instrumentId)?.label || 'Caja de Música';
    showToast(playing ? `Reproduciendo ${getActiveMelodyLabel()} (${instName})` : 'Música silenciada');
  };
  $('btnMusicToggle').addEventListener('click', toggleMusicHandler);
  $('btnEnvelopeMusic').addEventListener('click', toggleMusicHandler);
  $('btnStudioMusicTest')?.addEventListener('click', toggleMusicHandler);

  // Photo vs Video (45s) Mode Tabs & Trimmer Controls
  $('btnMediaModePhoto')?.addEventListener('click', () => setMediaTab('photo'));
  $('btnMediaModeVideo')?.addEventListener('click', () => setMediaTab('video'));
  $('btnStartCameraRec')?.addEventListener('click', startCameraRecording);
  $('btnStopCameraRec')?.addEventListener('click', () => stopCameraRecording(true));
  $('btnCancelCameraRec')?.addEventListener('click', () => stopCameraRecording(false));
  $('btnUploadPersonalVideo')?.addEventListener('click', () => $('personalVideoInput')?.click());
  $('personalVideoInput')?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('video/')) {
      showToast('Selecciona un archivo de video (MP4, MOV o WebM)');
      return;
    }
    loadPersonalVideoBlob(file, `Video: ${file.name}`);
    e.target.value = '';
  });

  $('trimPreviewVideo')?.addEventListener('seeked', () => scheduleRender());

  $('trimStartSlider')?.addEventListener('input', (e) => {
    stopTrimPreviewPlayback();
    personalVideoTrimStart = parseFloat(e.target.value) || 0;
    syncTrimUI();
    const vid = $('trimPreviewVideo');
    if (vid && Number.isFinite(personalVideoTrimStart)) {
      try {
        vid.currentTime = personalVideoTrimStart;
      } catch {
        // Ignore
      }
    }
  });

  $('trimDurationSlider')?.addEventListener('input', (e) => {
    stopTrimPreviewPlayback();
    personalVideoTrimDuration = parseFloat(e.target.value) || 15;
    syncTrimUI();
  });

  $('btnPreviewTrim')?.addEventListener('click', togglePreviewTrimmedVideo);
  $('btnRemovePersonalVideo')?.addEventListener('click', () => {
    clearPersonalVideo();
    showToast('Video quitado de la tarjeta');
  });
  $('toggleMuteMusicVideo')?.addEventListener('click', () => {
    state.muteMusicDuringVideo = !state.muteMusicDuringVideo;
    $('toggleMuteMusicVideo').setAttribute('aria-checked', String(state.muteMusicDuringVideo));
  });

  // Multi-Photo Upload & Drag-and-Drop
  const dropzone = $('photoDropzone');
  const photoInput = $('photoInput');

  dropzone.addEventListener('click', () => photoInput.click());
  dropzone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      photoInput.click();
    }
  });

  photoInput.addEventListener('change', (e) => {
    if (e.target.files && e.target.files.length) {
      handlePhotoFiles(e.target.files);
      photoInput.value = '';
    }
  });

  ['dragenter', 'dragover'].forEach((ev) => {
    dropzone.addEventListener(ev, (e) => {
      e.preventDefault();
      dropzone.classList.add('is-dragover');
    });
  });

  ['dragleave', 'drop'].forEach((ev) => {
    dropzone.addEventListener(ev, (e) => {
      e.preventDefault();
      dropzone.classList.remove('is-dragover');
    });
  });

  dropzone.addEventListener('drop', (e) => {
    if (e.dataTransfer?.files?.length) handlePhotoFiles(e.dataTransfer.files);
  });

  $('rangeZoom').addEventListener('input', (e) => {
    state.photoZoom = parseFloat(e.target.value);
    $('zoomValue').textContent = `${Math.round(state.photoZoom * 100)}%`;
    scheduleRender();
  });

  $('rangeOffsetY').addEventListener('input', (e) => {
    state.photoOffsetY = parseInt(e.target.value, 10);
    $('offsetYValue').textContent =
      state.photoOffsetY === 0 ? 'Centro' : `${state.photoOffsetY > 0 ? '+' : ''}${state.photoOffsetY}%`;
    scheduleRender();
  });

  $('rangeBrightness').addEventListener('input', (e) => {
    state.photoBrightness = parseInt(e.target.value, 10);
    $('brightnessValue').textContent = `${state.photoBrightness}%`;
    scheduleRender();
  });

  $('rangeContrast').addEventListener('input', (e) => {
    state.photoContrast = parseInt(e.target.value, 10);
    $('contrastValue').textContent = `${state.photoContrast}%`;
    scheduleRender();
  });

  // Save Draft
  $('btnSaveDraft').addEventListener('click', () => {
    const res = saveCardSnapshot(state);
    renderSavedCardsList();
    if (!res.ok) {
      showToast('No se pudo guardar en este navegador');
    } else if (res.omittedLargePhoto) {
      showToast('Tarjeta guardada (fotos pesadas omitidas en el borrador)', 'success');
    } else {
      showToast('Guardada en "Archivo"', 'success');
    }
  });

  // Primary CTA: Export Cinematic Video (+ Step 3 & live preview buttons)
  $('btnExportVideo').addEventListener('click', startVideoExport);
  $('btnExportVideoStep3').addEventListener('click', startVideoExport);
  $('btnPreviewSceneLive').addEventListener('click', startVideoExport);
  $('btnCloseVideoModal').addEventListener('click', closeVideoModal);
  $('btnCancelVideo').addEventListener('click', closeVideoModal);
  $('videoModal').addEventListener('click', (e) => {
    if (e.target === $('videoModal')) closeVideoModal();
  });

  $('btnTestEnvelopeStep3')?.addEventListener('click', () => openEnvelopeOverlay(false));
  $('btnTestEnvelopeQuick')?.addEventListener('click', () => openEnvelopeOverlay(false));

  $('btnDownloadVideoAgain').addEventListener('click', () => {
    if (!lastVideoResult) return;
    triggerBlobDownload(lastVideoResult.blob, lastVideoResult.filename);
    showToast(`Descargando "${lastVideoResult.filename}"`, 'success');
  });

  $('btnShareVideoNative').addEventListener('click', async () => {
    if (!lastVideoResult) return;
    try {
      const file = new File([lastVideoResult.blob], lastVideoResult.filename, {
        type: lastVideoResult.mimeType,
      });
      await navigator.share({
        files: [file],
        title: state.title || 'Lumié',
        text: buildWhatsAppText(state),
      });
      showToast('Video compartido', 'success');
    } catch (err) {
      if (err && err.name !== 'AbortError') {
        showToast('No se pudo abrir el menú compartir; usa "Descargar video"');
      }
    }
  });

  // Secondary PNG Download / Mobile Share
  const canUseMobileFileShare =
    typeof navigator !== 'undefined' &&
    typeof navigator.canShare === 'function' &&
    /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);

  const handleDownloadPng = async () => {
    const tpl = getTemplateById(state.templateId);
    if (tpl.artSrc) await preloadArtwork(tpl.artSrc);
    renderPostcard(previewCanvas, state, getPhotoImages(), { selectedStickerId: null, isExport: true });
    const result = canUseMobileFileShare
      ? await sharePostcardNativeOrDownload(previewCanvas, state)
      : (await downloadPostcardPng(previewCanvas, state))
        ? { mode: 'downloaded' }
        : { mode: 'error' };

    scheduleRender();
    if (result.mode === 'shared') showToast('Tarjeta compartida', 'success');
    else if (result.mode === 'downloaded') showToast('PNG en alta definición descargado', 'success');
  };

  $('btnSharePrimary').addEventListener('click', handleDownloadPng);
  $('btnSharePrimaryQuick').addEventListener('click', handleDownloadPng);

  // Copy WhatsApp Text
  $('btnCopyWhatsAppText').addEventListener('click', async () => {
    const text = buildWhatsAppText(state);
    try {
      await navigator.clipboard.writeText(text);
      showToast('Texto copiado para pegar en WhatsApp', 'success');
    } catch {
      showToast('No se pudo copiar automáticamente');
    }
  });

  // Envelope Overlay / Scene Preview Button
  $('btnPreviewEnvelope').addEventListener('click', () => {
    if (state.videoSceneId && state.videoSceneId !== 'envelope') {
      startVideoExport();
    } else {
      openEnvelopeOverlay(false);
    }
  });
  $('btnCloseEnvelope').addEventListener('click', closeEnvelopeOverlay);
  $('btnCreateOwn').addEventListener('click', closeEnvelopeOverlay);

  $('envelopeBox').addEventListener('click', triggerEnvelopeReveal);
  $('envelopeBox').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      triggerEnvelopeReveal();
    }
  });

  $('btnReplayEnvelope').addEventListener('click', () => {
    musicBox.stop();
    updateMusicButtonsUI();
    $('envelopeBox').classList.remove('is-opening');
    $('envelopeRevealed').classList.remove('is-visible');
    $('envelopeClosed').classList.remove('is-hidden');
  });

  $('btnEnvelopeDownload').addEventListener('click', async () => {
    renderPostcard(envelopeCanvas, state, getPhotoImages(), { selectedStickerId: null });
    await downloadPostcardPng(envelopeCanvas, state);
    showToast('Tarjeta descargada en PNG', 'success');
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if ($('savedModal').classList.contains('is-open')) {
        $('savedModal').classList.remove('is-open');
      } else if ($('inspirationModal').classList.contains('is-open')) {
        $('inspirationModal').classList.remove('is-open');
      } else if ($('videoModal').classList.contains('is-open')) {
        closeVideoModal();
      } else if ($('envelopeOverlay').classList.contains('is-open') && !isSharedVisitorMode) {
        closeEnvelopeOverlay();
      }
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && musicBox.isPlaying) {
      musicBox.stop();
      updateMusicButtonsUI();
    }
  });
  window.addEventListener('pagehide', () => {
    musicBox.stop();
  });

  wireDirectCanvasInteraction();
}

/* ---------- PWA & Version Status ---------- */

function registerPwaAndVersion() {
  if ('serviceWorker' in navigator && window.location.protocol !== 'file:') {
    let refreshing = false;
    const hadController = Boolean(navigator.serviceWorker.controller);

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || refreshing) return;
      // Avoid interrupting an active card edit, video recording, or export
      if (activeView === 'catalog' && !videoAbortController && !cameraRecorder) {
        refreshing = true;
        window.location.reload();
      } else {
        showToast('Nueva versión de Lumié lista — recarga cuando termines tu tarjeta', 'success');
      }
    });

    navigator.serviceWorker
      .register('./sw.js', { scope: './', updateViaCache: 'none' })
      .then((reg) => {
        document.addEventListener('visibilitychange', () => {
          if (!document.hidden) reg.update().catch(() => {});
        });
      })
      .catch(() => {});
  }

  fetch('./version.json', { cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : null))
    .then((info) => {
      if (info && info.version) {
        $('versionLabel').textContent = `v${info.version}`;
      }
    })
    .catch(() => {});
}

/* ---------- Bootstrap ---------- */

function init() {
  initTheme();

  const sharedState = parseShareUrl();
  if (sharedState) {
    Object.assign(state, sharedState);
  }

  renderCatalogOccasionBar();
  renderCatalogCategoryBar();
  renderBoutiqueGrid();
  renderAllControls();
  syncInputsFromState();
  syncOccasionExperience();
  wireEvents();
  registerPwaAndVersion();

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => scheduleRender());
  }

  if (sharedState) {
    switchView('studio', 'text');
    openEnvelopeOverlay(true);
  } else {
    switchView('catalog');
  }
}

init();
