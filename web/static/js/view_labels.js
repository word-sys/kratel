import { api } from './api.js';
import { i18n, escHtml } from './i18n.js';
import { audio, toasts } from './audio_toast.js';

const labelState = {
  layout: 'thermal_50x25',
  style: 'code128',
  showBorders: true,
  queue: [], // [{ key, target_type, id, code, title, subtitle, copies }]
};

export async function renderLabels(container, ctx) {
  const [layoutsRes, itemsRes, kitsRes] = await Promise.all([
    api.labelLayouts(),
    api.listItems({}),
    api.listKits(),
  ]);

  const layouts = layoutsRes.layouts || [];
  const items = itemsRes.items || [];
  const locations = ctx.locations || [];
  const kits = kitsRes.kits || [];

  if (labelState.layout === 'thermal_50x25' && ctx.settings.label_layout) {
    labelState.layout = ctx.settings.label_layout;
  }

  // Pre-seed queue with first 2 items on first visit so Label Studio shows an instant live preview
  if (labelState.queue.length === 0 && items.length > 0) {
    items.slice(0, 2).forEach((it) => {
      labelState.queue.push({
        key: `item-${it.id}`,
        target_type: 'item',
        id: it.id,
        code: it.barcode || it.sku,
        title: it.name,
        subtitle: `SKU: ${it.sku}`,
        copies: 1,
      });
    });
  }

  container.innerHTML = `
    <div class="view-header">
      <h1 class="view-title">${escHtml(i18n.t('lbl.title'))}</h1>
      <div style="display:flex;gap:8px;">
        <button type="button" class="btn btn-primary" id="lbl-download-pdf-btn">${escHtml(i18n.t('lbl.downloadPdf'))}</button>
      </div>
    </div>

    <div class="split-grid">
      <div class="panel">
        <div class="panel-header"><h3 class="panel-title">Select Items, Bins & Kits</h3></div>
        <div class="panel-body">
          <div class="form-grid" style="margin-bottom:14px;">
            <div>
              <label class="field-label">${escHtml(i18n.t('lbl.layout'))}</label>
              <select id="lbl-layout-sel" style="width:100%;">
                ${layouts.map((ly) => `<option value="${escHtml(ly.id)}" ${ly.id === labelState.layout ? 'selected' : ''}>${escHtml(ly.name)}</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="field-label">Symbology</label>
              <select id="lbl-style-sel" style="width:100%;">
                <option value="code128" ${labelState.style === 'code128' ? 'selected' : ''}>${escHtml(i18n.t('lbl.styleCode128'))}</option>
                <option value="qr" ${labelState.style === 'qr' ? 'selected' : ''}>${escHtml(i18n.t('lbl.styleQr'))}</option>
              </select>
            </div>
          </div>

          <label class="checkbox-inline" style="margin-bottom:14px;">
            <input type="checkbox" id="lbl-borders-chk" ${labelState.showBorders ? 'checked' : ''}>
            <span>${escHtml(i18n.t('lbl.showBorders'))}</span>
          </label>

          <input type="text" id="lbl-picker-filter" placeholder="Search items, bins, or kits to add…" style="width:100%;margin-bottom:10px;">

          <div style="max-height:360px;overflow-y:auto;border:1px solid var(--border-subtle);border-radius:2px;">
            <table class="data-table">
              <tbody id="lbl-picker-body">
                ${items.map((it) => `
                  <tr data-pick-txt="${escHtml((it.sku + ' ' + it.name + ' ' + it.barcode).toLowerCase())}">
                    <td>
                      <div style="font-weight:600;">${escHtml(it.name)}</div>
                      <div class="mono text-small text-muted">ITEM · ${escHtml(it.sku)} · ${escHtml(it.barcode || it.sku)}</div>
                    </td>
                    <td style="text-align:end;">
                      <button type="button" class="btn btn-sm" data-add-entry="item" data-id="${it.id}"
                              data-code="${escHtml(it.barcode || it.sku)}" data-title="${escHtml(it.name)}" data-sub="SKU: ${escHtml(it.sku)}">+</button>
                    </td>
                  </tr>
                `).join('')}
                ${locations.map((loc) => `
                  <tr data-pick-txt="${escHtml((loc.code + ' ' + loc.name).toLowerCase())}">
                    <td>
                      <div style="font-weight:600;">${escHtml(loc.name)}</div>
                      <div class="mono text-small text-muted">BIN · ${escHtml(loc.scan_barcode)}</div>
                    </td>
                    <td style="text-align:end;">
                      <button type="button" class="btn btn-sm" data-add-entry="location" data-id="${loc.id}"
                              data-code="${escHtml(loc.scan_barcode)}" data-title="${escHtml(loc.name)}" data-sub="${escHtml(loc.breadcrumb)}">+</button>
                    </td>
                  </tr>
                `).join('')}
                ${kits.map((k) => `
                  <tr data-pick-txt="${escHtml((k.code + ' ' + k.name).toLowerCase())}">
                    <td>
                      <div style="font-weight:600;">${escHtml(k.name)}</div>
                      <div class="mono text-small text-muted">KIT · ${escHtml(k.barcode)}</div>
                    </td>
                    <td style="text-align:end;">
                      <button type="button" class="btn btn-sm" data-add-entry="kit" data-id="${k.id}"
                              data-code="${escHtml(k.barcode)}" data-title="${escHtml(k.name)}" data-sub="KIT: ${escHtml(k.code)}">+</button>
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div style="display:flex;flex-direction:column;gap:16px;">
        <div class="panel">
          <div class="panel-header">
            <h3 class="panel-title">Print Queue (<span id="lbl-total-count">0</span> labels)</h3>
            <button type="button" class="btn btn-sm btn-ghost" id="lbl-clear-btn">Clear</button>
          </div>
          <div class="table-wrap">
            <table class="data-table">
              <tbody id="lbl-queue-body"></tbody>
            </table>
          </div>
        </div>

        <div class="panel">
          <div class="panel-header">
            <h3 class="panel-title">${escHtml(i18n.t('lbl.preview'))}</h3>
          </div>
          <div class="panel-body">
            <div id="lbl-preview-grid" class="label-preview-grid"></div>
          </div>
        </div>
      </div>
    </div>
  `;

  const queueBody = container.querySelector('#lbl-queue-body');
  const previewGrid = container.querySelector('#lbl-preview-grid');
  const totalCountEl = container.querySelector('#lbl-total-count');

  const refreshQueueAndPreview = async () => {
    const totalCopies = labelState.queue.reduce((acc, q) => acc + Number(q.copies || 1), 0);
    totalCountEl.textContent = String(totalCopies);

    if (labelState.queue.length === 0) {
      queueBody.innerHTML = `<tr><td class="text-muted">${escHtml(i18n.t('common.noData'))}</td></tr>`;
      previewGrid.innerHTML = `<div class="text-muted text-small">Add items or storage bins on the left to preview labels.</div>`;
      return;
    }

    queueBody.innerHTML = labelState.queue.map((entry, idx) => `
      <tr>
        <td>
          <div style="font-weight:600;">${escHtml(entry.title)}</div>
          <div class="mono text-small text-muted">${escHtml(entry.code)}</div>
        </td>
        <td style="width:110px;">
          <input type="number" min="1" max="500" value="${entry.copies}" class="mono lbl-copy-input" data-q-idx="${idx}" style="width:74px;">
        </td>
        <td style="text-align:end;width:48px;">
          <button type="button" class="btn btn-sm btn-ghost" data-q-rm="${idx}">Remove</button>
        </td>
      </tr>
    `).join('');

    queueBody.querySelectorAll('.lbl-copy-input').forEach((inp) => {
      inp.addEventListener('change', () => {
        const idx = Number(inp.getAttribute('data-q-idx'));
        labelState.queue[idx].copies = Math.max(1, Math.min(500, Number(inp.value) || 1));
        totalCountEl.textContent = String(labelState.queue.reduce((acc, q) => acc + Number(q.copies || 1), 0));
      });
    });
    queueBody.querySelectorAll('[data-q-rm]').forEach((btn) => {
      btn.addEventListener('click', () => {
        labelState.queue.splice(Number(btn.getAttribute('data-q-rm')), 1);
        refreshQueueAndPreview();
      });
    });

    // Render up to 6 live vector SVG previews
    const sample = labelState.queue.slice(0, 6);
    const svgs = await Promise.all(sample.map((entry) =>
      api.labelSVG({
        target_type: entry.target_type,
        id: entry.id,
        code: entry.code,
        title: entry.title,
        style: labelState.style,
      }).catch(() => ({ svg: `<div class="text-small">${escHtml(entry.code)}</div>` }))
    ));

    previewGrid.innerHTML = svgs.map((r, i) => `
      <div class="label-preview-card">
        ${r.svg}
        <div class="text-small" style="margin-top:4px;color:#475569;">${sample[i].copies}× copies</div>
      </div>
    `).join('');
  };

  container.querySelector('#lbl-layout-sel').addEventListener('change', (e) => {
    labelState.layout = e.target.value;
  });
  container.querySelector('#lbl-style-sel').addEventListener('change', (e) => {
    labelState.style = e.target.value;
    refreshQueueAndPreview();
  });
  container.querySelector('#lbl-borders-chk').addEventListener('change', (e) => {
    labelState.showBorders = e.target.checked;
  });

  container.querySelector('#lbl-picker-filter').addEventListener('input', (e) => {
    const q = e.target.value.trim().toLowerCase();
    container.querySelectorAll('#lbl-picker-body tr').forEach((tr) => {
      const txt = tr.getAttribute('data-pick-txt') || '';
      tr.style.display = !q || txt.includes(q) ? '' : 'none';
    });
  });

  container.querySelectorAll('[data-add-entry]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target_type = btn.getAttribute('data-add-entry');
      const id = Number(btn.getAttribute('data-id'));
      const key = `${target_type}-${id}`;
      const existing = labelState.queue.find((q) => q.key === key);
      if (existing) {
        existing.copies++;
      } else {
        labelState.queue.push({
          key,
          target_type,
          id,
          code: btn.getAttribute('data-code'),
          title: btn.getAttribute('data-title'),
          subtitle: btn.getAttribute('data-sub'),
          copies: 1,
        });
      }
      refreshQueueAndPreview();
    });
  });

  container.querySelector('#lbl-clear-btn').addEventListener('click', () => {
    labelState.queue = [];
    refreshQueueAndPreview();
  });

  container.querySelector('#lbl-download-pdf-btn').addEventListener('click', async () => {
    if (labelState.queue.length === 0) {
      toasts.warn('Print queue is empty');
      return;
    }
    try {
      await api.downloadLabelsPDF({
        layout: labelState.layout,
        style: labelState.style,
        show_borders: labelState.showBorders,
        entries: labelState.queue.map((q) => ({
          target_type: q.target_type,
          id: q.id,
          code: q.code,
          title: q.title,
          subtitle: q.subtitle,
          copies: q.copies,
        })),
      });
      audio.playSuccess();
      toasts.success('PDF Labels Generated');
    } catch (err) {
      audio.playError();
      toasts.error(err.message);
    }
  });

  await refreshQueueAndPreview();
}
