import { api } from './api.js';
import { i18n, SUPPORTED_LOCALES, escHtml } from './i18n.js';
import { audio, toasts } from './audio_toast.js';
import { QuickScanController } from './quickscan.js';
import { renderDashboard } from './view_dashboard.js';
import { renderCatalog, openItemModal, openItemDrawer } from './view_catalog.js';
import { renderLocations } from './view_locations.js';
import { renderLedger } from './view_ledger.js';
import { renderWorkflows } from './view_workflows.js';
import { renderLabels } from './view_labels.js';
import { renderCSV } from './view_csv.js';
import { renderSystem, openLANJoinModal, openOperatorSwitchModal } from './view_system.js';

const VIEW_RENDERERS = {
  dashboard: renderDashboard,
  catalog: renderCatalog,
  locations: renderLocations,
  ledger: renderLedger,
  workflows: renderWorkflows,
  labels: renderLabels,
  csv: renderCSV,
  system: renderSystem,
};

const appContext = {
  currentView: localStorage.getItem('kratel_view') || 'dashboard',
  theme: localStorage.getItem('kratel_theme') || 'dark',
  settings: { currency: 'USD', default_unit: 'pcs', label_layout: 'thermal_50x25', audio_enabled: true },
  network: { lan_mode: false },
  locations: [],
  suppliers: [],
  quickScan: null,

  async navigate(view) {
    if (!VIEW_RENDERERS[view]) view = 'dashboard';
    this.currentView = view;
    localStorage.setItem('kratel_view', view);
    document.querySelectorAll('.nav-tab[data-view]').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-view') === view);
    });
    await this.renderCurrentView();
  },

  async renderCurrentView() {
    const root = document.getElementById('view-root');
    const renderer = VIEW_RENDERERS[this.currentView] || renderDashboard;
    try {
      await renderer(root, this);
    } catch (err) {
      root.innerHTML = `<div class="panel panel-body"><strong style="color:var(--color-out);">Error:</strong> ${escHtml(err.message)}</div>`;
    }
  },

  async refreshAll() {
    const [locRes, supRes, cfgRes, sysRes] = await Promise.all([
      api.listLocations().catch(() => ({ locations: [] })),
      api.listSuppliers().catch(() => ({ suppliers: [] })),
      api.getSettings().catch(() => this.settings),
      api.systemInfo().catch(() => ({ network: this.network })),
    ]);

    this.locations = locRes.locations || [];
    this.suppliers = supRes.suppliers || [];
    this.settings = cfgRes || this.settings;
    this.network = sysRes.network || this.network;

    i18n.setCurrency(this.settings.currency);
    if (this.quickScan) {
      this.quickScan.updateLocations(this.locations);
    }
    this.syncHeader();
    await this.renderCurrentView();
  },

  syncHeader() {
    const shopEl = document.getElementById('topbar-shop-name');
    if (shopEl && this.settings.shop_name) {
      shopEl.textContent = this.settings.shop_name;
    }
    const opEl = document.getElementById('topbar-operator-label');
    if (opEl) {
      opEl.textContent = api.operator;
    }
    const statusDot = document.getElementById('topbar-status-dot');
    const statusLbl = document.getElementById('topbar-status-label');
    if (statusDot && statusLbl) {
      statusDot.classList.toggle('lan', Boolean(this.network.lan_mode));
      statusLbl.textContent = this.network.lan_mode ? i18n.t('app.lanBadge') : i18n.t('app.offlineBadge');
    }
    const themeBtn = document.getElementById('theme-toggle-btn');
    if (themeBtn) {
      themeBtn.textContent = this.theme === 'dark' ? `☀ ${i18n.t('app.themeLight')}` : `☾ ${i18n.t('app.themeDark')}`;
    }
  },

  openItemDrawer(itemId) {
    return openItemDrawer(this, itemId);
  },

  openDrawer(title, bodyHtml, onMount) {
    const backdrop = document.getElementById('app-drawer-backdrop');
    document.getElementById('app-drawer-title').textContent = title;
    const body = document.getElementById('app-drawer-body');
    body.innerHTML = bodyHtml;
    backdrop.classList.remove('hidden');
    if (typeof onMount === 'function') {
      onMount(backdrop);
    }
  },

  closeDrawer() {
    document.getElementById('app-drawer-backdrop').classList.add('hidden');
  },

  openModal(title, bodyHtml, onMount) {
    const backdrop = document.getElementById('app-modal-backdrop');
    document.getElementById('app-modal-title').textContent = title;
    const body = document.getElementById('app-modal-body');
    body.innerHTML = bodyHtml;
    backdrop.classList.remove('hidden');
    if (typeof onMount === 'function') {
      onMount(backdrop);
    }
  },

  closeModal() {
    document.getElementById('app-modal-backdrop').classList.add('hidden');
  },
};

