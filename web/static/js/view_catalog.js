import { api } from './api.js';
import { i18n, escHtml } from './i18n.js';
import { audio, toasts } from './audio_toast.js';

const catalogState = {
  q: '',
  category: '',
  location_id: '',
  low_stock: false,
  expiring: false,
  include_archived: false,
  attr_key: '',
  attr_val: '',
};

let searchTimer = null;

export async function renderCatalog(container, ctx) {
  const [attrRes] = await Promise.all([
    api.discoverAttributes().catch(() => ({ attributes: [] })),
  ]);
  const facets = attrRes.attributes || [];
  const locOptions = (ctx.locations || [])
    .map((l) => `<option value="${l.id}" ${String(l.id) === String(catalogState.location_id) ? 'selected' : ''}>${escHtml(l.code)} — ${escHtml(l.name)}</option>`)
    .join('');

  container.innerHTML = `
    <div class="view-header">
      <h1 class="view-title">${escHtml(i18n.t('cat.title'))}</h1>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button type="button" class="btn btn-primary" id="cat-new-item-btn">${escHtml(i18n.t('cat.newItem'))}</button>
      </div>
    </div>

    <div class="panel" style="margin-bottom:16px;">
      <div class="panel-body">
        <div class="toolbar" style="margin-bottom:8px;">
          <input type="text" id="cat-search-input" value="${escHtml(catalogState.q)}"
                 placeholder="${escHtml(i18n.t('cat.searchPlaceholder'))}" style="flex:1 1 260px;min-width:200px;">
          <select id="cat-category-select">
            <option value="">${escHtml(i18n.t('cat.allCategories'))}</option>
          </select>
          <select id="cat-location-select">
            <option value="">${escHtml(i18n.t('cat.allLocations'))}</option>
            ${locOptions}
          </select>
          <input type="text" id="cat-attr-key" list="cat-attr-keys-list" value="${escHtml(catalogState.attr_key)}"
                 placeholder="${escHtml(i18n.t('cat.attrKey'))}" style="width:165px;">
          <datalist id="cat-attr-keys-list">
            ${facets.map((f) => `<option value="${escHtml(f.key)}">${escHtml(f.key)} (${f.item_count})</option>`).join('')}
          </datalist>
          <input type="text" id="cat-attr-val" value="${escHtml(catalogState.attr_val)}"
                 placeholder="${escHtml(i18n.t('cat.attrVal'))}" style="width:140px;">
        </div>
        <div style="display:flex;gap:16px;flex-wrap:wrap;align-items:center;">
          <label class="checkbox-inline">
            <input type="checkbox" id="cat-low-stock-chk" ${catalogState.low_stock ? 'checked' : ''}>
            <span>${escHtml(i18n.t('cat.filterLowStock'))}</span>
          </label>
          <label class="checkbox-inline">
            <input type="checkbox" id="cat-expiring-chk" ${catalogState.expiring ? 'checked' : ''}>
            <span>${escHtml(i18n.t('cat.filterExpiring'))}</span>
          </label>
          <label class="checkbox-inline">
            <input type="checkbox" id="cat-archived-chk" ${catalogState.include_archived ? 'checked' : ''}>
            <span>${escHtml(i18n.t('cat.filterArchived'))}</span>
          </label>
          <span id="cat-result-count" class="text-small text-muted mono" style="margin-inline-start:auto;"></span>
        </div>
      </div>
    </div>

    <div class="panel">
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>${escHtml(i18n.t('cat.colSku'))}</th>
              <th>${escHtml(i18n.t('cat.colName'))}</th>
              <th>${escHtml(i18n.t('cat.colCategory'))}</th>
              <th>${escHtml(i18n.t('cat.colLocation'))}</th>
              <th class="num">${escHtml(i18n.t('cat.colStock'))}</th>
              <th class="num">${escHtml(i18n.t('cat.colMin'))}</th>
              <th class="num">${escHtml(i18n.t('cat.colCost'))}</th>
              <th>${escHtml(i18n.t('cat.colStatus'))}</th>
              <th style="text-align:end;">${escHtml(i18n.t('common.actions'))}</th>
            </tr>
          </thead>
          <tbody id="cat-table-body">
            <tr><td colspan="9" class="text-muted">Loading…</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  `;

  const tbody = container.querySelector('#cat-table-body');
  const catSelect = container.querySelector('#cat-category-select');
  const countEl = container.querySelector('#cat-result-count');

  const loadRows = async () => {
    const res = await api.listItems({
      q: catalogState.q,
      category: catalogState.category,
      location_id: catalogState.location_id,
      low_stock: catalogState.low_stock,
      expiring: catalogState.expiring,
      include_archived: catalogState.include_archived,
      attr_key: catalogState.attr_key,
      attr_val: catalogState.attr_val,
    });

    const cats = res.categories || [];
    catSelect.innerHTML = `<option value="">${escHtml(i18n.t('cat.allCategories'))}</option>` +
      cats.map((c) => `<option value="${escHtml(c)}" ${c === catalogState.category ? 'selected' : ''}>${escHtml(c)}</option>`).join('');

    const items = res.items || [];
    countEl.textContent = `${items.length} items`;

    if (items.length === 0) {
      tbody.innerHTML = `<tr><td colspan="9" class="text-muted">${escHtml(i18n.t('common.noData'))}</td></tr>`;
      return;
    }

    tbody.innerHTML = items.map((it) => {
      const statusBadge = renderStatusBadge(it);
      const attrChips = Object.entries(it.attributes || {})
        .slice(0, 3)
        .map(([k, v]) => `<span class="attr-chip">${escHtml(k)}: ${escHtml(v)}</span>`)
        .join('');
      const primaryBin = it.default_location_code || (it.stock_by_location && it.stock_by_location[0]?.location_code) || 'MAIN';

      return `
        <tr class="clickable" data-item-id="${it.id}">
          <td>
            <div class="mono" style="font-weight:700;">${escHtml(it.sku)}</div>
            ${it.barcode ? `<div class="mono text-small text-muted">${escHtml(it.barcode)}</div>` : ''}
          </td>
          <td>
            <div style="font-weight:600;">${escHtml(it.name)}</div>
            <div style="margin-top:2px;">${attrChips}${it.expiry_date ? `<span class="attr-chip">EXP: ${escHtml(it.expiry_date)}</span>` : ''}</div>
          </td>
          <td>${escHtml(it.category || '—')}</td>
          <td class="mono">${escHtml(primaryBin)}</td>
          <td class="num" style="font-weight:700;">${escHtml(it.total_stock_text)} <span class="text-muted text-small">${escHtml(it.unit)}</span></td>
          <td class="num text-muted">${escHtml(it.min_stock_text)}</td>
          <td class="num">${escHtml(i18n.formatMoneyMillis(it.unit_cost_millis, ctx.settings.currency))}</td>
          <td>${statusBadge}</td>
          <td style="text-align:end;">
            <button type="button" class="btn btn-sm" data-edit-item="${it.id}">${escHtml(i18n.t('cat.edit'))}</button>
          </td>
        </tr>
      `;
    }).join('');

    tbody.querySelectorAll('tr[data-item-id]').forEach((row) => {
      row.addEventListener('click', (e) => {
        if (e.target.closest('button')) return;
        openItemDrawer(ctx, Number(row.getAttribute('data-item-id')));
      });
    });
    tbody.querySelectorAll('[data-edit-item]').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const itemId = Number(btn.getAttribute('data-edit-item'));
        const res = await api.getItem(itemId);
        openItemModal(ctx, res.item);
      });
    });
  };

  container.querySelector('#cat-new-item-btn').addEventListener('click', () => openItemModal(ctx, null));
  container.querySelector('#cat-search-input').addEventListener('input', (e) => {
    catalogState.q = e.target.value;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(loadRows, 120);
  });
  catSelect.addEventListener('change', (e) => {
    catalogState.category = e.target.value;
    loadRows();
  });
  container.querySelector('#cat-location-select').addEventListener('change', (e) => {
    catalogState.location_id = e.target.value;
    loadRows();
  });
  container.querySelector('#cat-attr-key').addEventListener('input', (e) => {
    catalogState.attr_key = e.target.value;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(loadRows, 150);
  });
  container.querySelector('#cat-attr-val').addEventListener('input', (e) => {
    catalogState.attr_val = e.target.value;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(loadRows, 150);
  });
  container.querySelector('#cat-low-stock-chk').addEventListener('change', (e) => {
    catalogState.low_stock = e.target.checked;
    loadRows();
  });
  container.querySelector('#cat-expiring-chk').addEventListener('change', (e) => {
    catalogState.expiring = e.target.checked;
    loadRows();
  });
  container.querySelector('#cat-archived-chk').addEventListener('change', (e) => {
    catalogState.include_archived = e.target.checked;
    loadRows();
  });

  await loadRows();
}

