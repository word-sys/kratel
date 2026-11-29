export const SUPPORTED_LOCALES = [
  { code: 'en', label: 'English', intl: 'en-US' },
  { code: 'tr', label: 'Türkçe', intl: 'tr-TR' },
  { code: 'es', label: 'Español', intl: 'es-ES' },
  { code: 'de', label: 'Deutsch', intl: 'de-DE' },
  { code: 'zh', label: '简体中文', intl: 'zh-CN' },
  { code: 'fr', label: 'Français', intl: 'fr-FR' },
  { code: 'it', label: 'Italiano', intl: 'it-IT' },
];

class I18nManager {
  constructor() {
    this.locale = localStorage.getItem('kratel_locale') || 'en';
    this.cache = new Map();
    this.dict = {};
    this.fallback = {};
    this.currency = 'USD';
  }

  setCurrency(currency) {
    this.currency = (currency || '').trim();
  }

  intlLocale() {
    const found = SUPPORTED_LOCALES.find((l) => l.code === this.locale);
    return found ? found.intl : 'en-US';
  }

  async init(initialLocale) {
    if (initialLocale && SUPPORTED_LOCALES.some((l) => l.code === initialLocale)) {
      this.locale = initialLocale;
    }
    this.fallback = await this.fetchLocale('en');
    await this.setLocale(this.locale);
  }

  async fetchLocale(code) {
    if (this.cache.has(code)) {
      return this.cache.get(code);
    }
    try {
      const res = await fetch(`/locales/${code}.json`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      this.cache.set(code, json);
      return json;
    } catch (_) {
      return {};
    }
  }

  async setLocale(code) {
    const valid = SUPPORTED_LOCALES.some((l) => l.code === code) ? code : 'en';
    this.locale = valid;
    localStorage.setItem('kratel_locale', valid);
    this.dict = valid === 'en' ? this.fallback : await this.fetchLocale(valid);

    document.documentElement.lang = valid;
    document.documentElement.dir = 'ltr';
    this.applyDOM(document);
  }

  t(key, defaultText = '') {
    if (Object.prototype.hasOwnProperty.call(this.dict, key)) {
      return this.dict[key];
    }
    if (Object.prototype.hasOwnProperty.call(this.fallback, key)) {
      return this.fallback[key];
    }
    return defaultText || key;
  }

  applyDOM(root = document) {
    root.querySelectorAll('[data-i18n]').forEach((el) => {
      const k = el.getAttribute('data-i18n');
      if (k) el.textContent = this.t(k, el.textContent);
    });
    root.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
      const k = el.getAttribute('data-i18n-placeholder');
      if (k) el.setAttribute('placeholder', this.t(k, el.getAttribute('placeholder') || ''));
    });
    root.querySelectorAll('[data-i18n-title]').forEach((el) => {
      const k = el.getAttribute('data-i18n-title');
      if (k) el.setAttribute('title', this.t(k, el.getAttribute('title') || ''));
    });
  }

  formatDateTime(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    try {
      return new Intl.DateTimeFormat(this.intlLocale(), {
        dateStyle: 'short',
        timeStyle: 'short',
      }).format(d);
    } catch (_) {
      return d.toLocaleString();
    }
  }

  formatDate(iso) {
    if (!iso) return '—';
    const d = new Date(iso.length === 10 ? `${iso}T00:00:00Z` : iso);
    if (Number.isNaN(d.getTime())) return iso;
    try {
      return new Intl.DateTimeFormat(this.intlLocale(), { dateStyle: 'medium' }).format(d);
    } catch (_) {
      return iso;
    }
  }

  formatMoneyMillis(millis, overrideCurrency) {
    const val = Number(millis || 0) / 1000;
    const cur = (overrideCurrency !== undefined ? overrideCurrency : this.currency) || '';
    const hasSubCent = Math.abs(Math.round(Number(millis || 0))) % 10 !== 0;
    const minFrac = 2;
    const maxFrac = hasSubCent ? 3 : 2;
    const formattedNum = new Intl.NumberFormat(this.intlLocale(), {
      minimumFractionDigits: minFrac,
      maximumFractionDigits: maxFrac,
    }).format(val);
    if (!cur) return formattedNum;
    if (/^[A-Za-z]{2,5}$/.test(cur)) {
      return `${formattedNum} ${cur}`;
    }
    return `${cur}${formattedNum}`;
  }
}

export function escHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const i18n = new I18nManager();
