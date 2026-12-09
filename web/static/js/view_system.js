import { api } from './api.js';
import { i18n, escHtml } from './i18n.js';
import { audio, toasts } from './audio_toast.js';

let activeSysTab = 'suppliers'; // 'suppliers' | 'backups' | 'settings' | 'operators' | 'webhooks'

export async function renderSystem(container, ctx) {
  container.innerHTML = `
    <div class="view-header">
      <h1 class="view-title">${escHtml(i18n.t('sys.title'))}</h1>
    </div>

    <div class="subtabs no-print">
      <button type="button" class="nav-tab ${activeSysTab === 'suppliers' ? 'active' : ''}" data-sys-tab="suppliers">${escHtml(i18n.t('sys.tabSuppliers'))}</button>
      <button type="button" class="nav-tab ${activeSysTab === 'backups' ? 'active' : ''}" data-sys-tab="backups">${escHtml(i18n.t('sys.tabBackups'))}</button>
      <button type="button" class="nav-tab ${activeSysTab === 'settings' ? 'active' : ''}" data-sys-tab="settings">${escHtml(i18n.t('sys.tabSettings'))}</button>
      <button type="button" class="nav-tab ${activeSysTab === 'operators' ? 'active' : ''}" data-sys-tab="operators">${escHtml(i18n.t('sys.tabOperators'))}</button>
      <button type="button" class="nav-tab ${activeSysTab === 'webhooks' ? 'active' : ''}" data-sys-tab="webhooks">${escHtml(i18n.t('sys.tabWebhooks'))}</button>
    </div>

    <div id="sys-tab-body">Loading…</div>
  `;

  container.querySelectorAll('[data-sys-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeSysTab = btn.getAttribute('data-sys-tab');
      renderSystem(container, ctx);
    });
  });

  const body = container.querySelector('#sys-tab-body');
  if (activeSysTab === 'suppliers') {
    await renderSuppliersTab(body, ctx);
  } else if (activeSysTab === 'backups') {
    await renderBackupsTab(body, ctx);
  } else if (activeSysTab === 'settings') {
    await renderSettingsTab(body, ctx);
  } else if (activeSysTab === 'operators') {
    await renderOperatorsTab(body, ctx);
  } else {
    await renderWebhooksTab(body, ctx);
  }
}