function renderStatusBadge(it) {
  if (it.archived) return `<span class="badge badge-muted">ARCHIVED</span>`;
  if (it.expiry_status === 'EXPIRED') return `<span class="badge badge-expired">${escHtml(i18n.t('cat.statusExpired'))}</span>`;
  if (it.total_stock_millis <= 0) return `<span class="badge badge-out">${escHtml(i18n.t('cat.statusOut'))}</span>`;
  if (it.is_low_stock) return `<span class="badge badge-low">${escHtml(i18n.t('cat.statusLow'))}</span>`;
  if (it.expiry_status === 'EXPIRING_SOON') return `<span class="badge badge-expiring">${escHtml(i18n.t('cat.statusExpiring'))}</span>`;
  return `<span class="badge badge-ok">${escHtml(i18n.t('cat.statusOk'))}</span>`;
}

export function openItemModal(ctx, existingOrPrefill = null) {
  const isEdit = Boolean(existingOrPrefill && existingOrPrefill.id);
  const item = existingOrPrefill || {};
  const locOpts = (ctx.locations || [])
    .map((l) => `<option value="${l.id}" ${Number(item.default_location_id || item.opening_location_id) === l.id ? 'selected' : ''}>${escHtml(l.code)} — ${escHtml(l.name)}</option>`)
    .join('');
  const supOpts = (ctx.suppliers || [])
    .map((s) => `<option value="${s.id}" ${Number(item.supplier_id) === s.id ? 'selected' : ''}>${escHtml(s.name)}</option>`)
    .join('');

  const attrEntries = Object.entries(item.attributes || {});
  const initialAttrsHtml = attrEntries.length > 0
    ? attrEntries.map(([k, v]) => renderAttrRow(k, v)).join('')
    : renderAttrRow('', '');

  const bodyHtml = `
    <form id="item-modal-form" class="form-grid">
      <div>
        <label class="field-label">SKU (auto if blank)</label>
        <input type="text" name="sku" class="mono" value="${escHtml(item.sku || '')}" placeholder="e.g. MCU-ESP32-S3" style="width:100%;">
      </div>
      <div>
        <label class="field-label">Barcode (EAN / UPC / Code128)</label>
        <input type="text" name="barcode" class="mono" value="${escHtml(item.barcode || '')}" placeholder="Scan or leave blank" style="width:100%;">
      </div>
      <div class="form-full">
        <label class="field-label">Item Name *</label>
        <input type="text" name="name" required value="${escHtml(item.name || '')}" placeholder="e.g. 10kΩ 1% 0805 Resistor" style="width:100%;">
      </div>
      <div>
        <label class="field-label">Category</label>
        <input type="text" name="category" value="${escHtml(item.category || '')}" placeholder="e.g. Passives, Cables" style="width:100%;">
      </div>
      <div>
        <label class="field-label">Unit of Measure</label>
        <input type="text" name="unit" value="${escHtml(item.unit || ctx.settings.default_unit || 'pcs')}" placeholder="pcs, m, kg, L, roll" style="width:100%;">
      </div>
      <div>
        <label class="field-label">Min Stock Threshold</label>
        <input type="text" name="min_stock" class="mono" value="${escHtml(item.min_stock_text || '0')}" style="width:100%;">
      </div>
      <div>
        <label class="field-label">Unit Cost</label>
        <input type="text" name="unit_cost" class="mono" value="${escHtml(item.unit_cost_text || '0')}" style="width:100%;">
      </div>
      <div>
        <label class="field-label">Default Location Bin</label>
        <select name="default_location_id" style="width:100%;">
          <option value="">— Primary / MAIN —</option>
          ${locOpts}
        </select>
      </div>
      <div>
        <label class="field-label">Supplier</label>
        <select name="supplier_id" style="width:100%;">
          <option value="">— None —</option>
          ${supOpts}
        </select>
      </div>
      <div>
        <label class="field-label">Lot / Batch Number</label>
        <input type="text" name="lot_number" class="mono" value="${escHtml(item.lot_number || '')}" style="width:100%;">
      </div>
      <div>
        <label class="field-label">Expiry / Calibration Date</label>
        <input type="date" name="expiry_date" value="${escHtml(item.expiry_date || '')}" style="width:100%;">
      </div>
      ${!isEdit ? `
        <div>
          <label class="field-label">Opening Stock Quantity (IN)</label>
          <input type="text" name="opening_quantity" class="mono" value="0" style="width:100%;">
        </div>
        <div>
          <label class="field-label">Opening Stock Bin</label>
          <select name="opening_location_id" style="width:100%;">
            <option value="">— Use Default / MAIN —</option>
            ${locOpts}
          </select>
        </div>` : ''}
      <div class="form-full">
        <label class="field-label">Description</label>
        <textarea name="description" rows="2" style="width:100%;">${escHtml(item.description || '')}</textarea>
      </div>
      <div class="form-full">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
          <label class="field-label" style="margin:0;">${escHtml(i18n.t('cat.attributesTitle'))}</label>
          <button type="button" class="btn btn-sm" id="add-attr-row-btn">+ Add Field</button>
        </div>
        <div id="attr-rows-wrap" style="display:flex;flex-direction:column;gap:6px;">${initialAttrsHtml}</div>
      </div>
      <div class="form-full">
        <label class="field-label">Item Photo Thumbnail (Optional, stored offline in DB)</label>
        <input type="file" id="item-photo-file" accept="image/*">
        <input type="hidden" name="photo_data" id="item-photo-data" value="${escHtml(item.photo_data || '')}">
      </div>
      <div class="form-full" style="display:flex;justify-content:flex-end;gap:8px;margin-top:8px;">
        <button type="button" class="btn" id="item-modal-cancel">${escHtml(i18n.t('common.cancel'))}</button>
        <button type="submit" class="btn btn-primary">${escHtml(i18n.t('common.save'))}</button>
      </div>
    </form>
  `;

  ctx.openModal(isEdit ? `Edit ${item.sku}` : i18n.t('cat.newItem'), bodyHtml, (modalEl) => {
    const attrWrap = modalEl.querySelector('#attr-rows-wrap');
    modalEl.querySelector('#add-attr-row-btn').addEventListener('click', () => {
      attrWrap.insertAdjacentHTML('beforeend', renderAttrRow('', ''));
      bindAttrRemove(attrWrap);
    });
    bindAttrRemove(attrWrap);

    modalEl.querySelector('#item-photo-file').addEventListener('change', async (e) => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      try {
        const dataUrl = await compressImageToDataURL(f, 320);
        modalEl.querySelector('#item-photo-data').value = dataUrl;
        toasts.success('Photo attached', 'Compressed thumbnail ready to save.');
      } catch (err) {
        toasts.error(err.message);
      }
    });

    modalEl.querySelector('#item-modal-cancel').addEventListener('click', () => ctx.closeModal());

    modalEl.querySelector('#item-modal-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const attrs = {};
      attrWrap.querySelectorAll('.attr-row').forEach((r) => {
        const k = r.querySelector('.attr-k').value.trim();
        const v = r.querySelector('.attr-v').value.trim();
        if (k && v) attrs[k] = v;
      });

      const payload = {
        sku: String(fd.get('sku') || '').trim(),
        barcode: String(fd.get('barcode') || '').trim(),
        name: String(fd.get('name') || '').trim(),
        description: String(fd.get('description') || '').trim(),
        category: String(fd.get('category') || '').trim(),
        unit: String(fd.get('unit') || 'pcs').trim(),
        min_stock: String(fd.get('min_stock') || '0').trim(),
        unit_cost: String(fd.get('unit_cost') || '0').trim(),
        default_location_id: fd.get('default_location_id') ? Number(fd.get('default_location_id')) : null,
        supplier_id: fd.get('supplier_id') ? Number(fd.get('supplier_id')) : null,
        lot_number: String(fd.get('lot_number') || '').trim(),
        expiry_date: String(fd.get('expiry_date') || '').trim(),
        photo_data: String(fd.get('photo_data') || '').trim(),
        attributes: attrs,
        archived: Boolean(item.archived),
        operator: api.operator,
      };
      if (!isEdit) {
        payload.opening_quantity = String(fd.get('opening_quantity') || '0').trim();
        payload.opening_location_id = fd.get('opening_location_id') ? Number(fd.get('opening_location_id')) : null;
      }

      try {
        const saved = isEdit
          ? await api.updateItem(item.id, payload)
          : await api.createItem(payload);
        audio.playSuccess();
        ctx.closeModal();
        toasts.success(isEdit ? `Updated ${saved.sku}` : `Created ${saved.sku}`, saved.name);
        await ctx.refreshAll();
      } catch (err) {
        audio.playError();
        toasts.error(err.message);
      }
    });
  });
}

