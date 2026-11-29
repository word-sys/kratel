import { api } from './api.js';
import { i18n, escHtml } from './i18n.js';
import { audio, toasts } from './audio_toast.js';

let selectedLocationId = null;

export async function renderLocations(container, ctx) {
  const res = await api.listLocations();
  const flat = res.locations || [];
  const tree = res.tree || [];
  ctx.locations = flat;

  if (!selectedLocationId && flat.length > 0) {
    selectedLocationId = flat[0].id;
  }

  container.innerHTML = `
    <div class="view-header">
      <h1 class="view-title">${escHtml(i18n.t('loc.title'))}</h1>
      <button type="button" class="btn btn-primary" id="loc-new-btn">${escHtml(i18n.t('loc.newLocation'))}</button>
    </div>

    <div class="split-grid">
      <div class="panel">
        <div class="panel-header">
          <h3 class="panel-title">Storage Tree (${flat.length})</h3>
          <input type="text" id="loc-filter-input" placeholder="Filter code or name…" style="width:180px;">
        </div>
        <div class="panel-body" id="loc-tree-container">
          ${renderTreeList(tree)}
        </div>
      </div>

      <div class="panel" id="loc-detail-panel">
        <div class="panel-body text-muted">Select a location bin to inspect stock & labels.</div>
      </div>
    </div>
  `;

  const treeContainer = container.querySelector('#loc-tree-container');
  const detailPanel = container.querySelector('#loc-detail-panel');

  const selectLocation = async (locId) => {
    selectedLocationId = locId;
    treeContainer.querySelectorAll('.tree-node-row').forEach((row) => {
      row.classList.toggle('selected', Number(row.getAttribute('data-loc-id')) === locId);
    });

    try {
      const [locRes, svgRes] = await Promise.all([
        api.getLocationItems(locId),
        api.labelSVG({ target_type: 'location', id: locId, style: 'qr' }),
      ]);
      const loc = locRes.location;
      const items = locRes.items || [];

      detailPanel.innerHTML = `
        <div class="panel-header">
          <div>
            <div class="mono text-small text-muted">${escHtml(loc.code)} · ${escHtml(loc.scan_barcode)}</div>
            <h3 class="panel-title">${escHtml(loc.breadcrumb)}</h3>
          </div>
          <div style="display:flex;gap:6px;">
            <button type="button" class="btn btn-sm" id="loc-print-btn">${escHtml(i18n.t('loc.printLabel'))}</button>
            <button type="button" class="btn btn-sm" id="loc-edit-btn">${escHtml(i18n.t('cat.edit'))}</button>
            <button type="button" class="btn btn-sm btn-danger" id="loc-del-btn">${escHtml(i18n.t('cat.delete'))}</button>
          </div>
        </div>
        <div class="panel-body">
          <div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap;margin-bottom:14px;">
            <div style="background:#fff;padding:6px;border-radius:8px;max-width:130px;">${svgRes.svg}</div>
            <div style="flex:1;min-width:180px;">
              <div class="text-small text-muted">${escHtml(i18n.t('loc.notes'))}</div>
              <div>${escHtml(loc.notes || '—')}</div>
              <div class="mono text-small" style="margin-top:8px;">
                ${escHtml(i18n.t('loc.directStock'))}: <strong>${escHtml(loc.direct_stock_text)}</strong> units (${loc.distinct_items} SKUs)
              </div>
            </div>
          </div>

          <h4 style="margin:0 0 8px 0;font-size:13px;">${escHtml(i18n.t('loc.binContents'))} (${items.length})</h4>
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>SKU</th>
                  <th>${escHtml(i18n.t('cat.colName'))}</th>
                  <th class="num">${escHtml(i18n.t('cat.colStock'))}</th>
                </tr>
              </thead>
              <tbody>
                ${items.map((it) => {
                  const binStock = (it.stock_by_location || []).find((sl) => sl.location_id === loc.id);
                  const qtyStr = binStock ? binStock.quantity_text : it.total_stock_text;
                  return `
                    <tr class="clickable" data-open-item="${it.id}">
                      <td class="mono">${escHtml(it.sku)}</td>
                      <td>${escHtml(it.name)}</td>
                      <td class="num" style="font-weight:700;">${escHtml(qtyStr)} ${escHtml(it.unit)}</td>
                    </tr>
                  `;
                }).join('') || `<tr><td colspan="3" class="text-muted">${escHtml(i18n.t('common.noData'))}</td></tr>`}
              </tbody>
            </table>
          </div>
        </div>
      `;

      detailPanel.querySelectorAll('[data-open-item]').forEach((row) => {
        row.addEventListener('click', () => ctx.openItemDrawer(Number(row.getAttribute('data-open-item'))));
      });
      detailPanel.querySelector('#loc-print-btn').addEventListener('click', () => {
        api.downloadLabelsPDF({
          layout: ctx.settings.label_layout || 'thermal_50x25',
          style: 'qr',
          entries: [{ target_type: 'location', id: loc.id, copies: 1 }],
        });
      });
      detailPanel.querySelector('#loc-edit-btn').addEventListener('click', () => openLocationModal(ctx, flat, loc));
      detailPanel.querySelector('#loc-del-btn').addEventListener('click', async () => {
        try {
          await api.deleteLocation(loc.id);
          selectedLocationId = null;
          audio.playSuccess();
          toasts.success(`Deleted ${loc.code}`);
          await ctx.refreshAll();
        } catch (err) {
          audio.playError();
          toasts.error(err.message);
        }
      });
    } catch (err) {
      detailPanel.innerHTML = `<div class="panel-body text-muted">${escHtml(err.message)}</div>`;
    }
  };

  treeContainer.querySelectorAll('.tree-node-row').forEach((row) => {
    row.addEventListener('click', () => selectLocation(Number(row.getAttribute('data-loc-id'))));
  });

  container.querySelector('#loc-filter-input').addEventListener('input', (e) => {
    const q = e.target.value.trim().toLowerCase();
    treeContainer.querySelectorAll('.tree-node-row').forEach((row) => {
      const txt = row.textContent.toLowerCase();
      row.style.display = !q || txt.includes(q) ? '' : 'none';
    });
  });

  container.querySelector('#loc-new-btn').addEventListener('click', () => openLocationModal(ctx, flat, null));

  if (selectedLocationId) {
    await selectLocation(selectedLocationId);
  }
}