async function renderSuppliersTab(body, ctx) {
  const [supRes, reorderRes] = await Promise.all([
    api.listSuppliers(),
    api.getReorderList(),
  ]);
  const suppliers = supRes.suppliers || [];
  const groups = reorderRes.groups || [];
  ctx.suppliers = suppliers;

  body.innerHTML = `
    <div class="toolbar no-print" style="justify-content:space-between;">
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button type="button" class="btn btn-primary" id="sys-new-sup-btn">${escHtml(i18n.t('sys.newSupplier'))}</button>
        <button type="button" class="btn" id="sys-print-reorder-btn">${escHtml(i18n.t('sys.printChecklist'))}</button>
        <button type="button" class="btn" id="sys-csv-reorder-btn">${escHtml(i18n.t('dash.exportReorder'))}</button>
      </div>
    </div>

    <div class="panel no-print" style="margin-bottom:16px;">
      <div class="panel-header"><h3 class="panel-title">Suppliers Directory (${suppliers.length})</h3></div>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Code</th>
              <th>Name</th>
              <th>Contact</th>
              <th>Email / Phone</th>
              <th class="num">Items</th>
              <th style="text-align:end;">${escHtml(i18n.t('common.actions'))}</th>
            </tr>
          </thead>
          <tbody>
            ${suppliers.map((s) => `
              <tr>
                <td class="mono">${escHtml(s.code || '—')}</td>
                <td style="font-weight:700;">${escHtml(s.name)}</td>
                <td>${escHtml(s.contact || '—')}</td>
                <td class="text-small">${escHtml([s.email, s.phone].filter(Boolean).join(' · ') || '—')}</td>
                <td class="num">${s.item_count}</td>
                <td style="text-align:end;">
                  <button type="button" class="btn btn-sm" data-edit-sup="${s.id}">${escHtml(i18n.t('cat.edit'))}</button>
                  <button type="button" class="btn btn-sm btn-ghost" data-del-sup="${s.id}">Delete</button>
                </td>
              </tr>
            `).join('') || `<tr><td colspan="6" class="text-muted">${escHtml(i18n.t('common.noData'))}</td></tr>`}
          </tbody>
        </table>
      </div>
    </div>

    <div class="panel">
      <div class="panel-header"><h3 class="panel-title">Supplier Reorder Checklists (${groups.length} groups)</h3></div>
      <div class="panel-body">
        ${groups.map((g) => `
          <div style="margin-bottom:18px;border:1px solid var(--border-subtle);border-radius:2px;overflow:hidden;">
            <div style="padding:10px 14px;background:var(--bg-elevated);display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
              <div>
                <strong>${escHtml(g.supplier_name)}</strong>
                <span class="text-small text-muted" style="margin-inline-start:8px;">${escHtml([g.supplier_contact, g.supplier_email, g.supplier_phone].filter(Boolean).join(' · '))}</span>
              </div>
              <span class="badge badge-warn mono">${g.total_items} items · Est. ${escHtml(i18n.formatMoneyMillis(g.estimated_cost_millis, ctx.settings.currency))}</span>
            </div>
            <table class="data-table">
              <thead>
                <tr>
                  <th>SKU</th>
                  <th>Item</th>
                  <th class="num">Current / Min</th>
                  <th class="num">Suggested Order</th>
                  <th class="num">Est. Cost</th>
                </tr>
              </thead>
              <tbody>
                ${(g.items || []).map((it) => `
                  <tr>
                    <td class="mono">${escHtml(it.sku)}</td>
                    <td>${escHtml(it.name)}</td>
                    <td class="num">${escHtml(it.current_stock_text)} / ${escHtml(it.min_stock_text)} ${escHtml(it.unit)}</td>
                    <td class="num" style="font-weight:700;">${escHtml(it.suggested_order_text)} ${escHtml(it.unit)}</td>
                    <td class="num">${escHtml(i18n.formatMoneyMillis(it.estimated_restock_millis, ctx.settings.currency))}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        `).join('') || `<div class="text-muted">${escHtml(i18n.t('common.noData'))}</div>`}
      </div>
    </div>
  `;

  body.querySelector('#sys-new-sup-btn').addEventListener('click', () => openSupplierModal(ctx, null));
  body.querySelector('#sys-print-reorder-btn').addEventListener('click', () => window.print());
  body.querySelector('#sys-csv-reorder-btn').addEventListener('click', () => api.exportCSV('reorder', true));

  body.querySelectorAll('[data-edit-sup]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const sup = suppliers.find((s) => s.id === Number(btn.getAttribute('data-edit-sup')));
      openSupplierModal(ctx, sup);
    });
  });
  body.querySelectorAll('[data-del-sup]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await api.deleteSupplier(Number(btn.getAttribute('data-del-sup')));
      toasts.success('Supplier deleted');
      await ctx.refreshAll();
    });
  });
}

function openSupplierModal(ctx, existing) {
  const isEdit = Boolean(existing && existing.id);
  const sup = existing || {};
  const html = `
    <form id="sup-modal-form" class="form-grid">
      <div>
        <label class="field-label">Code</label>
        <input type="text" name="code" class="mono" value="${escHtml(sup.code || '')}" placeholder="SUP-MOUSER" style="width:100%;">
      </div>
      <div>
        <label class="field-label">Name *</label>
        <input type="text" name="name" required value="${escHtml(sup.name || '')}" style="width:100%;">
      </div>
      <div>
        <label class="field-label">Contact Person</label>
        <input type="text" name="contact" value="${escHtml(sup.contact || '')}" style="width:100%;">
      </div>
      <div>
        <label class="field-label">Phone</label>
        <input type="text" name="phone" value="${escHtml(sup.phone || '')}" style="width:100%;">
      </div>
      <div class="form-full">
        <label class="field-label">Email</label>
        <input type="email" name="email" value="${escHtml(sup.email || '')}" style="width:100%;">
      </div>
      <div class="form-full">
        <label class="field-label">Notes</label>
        <textarea name="notes" rows="2" style="width:100%;">${escHtml(sup.notes || '')}</textarea>
      </div>
      <div class="form-full" style="display:flex;justify-content:flex-end;gap:8px;">
        <button type="button" class="btn" id="sup-cancel-btn">${escHtml(i18n.t('common.cancel'))}</button>
        <button type="submit" class="btn btn-primary">${escHtml(i18n.t('common.save'))}</button>
      </div>
    </form>
  `;

  ctx.openModal(isEdit ? `Edit ${sup.name}` : i18n.t('sys.newSupplier'), html, (modalEl) => {
    modalEl.querySelector('#sup-cancel-btn').addEventListener('click', () => ctx.closeModal());
    modalEl.querySelector('#sup-modal-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const payload = {
        code: String(fd.get('code') || '').trim(),
        name: String(fd.get('name') || '').trim(),
        contact: String(fd.get('contact') || '').trim(),
        phone: String(fd.get('phone') || '').trim(),
        email: String(fd.get('email') || '').trim(),
        notes: String(fd.get('notes') || '').trim(),
      };
      try {
        if (isEdit) await api.updateSupplier(sup.id, payload);
        else await api.createSupplier(payload);
        audio.playSuccess();
        ctx.closeModal();
        await ctx.refreshAll();
      } catch (err) {
        toasts.error(err.message);
      }
    });
  });
}

async function renderBackupsTab(body, ctx) {
  const [bkRes, sysInfo] = await Promise.all([api.listBackups(), api.systemInfo()]);
  const backups = bkRes.backups || [];
  const health = sysInfo.health || {};

  body.innerHTML = `
    <div class="two-col-grid">
      <div class="panel">
        <div class="panel-header"><h3 class="panel-title">SQLite Snapshot Backups & Restore</h3></div>
        <div class="panel-body">
          <div class="text-small text-muted mono" style="margin-bottom:10px;">
            Active DB: ${escHtml(sysInfo.db_path)} (${Math.round((health.main_file_size_bytes || 0) / 1024)} KB)
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;">
            <button type="button" class="btn btn-primary" id="bk-create-btn">${escHtml(i18n.t('sys.createBackup'))}</button>
            <button type="button" class="btn" id="bk-download-btn">${escHtml(i18n.t('sys.downloadDb'))}</button>
            <label class="btn" style="cursor:pointer;">
              ${escHtml(i18n.t('sys.restoreDb'))}
              <input type="file" id="bk-restore-file" accept=".db,.sqlite,.sqlite3" class="hidden">
            </label>
          </div>
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Snapshot File</th>
                  <th class="num">Size</th>
                  <th style="text-align:end;">${escHtml(i18n.t('common.actions'))}</th>
                </tr>
              </thead>
              <tbody>
                ${backups.map((b) => `
                  <tr>
                    <td>
                      <div class="mono" style="font-weight:600;">${escHtml(b.filename)}</div>
                      <div class="mono text-small text-muted">${escHtml(b.sha256.slice(0, 16))}… · ${escHtml(i18n.formatDateTime(b.created_at))}</div>
                    </td>
                    <td class="num">${Math.max(1, Math.round(b.size_bytes / 1024))} KB</td>
                    <td style="text-align:end;">
                      <button type="button" class="btn btn-sm" data-restore-local="${escHtml(b.filename)}">Restore</button>
                      <button type="button" class="btn btn-sm btn-ghost" data-del-local="${escHtml(b.filename)}">Delete</button>
                    </td>
                  </tr>
                `).join('') || `<tr><td colspan="3" class="text-muted">${escHtml(i18n.t('common.noData'))}</td></tr>`}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div class="panel">
        <div class="panel-header"><h3 class="panel-title">Ledger Integrity & Reconciliation Auditor</h3></div>
        <div class="panel-body">
          <p class="text-small text-muted" style="margin-top:0;">
            Replays every immutable transaction from ID #1 and verifies exact fixed-point Millis parity against materialized stock balances.
          </p>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;">
            <button type="button" class="btn btn-primary" id="bk-reconcile-btn">${escHtml(i18n.t('sys.reconcile'))}</button>
            <button type="button" class="btn" id="bk-repair-btn">${escHtml(i18n.t('sys.repairReconcile'))}</button>
            <button type="button" class="btn btn-ghost" id="bk-demo-btn">${escHtml(i18n.t('dash.loadDemo'))}</button>
          </div>
          <div id="bk-reconcile-out" class="text-small">
            <div>SQLite Integrity: <span class="badge ${health.healthy ? 'badge-ok' : 'badge-out'}">${escHtml(health.integrity_result || 'ok')}</span></div>
            <div style="margin-top:6px;">WAL Mode: <strong class="mono">${escHtml(health.pragmas?.journal_mode || 'wal')}</strong> · FTS5: <strong>${health.fts5_enabled ? 'Active' : 'Fallback'}</strong></div>
          </div>
        </div>
      </div>
    </div>
  `;

  body.querySelector('#bk-create-btn').addEventListener('click', async () => {
    const snap = await api.createBackup();
    audio.playSuccess();
    toasts.success('Snapshot Created', snap.filename);
    await renderBackupsTab(body, ctx);
  });

  body.querySelector('#bk-download-btn').addEventListener('click', () => api.downloadBackupDB());

  body.querySelector('#bk-restore-file').addEventListener('change', async (e) => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    try {
      const res = await api.restoreFromFile(f);
      audio.playSuccess();
      toasts.success('Database Restored', `Safety backup saved. Integrity: ${res.health?.integrity_result}`);
      await ctx.refreshAll();
    } catch (err) {
      audio.playError();
      toasts.error(err.message);
    }
  });

  body.querySelectorAll('[data-restore-local]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await api.restoreFromFilename(btn.getAttribute('data-restore-local'));
        audio.playSuccess();
        toasts.success('Restored Snapshot');
        await ctx.refreshAll();
      } catch (err) {
        toasts.error(err.message);
      }
    });
  });

  body.querySelectorAll('[data-del-local]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await api.deleteBackup(btn.getAttribute('data-del-local'));
      await renderBackupsTab(body, ctx);
    });
  });

  const runReconcile = async (repair) => {
    const rep = await api.reconcileLedger(repair);
    audio.playSuccess();
    body.querySelector('#bk-reconcile-out').innerHTML = `
      <div style="padding:10px;border-radius:2px;background:var(--bg-elevated);border:1px solid ${rep.balanced ? 'var(--color-in)' : 'var(--color-warn)'};">
        <div>Status: <span class="badge ${rep.balanced ? 'badge-ok' : 'badge-warn'}">${rep.balanced ? '100% BALANCED' : `${rep.mismatch_count} MISMATCHES`}</span></div>
        <div class="mono" style="margin-top:6px;">Replayed ${rep.transactions_replayed} transactions across ${rep.stock_lines_checked} stock lines in ${rep.duration_ms.toFixed(2)} ms.</div>
      </div>
    `;
    if (repair) await ctx.refreshAll();
  };

  body.querySelector('#bk-reconcile-btn').addEventListener('click', () => runReconcile(false));
  body.querySelector('#bk-repair-btn').addEventListener('click', () => runReconcile(true));
  body.querySelector('#bk-demo-btn').addEventListener('click', async () => {
    const r = await api.seedDemo(false);
    if (r.already_seeded) {
      toasts.warn('Catalog already contains items');
    } else {
      toasts.success('Demo Dataset Loaded');
      await ctx.refreshAll();
    }
  });
}

async function renderSettingsTab(body, ctx) {
  const cfg = await api.getSettings();
  body.innerHTML = `
    <div class="panel" style="max-width:680px;">
      <div class="panel-header"><h3 class="panel-title">${escHtml(i18n.t('sys.tabSettings'))}</h3></div>
      <form id="sys-settings-form" class="panel-body form-grid">
        <div class="form-full">
          <label class="field-label">${escHtml(i18n.t('sys.shopName'))}</label>
          <input type="text" name="shop_name" value="${escHtml(cfg.shop_name)}" style="width:100%;">
        </div>
        <div>
          <label class="field-label">${escHtml(i18n.t('sys.defaultUnit'))}</label>
          <input type="text" name="default_unit" value="${escHtml(cfg.default_unit)}" style="width:100%;">
        </div>
        <div>
          <label class="field-label">${escHtml(i18n.t('sys.currency'))}</label>
          <input type="text" name="currency" value="${escHtml(cfg.currency)}" style="width:100%;">
        </div>
        <div>
          <label class="field-label">${escHtml(i18n.t('lbl.layout'))}</label>
          <select name="label_layout" style="width:100%;">
            <option value="thermal_50x25" ${cfg.label_layout === 'thermal_50x25' ? 'selected' : ''}>Thermal 50 × 25 mm</option>
            <option value="thermal_40x30" ${cfg.label_layout === 'thermal_40x30' ? 'selected' : ''}>Thermal 40 × 30 mm</option>
            <option value="a4_3x8" ${cfg.label_layout === 'a4_3x8' ? 'selected' : ''}>A4 Sticker Sheet (3 × 8)</option>
            <option value="letter_3x10" ${cfg.label_layout === 'letter_3x10' ? 'selected' : ''}>US Letter Sheet (3 × 10)</option>
          </select>
        </div>
        <div>
          <label class="field-label">${escHtml(i18n.t('sys.expiryDays'))}</label>
          <input type="number" name="expiry_warning_days" min="1" max="3650" value="${cfg.expiry_warning_days}" style="width:100%;">
        </div>
        <div class="form-full" style="display:flex;gap:18px;flex-wrap:wrap;">
          <label class="checkbox-inline">
            <input type="checkbox" name="allow_negative_stock" ${cfg.allow_negative_stock ? 'checked' : ''}>
            <span>${escHtml(i18n.t('sys.allowNegative'))}</span>
          </label>
          <label class="checkbox-inline">
            <input type="checkbox" name="audio_enabled" ${cfg.audio_enabled ? 'checked' : ''}>
            <span>${escHtml(i18n.t('sys.audioDefault'))}</span>
          </label>
        </div>
        <div class="form-full" style="text-align:end;">
          <button type="submit" class="btn btn-primary">${escHtml(i18n.t('sys.saveSettings'))}</button>
        </div>
      </form>
    </div>
  `;

  body.querySelector('#sys-settings-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      const updated = await api.updateSettings({
        shop_name: String(fd.get('shop_name') || '').trim(),
        default_unit: String(fd.get('default_unit') || 'pcs').trim(),
        currency: String(fd.get('currency') || '').trim(),
        label_layout: String(fd.get('label_layout') || 'thermal_50x25'),
        expiry_warning_days: Number(fd.get('expiry_warning_days') || 30),
        locale: i18n.locale,
        allow_negative_stock: fd.get('allow_negative_stock') === 'on',
        audio_enabled: fd.get('audio_enabled') === 'on',
      });
      ctx.settings = updated;
      i18n.setCurrency(updated.currency);
      audio.setEnabled(updated.audio_enabled);
      audio.playSuccess();
      toasts.success('Preferences Saved');
      await ctx.refreshAll();
    } catch (err) {
      toasts.error(err.message);
    }
  });
}

async function renderOperatorsTab(body, ctx) {
  const res = await api.listOperators();
  const operators = res.operators || [];

  body.innerHTML = `
    <div class="two-col-grid">
      <div class="panel">
        <div class="panel-header"><h3 class="panel-title">Operators Directory (${operators.length})</h3></div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Role</th>
                <th>PIN</th>
                <th style="text-align:end;">${escHtml(i18n.t('common.actions'))}</th>
              </tr>
            </thead>
            <tbody>
              ${operators.map((op) => `
                <tr>
                  <td style="font-weight:700;">${escHtml(op.name)} ${op.name === api.operator ? '<span class="badge badge-ok">ACTIVE</span>' : ''}</td>
                  <td>${escHtml(op.role)}</td>
                  <td>${op.has_pin ? '<span class="badge badge-muted">PIN Protected</span>' : '<span class="text-muted text-small">None</span>'}</td>
                  <td style="text-align:end;">
                    <button type="button" class="btn btn-sm" data-use-op="${op.id}" data-op-name="${escHtml(op.name)}" data-has-pin="${op.has_pin}">Use</button>
                    <button type="button" class="btn btn-sm btn-ghost" data-del-op="${op.id}">Delete</button>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <div class="panel">
        <div class="panel-header"><h3 class="panel-title">${escHtml(i18n.t('sys.addOperator'))}</h3></div>
        <form id="op-create-form" class="panel-body form-grid">
          <div>
            <label class="field-label">Name *</label>
            <input type="text" name="name" required placeholder="e.g. Elena" style="width:100%;">
          </div>
          <div>
            <label class="field-label">Role</label>
            <input type="text" name="role" value="Technician" style="width:100%;">
          </div>
          <div class="form-full">
            <label class="field-label">Optional PIN (4–16 chars)</label>
            <input type="password" name="pin" placeholder="Leave blank for open counter switching" style="width:100%;">
          </div>
          <div class="form-full" style="text-align:end;">
            <button type="submit" class="btn btn-primary">${escHtml(i18n.t('sys.addOperator'))}</button>
          </div>
        </form>
      </div>
    </div>
  `;

  body.querySelectorAll('[data-use-op]').forEach((btn) => {
    btn.addEventListener('click', () => {
      switchToOperator(ctx, Number(btn.getAttribute('data-use-op')), btn.getAttribute('data-op-name'), btn.getAttribute('data-has-pin') === 'true');
    });
  });

  body.querySelectorAll('[data-del-op]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await api.deleteOperator(Number(btn.getAttribute('data-del-op')));
        await renderOperatorsTab(body, ctx);
      } catch (err) {
        toasts.error(err.message);
      }
    });
  });

  body.querySelector('#op-create-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await api.createOperator({
        name: String(fd.get('name') || '').trim(),
        role: String(fd.get('role') || 'Technician').trim(),
        pin: String(fd.get('pin') || '').trim(),
      });
      audio.playSuccess();
      toasts.success('Operator Created');
      await renderOperatorsTab(body, ctx);
    } catch (err) {
      toasts.error(err.message);
    }
  });
}