export async function openItemDrawer(ctx, itemId) {
  const res = await api.getItem(itemId);
  const it = res.item;
  const txs = res.transactions || [];
  let svgStyle = 'code128';

  const locOpts = (ctx.locations || [])
    .map((l) => `<option value="${l.id}">${escHtml(l.code)} — ${escHtml(l.name)}</option>`)
    .join('');

  const bodyHtml = `
    <div style="display:flex;gap:12px;align-items:flex-start;margin-bottom:14px;">
      ${it.photo_data ? `<img src="${escHtml(it.photo_data)}" alt="" style="width:76px;height:76px;object-fit:cover;border-radius:2px;border:1px solid var(--border-subtle);">` : ''}
      <div style="flex:1;">
        <div class="mono text-small text-muted">${escHtml(it.sku)} ${it.barcode ? '· ' + escHtml(it.barcode) : ''}</div>
        <h2 style="margin:2px 0 4px 0;font-size:18px;">${escHtml(it.name)}</h2>
        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
          ${renderStatusBadge(it)}
          <span class="badge badge-muted">${escHtml(it.total_stock_text)} ${escHtml(it.unit)}</span>
          <span class="badge badge-muted">${escHtml(i18n.formatMoneyMillis(it.unit_cost_millis, ctx.settings.currency))}</span>
        </div>
      </div>
    </div>

    ${it.description ? `<p class="text-muted text-small" style="margin-top:0;">${escHtml(it.description)}</p>` : ''}

    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:14px;">
      <button type="button" class="btn btn-sm" id="drw-edit-btn">${escHtml(i18n.t('cat.edit'))}</button>
      <button type="button" class="btn btn-sm" id="drw-gen-barcode-btn">${escHtml(i18n.t('cat.genBarcode'))}</button>
      <button type="button" class="btn btn-sm" id="drw-toggle-archive-btn">${escHtml(it.archived ? i18n.t('cat.restore') : i18n.t('cat.archive'))}</button>
      <button type="button" class="btn btn-sm btn-danger" id="drw-delete-btn">${escHtml(i18n.t('cat.delete'))}</button>
    </div>

    <div class="panel" style="margin-bottom:14px;">
      <div class="panel-header">
        <h4 class="panel-title">Barcode / QR Label</h4>
        <div style="display:flex;gap:4px;">
          <button type="button" class="btn btn-sm" data-svg-style="code128">Code128</button>
          <button type="button" class="btn btn-sm" data-svg-style="qr">QR</button>
        </div>
      </div>
      <div class="panel-body" id="drw-svg-box" style="background:#ffffff;text-align:center;padding:10px;">Loading SVG…</div>
    </div>

    <div class="panel" style="margin-bottom:14px;">
      <div class="panel-header"><h4 class="panel-title">${escHtml(i18n.t('cat.moveStock'))}</h4></div>
      <form id="drw-move-form" class="panel-body form-grid">
        <div>
          <label class="field-label">Type</label>
          <select name="tx_type" id="drw-tx-type" style="width:100%;">
            <option value="IN">IN (+)</option>
            <option value="OUT">OUT (-)</option>
            <option value="TRANSFER">TRANSFER (Bin to Bin)</option>
            <option value="ADJUST">ADJUST (Physical Count)</option>
          </select>
        </div>
        <div>
          <label class="field-label">${escHtml(i18n.t('scan.qty'))} (${escHtml(it.unit)})</label>
          <input type="text" name="quantity" class="mono" value="1" required style="width:100%;">
        </div>
        <div id="drw-from-wrap" class="hidden">
          <label class="field-label">${escHtml(i18n.t('scan.fromLoc'))}</label>
          <select name="from_location_id" style="width:100%;">${locOpts}</select>
        </div>
        <div id="drw-to-wrap">
          <label class="field-label">${escHtml(i18n.t('scan.toLoc'))}</label>
          <select name="to_location_id" style="width:100%;">${locOpts}</select>
        </div>
        <div class="form-full">
          <label class="field-label">${escHtml(i18n.t('led.colReason'))}</label>
          <input type="text" name="reason" placeholder="Reason or job note…" style="width:100%;">
        </div>
        <div class="form-full" style="text-align:end;">
          <button type="submit" class="btn btn-primary">${escHtml(i18n.t('common.confirm'))}</button>
        </div>
      </form>
    </div>

    <div class="panel" style="margin-bottom:14px;">
      <div class="panel-header"><h4 class="panel-title">${escHtml(i18n.t('cat.stockByBin'))}</h4></div>
      <div class="table-wrap">
        <table class="data-table">
          <tbody>
            ${(it.stock_by_location || []).map((sl) => `
              <tr>
                <td class="mono" style="font-weight:700;">${escHtml(sl.location_code)}</td>
                <td>${escHtml(sl.location_name)}</td>
                <td class="num" style="font-weight:700;">${escHtml(sl.quantity_text)} ${escHtml(it.unit)}</td>
              </tr>
            `).join('') || `<tr><td colspan="3" class="text-muted">0 ${escHtml(it.unit)}</td></tr>`}
          </tbody>
        </table>
      </div>
    </div>

    <div class="panel" style="margin-bottom:14px;">
      <div class="panel-header"><h4 class="panel-title">${escHtml(i18n.t('cat.aliasesTitle'))}</h4></div>
      <div class="panel-body">
        <div style="display:flex;flex-direction:column;gap:6px;margin-bottom:10px;">
          ${(it.aliases || []).map((al) => `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:4px 8px;border:1px solid var(--border-subtle);border-radius:2px;">
              <div><span class="mono" style="font-weight:700;">${escHtml(al.code)}</span> <span class="badge badge-muted">${escHtml(al.alias_type)}</span></div>
              <button type="button" class="btn btn-sm btn-ghost" data-del-alias="${al.id}">Delete</button>
            </div>
          `).join('') || `<div class="text-small text-muted">${escHtml(i18n.t('common.noData'))}</div>`}
        </div>
        <form id="drw-alias-form" style="display:flex;gap:6px;flex-wrap:wrap;">
          <input type="text" name="code" class="mono" placeholder="EAN / Mouser / QR code" required style="flex:1;min-width:140px;">
          <select name="alias_type">
            <option value="SUPPLIER_PART">Supplier Part</option>
            <option value="EAN">EAN / UPC</option>
            <option value="INTERNAL_QR">Internal QR</option>
            <option value="LEGACY_SKU">Legacy SKU</option>
          </select>
          <button type="submit" class="btn btn-sm btn-primary">${escHtml(i18n.t('cat.addAlias'))}</button>
        </form>
      </div>
    </div>

    <div class="panel">
      <div class="panel-header"><h4 class="panel-title">Recent History (${txs.length})</h4></div>
      <div class="table-wrap">
        <table class="data-table">
          <tbody>
            ${txs.slice(0, 12).map((tx) => `
              <tr>
                <td><span class="badge badge-${escHtml(tx.tx_type)}">${escHtml(tx.tx_type)}</span></td>
                <td class="num" style="font-weight:700;">${escHtml(tx.delta_text || tx.quantity_text)}</td>
                <td class="num text-muted">${escHtml(tx.balance_after_text)}</td>
                <td class="text-small text-muted">${escHtml(tx.reason)}<br>${escHtml(i18n.formatDateTime(tx.created_at))}</td>
              </tr>
            `).join('') || `<tr><td colspan="4" class="text-muted">${escHtml(i18n.t('common.noData'))}</td></tr>`}
          </tbody>
        </table>
      </div>
    </div>
  `;

  ctx.openDrawer(`${it.sku} — ${it.name}`, bodyHtml, async (drawerEl) => {
    const loadSVG = async (style) => {
      svgStyle = style;
      try {
        const svgRes = await api.labelSVG({ target_type: 'item', id: it.id, style });
        drawerEl.querySelector('#drw-svg-box').innerHTML = svgRes.svg;
      } catch (err) {
        drawerEl.querySelector('#drw-svg-box').textContent = err.message;
      }
    };
    loadSVG(svgStyle);

    drawerEl.querySelectorAll('[data-svg-style]').forEach((btn) => {
      btn.addEventListener('click', () => loadSVG(btn.getAttribute('data-svg-style')));
    });

    const txTypeSel = drawerEl.querySelector('#drw-tx-type');
    const fromWrap = drawerEl.querySelector('#drw-from-wrap');
    const toWrap = drawerEl.querySelector('#drw-to-wrap');
    const syncLocVisibility = () => {
      const t = txTypeSel.value;
      fromWrap.classList.toggle('hidden', t !== 'OUT' && t !== 'TRANSFER');
      toWrap.classList.toggle('hidden', t === 'OUT');
    };
    txTypeSel.addEventListener('change', syncLocVisibility);
    syncLocVisibility();

    drawerEl.querySelector('#drw-move-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const txType = String(fd.get('tx_type'));
      try {
        const created = await api.recordMovement({
          item_id: it.id,
          tx_type: txType,
          adjust_mode: txType === 'ADJUST' ? 'TARGET' : '',
          quantity: String(fd.get('quantity')),
          from_location_id: fd.get('from_location_id') ? Number(fd.get('from_location_id')) : null,
          to_location_id: fd.get('to_location_id') ? Number(fd.get('to_location_id')) : null,
          reason: String(fd.get('reason') || ''),
          operator: api.operator,
        });
        audio.playSuccess();
        toasts.success(`${created.tx_type} ${created.delta_text}`, it.sku, async () => {
          await api.undoTransaction(created.id);
          await ctx.refreshAll();
          await openItemDrawer(ctx, it.id);
        });
        await ctx.refreshAll();
        await openItemDrawer(ctx, it.id);
      } catch (err) {
        audio.playError();
        toasts.error(err.message);
      }
    });

    drawerEl.querySelector('#drw-alias-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        await api.addItemAlias(it.id, {
          code: String(fd.get('code')),
          alias_type: String(fd.get('alias_type')),
        });
        audio.playSuccess();
        await openItemDrawer(ctx, it.id);
      } catch (err) {
        toasts.error(err.message);
      }
    });

    drawerEl.querySelectorAll('[data-del-alias]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await api.deleteItemAlias(it.id, Number(btn.getAttribute('data-del-alias')));
        await openItemDrawer(ctx, it.id);
      });
    });

    drawerEl.querySelector('#drw-edit-btn').addEventListener('click', () => {
      ctx.closeDrawer();
      openItemModal(ctx, it);
    });

    drawerEl.querySelector('#drw-gen-barcode-btn').addEventListener('click', async () => {
      await api.assignInternalBarcode(it.id);
      audio.playSuccess();
      toasts.success('Generated KRT Barcode');
      await ctx.refreshAll();
      await openItemDrawer(ctx, it.id);
    });

    drawerEl.querySelector('#drw-toggle-archive-btn').addEventListener('click', async () => {
      await api.archiveItem(it.id, !it.archived);
      ctx.closeDrawer();
      await ctx.refreshAll();
    });

    drawerEl.querySelector('#drw-delete-btn').addEventListener('click', async () => {
      try {
        await api.deleteItem(it.id, false);
        ctx.closeDrawer();
        toasts.success(`Deleted ${it.sku}`);
        await ctx.refreshAll();
      } catch (err) {
        toasts.error(err.message);
      }
    });
  });
}

function renderAttrRow(k, v) {
  return `
    <div class="attr-row" style="display:flex;gap:6px;align-items:center;">
      <input type="text" class="attr-k mono" value="${escHtml(k)}" placeholder="Key (e.g. voltage)" style="flex:1;">
      <input type="text" class="attr-v" value="${escHtml(v)}" placeholder="Value (e.g. 3.3V)" style="flex:1;">
      <button type="button" class="btn btn-sm btn-ghost attr-rm-btn">Remove</button>
    </div>
  `;
}

function bindAttrRemove(wrap) {
  wrap.querySelectorAll('.attr-rm-btn').forEach((btn) => {
    btn.onclick = () => btn.closest('.attr-row').remove();
  });
}

function compressImageToDataURL(file, maxDim) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image format'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const c2d = canvas.getContext('2d');
        c2d.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}