function renderTreeList(nodes) {
  if (!nodes || nodes.length === 0) return '';
  return `<ul class="tree-list">
    ${nodes.map((n) => `
      <li>
        <div class="tree-node-row ${n.id === selectedLocationId ? 'selected' : ''}" data-loc-id="${n.id}">
          <div>
            <span class="mono" style="font-weight:700;color:var(--accent);">${escHtml(n.code)}</span>
            <span style="margin-inline-start:6px;font-weight:600;">${escHtml(n.name)}</span>
          </div>
          <div style="display:flex;gap:6px;align-items:center;">
            <span class="badge badge-muted mono">${n.subtree_items} SKUs · ${escHtml(n.subtree_stock_text || n.direct_stock_text)}</span>
          </div>
        </div>
        ${n.children && n.children.length > 0 ? `<div class="tree-children">${renderTreeList(n.children)}</div>` : ''}
      </li>
    `).join('')}
  </ul>`;
}

function openLocationModal(ctx, flatLocations, existing) {
  const isEdit = Boolean(existing && existing.id);
  const loc = existing || {};
  const parentOpts = flatLocations
    .filter((l) => !isEdit || l.id !== loc.id)
    .map((l) => `<option value="${l.id}" ${Number(loc.parent_id) === l.id ? 'selected' : ''}>${escHtml(l.breadcrumb)} (${escHtml(l.code)})</option>`)
    .join('');

  const html = `
    <form id="loc-modal-form" class="form-grid">
      <div>
        <label class="field-label">${escHtml(i18n.t('loc.code'))} *</label>
        <input type="text" name="code" class="mono" required value="${escHtml(loc.code || '')}" placeholder="e.g. A-01-B3" style="width:100%;">
      </div>
      <div>
        <label class="field-label">${escHtml(i18n.t('loc.name'))} *</label>
        <input type="text" name="name" required value="${escHtml(loc.name || '')}" placeholder="e.g. Rack A / Shelf 1 / Bin 3" style="width:100%;">
      </div>
      <div class="form-full">
        <label class="field-label">${escHtml(i18n.t('loc.parent'))}</label>
        <select name="parent_id" style="width:100%;">
          <option value="">${escHtml(i18n.t('loc.rootNone'))}</option>
          ${parentOpts}
        </select>
      </div>
      <div class="form-full">
        <label class="field-label">${escHtml(i18n.t('loc.notes'))}</label>
        <textarea name="notes" rows="2" style="width:100%;">${escHtml(loc.notes || '')}</textarea>
      </div>
      <div class="form-full" style="display:flex;justify-content:flex-end;gap:8px;margin-top:8px;">
        <button type="button" class="btn" id="loc-cancel-btn">${escHtml(i18n.t('common.cancel'))}</button>
        <button type="submit" class="btn btn-primary">${escHtml(i18n.t('common.save'))}</button>
      </div>
    </form>
  `;

  ctx.openModal(isEdit ? `Edit ${loc.code}` : i18n.t('loc.newLocation'), html, (modalEl) => {
    modalEl.querySelector('#loc-cancel-btn').addEventListener('click', () => ctx.closeModal());
    modalEl.querySelector('#loc-modal-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const payload = {
        code: String(fd.get('code') || '').trim(),
        name: String(fd.get('name') || '').trim(),
        parent_id: fd.get('parent_id') ? Number(fd.get('parent_id')) : null,
        notes: String(fd.get('notes') || '').trim(),
      };
      try {
        const saved = isEdit
          ? await api.updateLocation(loc.id, payload)
          : await api.createLocation(payload);
        selectedLocationId = saved.id;
        audio.playSuccess();
        ctx.closeModal();
        toasts.success(isEdit ? `Updated ${saved.code}` : `Created ${saved.code}`);
        await ctx.refreshAll();
      } catch (err) {
        audio.playError();
        toasts.error(err.message);
      }
    });
  });
}