async function renderWebhooksTab(body, ctx) {
  const [whRes, sysInfo] = await Promise.all([api.listWebhooks(), api.systemInfo()]);
  const hooks = whRes.webhooks || [];
  const net = sysInfo.network || {};

  body.innerHTML = `
    <div class="two-col-grid">
      <div class="panel">
        <div class="panel-header"><h3 class="panel-title">${escHtml(i18n.t('sys.lanTitle'))}</h3></div>
        <div class="panel-body">
          <div style="display:flex;gap:16px;align-items:center;flex-wrap:wrap;">
            <div style="background:#fff;padding:8px;border-radius:2px;max-width:170px;">${net.join_qr_svg || ''}</div>
            <div style="flex:1;min-width:200px;">
              <div>Status: <span class="badge ${net.lan_mode ? 'badge-TRANSFER' : 'badge-ok'}">${net.lan_mode ? 'LAN Server Active' : 'Localhost Only'}</span></div>
              <div class="mono text-small" style="margin-top:8px;">Join URL: <strong>${escHtml(net.join_url || '')}</strong></div>
              <div class="text-small text-muted" style="margin-top:6px;">
                Start with <code class="mono">kratel --serve --tls-auto</code> to open on LAN with HTTPS camera scanning for phones & tablets.
              </div>
              ${net.tls_fingerprint ? `<div class="mono text-small text-muted" style="margin-top:6px;word-break:break-all;">TLS SHA256: ${escHtml(net.tls_fingerprint)}</div>` : ''}
            </div>
          </div>
        </div>
      </div>

      <div class="panel">
        <div class="panel-header"><h3 class="panel-title">${escHtml(i18n.t('sys.addWebhook'))}</h3></div>
        <form id="wh-create-form" class="panel-body form-grid">
          <div>
            <label class="field-label">Name *</label>
            <input type="text" name="name" required placeholder="Telegram / Discord Relay" style="width:100%;">
          </div>
          <div>
            <label class="field-label">HMAC Secret (optional)</label>
            <input type="text" name="secret" class="mono" placeholder="Signing secret" style="width:100%;">
          </div>
          <div class="form-full">
            <label class="field-label">Target URL *</label>
            <input type="url" name="url" required placeholder="https://hooks.example.com/kratel" style="width:100%;">
          </div>
          <div class="form-full" style="display:flex;gap:14px;">
            <label class="checkbox-inline"><input type="checkbox" name="ev_low" checked><span>low_stock</span></label>
            <label class="checkbox-inline"><input type="checkbox" name="ev_tx" checked><span>transaction.created</span></label>
          </div>
          <div class="form-full" style="text-align:end;">
            <button type="submit" class="btn btn-primary">${escHtml(i18n.t('sys.addWebhook'))}</button>
          </div>
        </form>
      </div>
    </div>

    <div class="panel" style="margin-top:16px;">
      <div class="panel-header"><h3 class="panel-title">Configured Webhooks (${hooks.length})</h3></div>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>URL</th>
              <th>Events</th>
              <th>Last Status</th>
              <th style="text-align:end;">${escHtml(i18n.t('common.actions'))}</th>
            </tr>
          </thead>
          <tbody>
            ${hooks.map((h) => `
              <tr>
                <td style="font-weight:700;">${escHtml(h.name)}</td>
                <td class="mono text-small">${escHtml(h.url)}</td>
                <td class="mono text-small">${escHtml((h.events || []).join(', '))}</td>
                <td>${h.last_status > 0 ? `<span class="badge ${h.last_status < 300 ? 'badge-ok' : 'badge-out'}">HTTP ${h.last_status}</span>` : `<span class="text-muted text-small">${escHtml(h.last_error || 'Never sent')}</span>`}</td>
                <td style="text-align:end;">
                  <button type="button" class="btn btn-sm" data-test-wh="${h.id}">${escHtml(i18n.t('sys.testWebhook'))}</button>
                  <button type="button" class="btn btn-sm btn-ghost" data-del-wh="${h.id}">Delete</button>
                </td>
              </tr>
            `).join('') || `<tr><td colspan="5" class="text-muted">${escHtml(i18n.t('common.noData'))}</td></tr>`}
          </tbody>
        </table>
      </div>
    </div>
  `;

  body.querySelector('#wh-create-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const events = [];
    if (fd.get('ev_low') === 'on') events.push('low_stock');
    if (fd.get('ev_tx') === 'on') events.push('transaction.created');
    try {
      await api.createWebhook({
        name: String(fd.get('name') || '').trim(),
        url: String(fd.get('url') || '').trim(),
        secret: String(fd.get('secret') || '').trim(),
        events,
      });
      audio.playSuccess();
      toasts.success('Webhook Added');
      await renderWebhooksTab(body, ctx);
    } catch (err) {
      toasts.error(err.message);
    }
  });

  body.querySelectorAll('[data-test-wh]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const res = await api.testWebhook(Number(btn.getAttribute('data-test-wh')));
      if (res.success) toasts.success(`Webhook Ping HTTP ${res.status_code} (${res.duration_ms.toFixed(1)} ms)`);
      else toasts.error(`Webhook Failed: ${res.error}`);
      await renderWebhooksTab(body, ctx);
    });
  });

  body.querySelectorAll('[data-del-wh]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await api.deleteWebhook(Number(btn.getAttribute('data-del-wh')));
      await renderWebhooksTab(body, ctx);
    });
  });
}