function applyTheme(theme) {
  appContext.theme = theme === 'light' ? 'light' : 'dark';
  localStorage.setItem('kratel_theme', appContext.theme);
  document.documentElement.setAttribute('data-theme', appContext.theme);
  appContext.syncHeader();
}

async function bootstrap() {
  applyTheme(appContext.theme);

  const [cfg, sysInfo, locRes, supRes] = await Promise.all([
    api.getSettings().catch(() => appContext.settings),
    api.systemInfo().catch(() => ({ network: {} })),
    api.listLocations().catch(() => ({ locations: [] })),
    api.listSuppliers().catch(() => ({ suppliers: [] })),
  ]);

  appContext.settings = cfg;
  appContext.network = sysInfo.network || {};
  appContext.locations = locRes.locations || [];
  appContext.suppliers = supRes.suppliers || [];

  const savedLocale = localStorage.getItem('kratel_locale') || cfg.locale || 'en';
  await i18n.init(savedLocale);
  i18n.setCurrency(cfg.currency);

  if (localStorage.getItem('kratel_audio') === null && typeof cfg.audio_enabled === 'boolean') {
    audio.setEnabled(cfg.audio_enabled);
  }

  // Populate language switcher with all 7 built-in locales
  const locSel = document.getElementById('locale-select');
  locSel.innerHTML = SUPPORTED_LOCALES
    .map((l) => `<option value="${l.code}" ${l.code === i18n.locale ? 'selected' : ''}>${escHtml(l.label)}</option>`)
    .join('');

  locSel.addEventListener('change', async (e) => {
    await i18n.setLocale(e.target.value);
    appContext.quickScan.syncAudioButton();
    appContext.syncHeader();
    await appContext.renderCurrentView();
  });

  document.getElementById('theme-toggle-btn').addEventListener('click', () => {
    applyTheme(appContext.theme === 'dark' ? 'light' : 'dark');
  });
  document.getElementById('refresh-btn').addEventListener('click', () => appContext.refreshAll());
  document.getElementById('topbar-status-btn').addEventListener('click', () => openLANJoinModal(appContext));
  document.getElementById('topbar-operator-btn').addEventListener('click', () => openOperatorSwitchModal(appContext));

  // Drawer & Modal close wiring
  document.getElementById('app-drawer-close').addEventListener('click', () => appContext.closeDrawer());
  document.getElementById('app-drawer-backdrop').addEventListener('click', (e) => {
    if (e.target.id === 'app-drawer-backdrop') appContext.closeDrawer();
  });
  document.getElementById('app-modal-close').addEventListener('click', () => appContext.closeModal());
  document.getElementById('app-modal-backdrop').addEventListener('click', (e) => {
    if (e.target.id === 'app-modal-backdrop') appContext.closeModal();
  });

  // Navigation rail click handlers
  document.querySelectorAll('.nav-tab[data-view]').forEach((btn) => {
    btn.addEventListener('click', () => appContext.navigate(btn.getAttribute('data-view')));
  });

  // Initialize Persistent Global Quick-Scan Bar
  appContext.quickScan = new QuickScanController({
    onDataChanged: () => appContext.refreshAll(),
    onOpenItem: (id) => appContext.openItemDrawer(id),
    onOpenNewItemModal: (prefill) => openItemModal(appContext, prefill),
    openModal: (t, h, m) => appContext.openModal(t, h, m),
    closeModal: () => appContext.closeModal(),
  });
  appContext.quickScan.init();
  appContext.quickScan.updateLocations(appContext.locations);

  // Global keyboard shortcuts (Escape, Ctrl+Z undo, Alt+View)
  document.addEventListener('keydown', async (e) => {
    if (e.key === 'Escape') {
      appContext.closeModal();
      appContext.closeDrawer();
      return;
    }
    const target = e.target;
    const inInput = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !inInput) {
      e.preventDefault();
      await toasts.triggerLastUndo();
    }
  });

  appContext.syncHeader();
  await appContext.navigate(appContext.currentView);
}

bootstrap();
