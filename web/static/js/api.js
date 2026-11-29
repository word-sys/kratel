export class APIError extends Error {
  constructor(status, payload) {
    const errObj = (payload && payload.error) || {};
    super(errObj.message || `HTTP ${status}`);
    this.name = 'APIError';
    this.status = status;
    this.code = errObj.code || 'INTERNAL_ERROR';
    this.field = errObj.field || '';
    this.details = errObj.details || null;
  }
}

class KratelAPI {
  constructor() {
    this.operator = localStorage.getItem('kratel_operator') || 'Admin';
    this.lastDurationMs = null;
  }

  setOperator(name) {
    this.operator = (name || 'Admin').trim();
    localStorage.setItem('kratel_operator', this.operator);
  }

  async request(method, path, body = null, extraHeaders = {}) {
    const headers = {
      'X-Kratel-Operator': this.operator || 'Admin',
      ...extraHeaders,
    };

    const opts = { method, headers };
    if (body !== null && body !== undefined) {
      if (body instanceof FormData || body instanceof Blob || typeof body === 'string') {
        opts.body = body;
      } else {
        headers['Content-Type'] = 'application/json';
        opts.body = JSON.stringify(body);
      }
    }

    const res = await fetch(path, opts);
    const dur = res.headers.get('X-Kratel-Duration-Ms');
    if (dur !== null) {
      this.lastDurationMs = dur;
    }

    const ct = (res.headers.get('Content-Type') || '').toLowerCase();
    if (!res.ok) {
      let payload = null;
      if (ct.includes('application/json')) {
        try {
          payload = await res.json();
        } catch (_) {
          payload = null;
        }
      }
      throw new APIError(res.status, payload);
    }

    if (res.status === 204) return null;
    if (ct.includes('application/json')) {
      return res.json();
    }
    return res;
  }