export async function openLANJoinModal(ctx) {
  const sysInfo = await api.systemInfo();
  const net = sysInfo.network || {};
  const html = `
    <div style="text-align:center;">
      <div style="display:inline-block;background:#fff;padding:12px;border-radius:2px;margin-bottom:12px;">
        ${net.join_qr_svg || ''}
      </div>
      <div class="mono" style="font-size:15px;font-weight:700;margin-bottom:6px;">${escHtml(net.join_url || '')}</div>
      <p class="text-small text-muted" style="margin:0;">
        ${net.lan_mode
          ? 'Scan this QR code from any smartphone or tablet on the same Wi-Fi to scan barcodes directly.'
          : 'Currently bound to localhost (127.0.0.1). Launch Kratel with --serve --tls-auto to share over LAN Wi-Fi.'}
      </p>
      ${(net.lan_urls && net.lan_urls.length > 0) ? `<div class="mono text-small text-muted" style="margin-top:8px;">LAN IPs: ${escHtml(net.lan_urls.join(' · '))}</div>` : ''}
    </div>
  `;
  ctx.openModal(i18n.t('sys.lanTitle'), html);
}

export async function openOperatorSwitchModal(ctx) {
  const res = await api.listOperators();
  const ops = (res.operators || []).filter((o) => o.active);
  const html = `
    <div style="display:flex;flex-direction:column;gap:8px;">
      ${ops.map((op) => `
        <button type="button" class="btn" style="justify-content:space-between;" data-pick-op="${op.id}" data-op-name="${escHtml(op.name)}" data-has-pin="${op.has_pin}">
          <span><strong>${escHtml(op.name)}</strong> <span class="text-small text-muted">(${escHtml(op.role)})</span></span>
          <span>${op.name === api.operator ? 'Active' : (op.has_pin ? 'PIN required' : 'Switch')}</span>
        </button>
      `).join('')}
    </div>
  `;
  ctx.openModal(i18n.t('app.switchOperator'), html, (modalEl) => {
    modalEl.querySelectorAll('[data-pick-op]').forEach((btn) => {
      btn.addEventListener('click', () => {
        switchToOperator(ctx, Number(btn.getAttribute('data-pick-op')), btn.getAttribute('data-op-name'), btn.getAttribute('data-has-pin') === 'true');
      });
    });
  });
}

async function switchToOperator(ctx, opId, opName, hasPin) {
  if (!hasPin) {
    api.setOperator(opName);
    ctx.closeModal();
    ctx.syncHeader();
    toasts.success(`Operator: ${opName}`);
    return;
  }
  const html = `
    <form id="pin-verify-form" style="display:flex;flex-direction:column;gap:12px;">
      <div class="text-small text-muted">Enter PIN for <strong>${escHtml(opName)}</strong>:</div>
      <input type="password" id="pin-verify-input" class="mono" autofocus required style="width:100%;">
      <div style="display:flex;justify-content:flex-end;gap:8px;">
        <button type="button" class="btn" id="pin-cancel-btn">${escHtml(i18n.t('common.cancel'))}</button>
        <button type="submit" class="btn btn-primary">${escHtml(i18n.t('common.confirm'))}</button>
      </div>
    </form>
  `;
  ctx.openModal(`Verify PIN — ${opName}`, html, (modalEl) => {
    modalEl.querySelector('#pin-cancel-btn').addEventListener('click', () => ctx.closeModal());
    modalEl.querySelector('#pin-verify-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await api.verifyOperatorPIN(opId, modalEl.querySelector('#pin-verify-input').value);
        api.setOperator(opName);
        audio.playSuccess();
        ctx.closeModal();
        ctx.syncHeader();
        toasts.success(`Operator switched to ${opName}`);
      } catch (err) {
        audio.playError();
        toasts.error(err.message);
      }
    });
  });
}