  qs(params = {}) {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v === undefined || v === null || v === '' || v === false) continue;
      sp.set(k, String(v));
    }
    const str = sp.toString();
    return str ? `?${str}` : '';
  }

  async downloadBlob(path, opts = {}, fallbackFilename = 'download.bin') {
    const headers = {
      'X-Kratel-Operator': this.operator || 'Admin',
      ...(opts.headers || {}),
    };
    const res = await fetch(path, {
      method: opts.method || 'GET',
      headers,
      body: opts.body || undefined,
    });
    if (!res.ok) {
      let payload = null;
      try {
        payload = await res.json();
      } catch (_) {}
      throw new APIError(res.status, payload);
    }

    let filename = fallbackFilename;
    const disp = res.headers.get('Content-Disposition') || '';
    const m = /filename="?([^"]+)"?/i.exec(disp);
    if (m && m[1]) filename = m[1];

    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  // Health, System & Dashboard
  health() { return this.request('GET', '/api/v1/health'); }
  systemInfo() { return this.request('GET', '/api/v1/system/info'); }
  dashboard() { return this.request('GET', '/api/v1/dashboard'); }

  // Quick-Scan & Ledger
  scan(payload) { return this.request('POST', '/api/v1/scan', payload); }
  listTransactions(params) { return this.request('GET', `/api/v1/transactions${this.qs(params)}`); }
  recordMovement(payload) { return this.request('POST', '/api/v1/transactions', payload); }
  undoTransaction(id) { return this.request('POST', `/api/v1/transactions/${id}/undo`, { operator: this.operator }); }
  undoBatch(batchId) { return this.request('POST', '/api/v1/transactions/batch-undo', { batch_id: batchId, operator: this.operator }); }

  // Catalog Items, Aliases & Attributes
  listItems(params) { return this.request('GET', `/api/v1/items${this.qs(params)}`); }
  getItem(id) { return this.request('GET', `/api/v1/items/${id}`); }
  lookupItem(code) { return this.request('GET', `/api/v1/items/lookup${this.qs({ code })}`); }
  createItem(payload) { return this.request('POST', '/api/v1/items', payload); }
  updateItem(id, payload) { return this.request('PUT', `/api/v1/items/${id}`, payload); }
  deleteItem(id, archive = false) { return this.request('DELETE', `/api/v1/items/${id}${archive ? '?archive=true' : ''}`); }
  archiveItem(id, archived) { return this.request('POST', `/api/v1/items/${id}/archive`, { archived }); }
  assignInternalBarcode(id) { return this.request('POST', `/api/v1/items/${id}/barcode`, {}); }
  addItemAlias(itemId, payload) { return this.request('POST', `/api/v1/items/${itemId}/aliases`, payload); }
  deleteItemAlias(itemId, aliasId) { return this.request('DELETE', `/api/v1/items/${itemId}/aliases/${aliasId}`); }
  discoverAttributes() { return this.request('GET', '/api/v1/attributes'); }

  // Hierarchical Locations & Suppliers
  listLocations() { return this.request('GET', '/api/v1/locations'); }
  getLocationItems(id) { return this.request('GET', `/api/v1/locations/${id}/items`); }
  createLocation(payload) { return this.request('POST', '/api/v1/locations', payload); }
  updateLocation(id, payload) { return this.request('PUT', `/api/v1/locations/${id}`, payload); }
  deleteLocation(id) { return this.request('DELETE', `/api/v1/locations/${id}`); }

  listSuppliers() { return this.request('GET', '/api/v1/suppliers'); }
  createSupplier(payload) { return this.request('POST', '/api/v1/suppliers', payload); }
  updateSupplier(id, payload) { return this.request('PUT', `/api/v1/suppliers/${id}`, payload); }
  deleteSupplier(id) { return this.request('DELETE', `/api/v1/suppliers/${id}`); }
  getReorderList() { return this.request('GET', '/api/v1/suppliers/reorder-list'); }

  // Workshop Workflows: Kits, Audits, Loans
  listKits() { return this.request('GET', '/api/v1/kits'); }
  createKit(payload) { return this.request('POST', '/api/v1/kits', payload); }
  updateKit(id, payload) { return this.request('PUT', `/api/v1/kits/${id}`, payload); }
  deleteKit(id) { return this.request('DELETE', `/api/v1/kits/${id}`); }
  executeKit(id, payload) { return this.request('POST', `/api/v1/kits/${id}/execute`, payload); }

  listAudits() { return this.request('GET', '/api/v1/audits'); }
  createAudit(payload) { return this.request('POST', '/api/v1/audits', payload); }
  getAudit(id) { return this.request('GET', `/api/v1/audits/${id}`); }
  recordAuditCount(id, payload) { return this.request('POST', `/api/v1/audits/${id}/count`, payload); }
  commitAudit(id) { return this.request('POST', `/api/v1/audits/${id}/commit`, { operator: this.operator }); }
  cancelAudit(id) { return this.request('POST', `/api/v1/audits/${id}/cancel`, {}); }

  listLoans(status = '') { return this.request('GET', `/api/v1/loans${this.qs({ status })}`); }
  checkOutLoan(payload) { return this.request('POST', '/api/v1/loans', payload); }
  returnLoan(id, payload) { return this.request('POST', `/api/v1/loans/${id}/return`, payload || {}); }

  // CSV Migration & Labels
  previewCSVText(csvText, delimiter = '') {
    return this.request('POST', '/api/v1/csv/preview', { csv_text: csvText, delimiter });
  }
  previewCSVFile(file) {
    const fd = new FormData();
    fd.append('file', file);
    return this.request('POST', '/api/v1/csv/preview', fd);
  }
  importCSV(payload) { return this.request('POST', '/api/v1/csv/import', payload); }
  exportCSV(type, bom = true) {
    return this.downloadBlob(`/api/v1/csv/export?type=${encodeURIComponent(type)}&bom=${bom ? 'true' : 'false'}`, {}, `kratel-${type}.csv`);
  }

  labelLayouts() { return this.request('GET', '/api/v1/labels/layouts'); }
  labelSVG(params) { return this.request('GET', `/api/v1/labels/svg${this.qs(params)}`); }
  downloadLabelsPDF(payload) {
    return this.downloadBlob(
      '/api/v1/labels/pdf',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      `kratel-labels-${payload.layout || 'thermal_50x25'}.pdf`
    );
  }

  // System Admin
  listBackups() { return this.request('GET', '/api/v1/system/backups'); }
  createBackup() { return this.request('POST', '/api/v1/system/backups', {}); }
  deleteBackup(filename) { return this.request('DELETE', `/api/v1/system/backups/${encodeURIComponent(filename)}`); }
  downloadBackupDB() { return this.downloadBlob('/api/v1/system/backup/download', {}, 'kratel-backup.db'); }
  restoreFromFile(file) {
    const fd = new FormData();
    fd.append('file', file);
    return this.request('POST', '/api/v1/system/restore', fd);
  }
  restoreFromFilename(filename) {
    return this.request('POST', '/api/v1/system/restore', { filename });
  }
  reconcileLedger(repair = false) { return this.request('POST', `/api/v1/system/reconcile${repair ? '?repair=true' : ''}`, { repair }); }
  seedDemo(force = false) { return this.request('POST', `/api/v1/system/demo${force ? '?force=true' : ''}`, { force }); }

  getSettings() { return this.request('GET', '/api/v1/settings'); }
  updateSettings(payload) { return this.request('PUT', '/api/v1/settings', payload); }
  listOperators() { return this.request('GET', '/api/v1/operators'); }
  createOperator(payload) { return this.request('POST', '/api/v1/operators', payload); }
  updateOperator(id, payload) { return this.request('PUT', `/api/v1/operators/${id}`, payload); }
  deleteOperator(id) { return this.request('DELETE', `/api/v1/operators/${id}`); }
  verifyOperatorPIN(id, pin) { return this.request('POST', `/api/v1/operators/${id}/verify`, { pin }); }

  listWebhooks() { return this.request('GET', '/api/v1/webhooks'); }
  createWebhook(payload) { return this.request('POST', '/api/v1/webhooks', payload); }
  testWebhook(id) { return this.request('POST', `/api/v1/webhooks/${id}/test`, {}); }
  deleteWebhook(id) { return this.request('DELETE', `/api/v1/webhooks/${id}`); }
}

export const api = new KratelAPI();
