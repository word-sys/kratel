import { api } from './api.js';
import { i18n, escHtml } from './i18n.js';
import { audio, toasts } from './audio_toast.js';

const ledgerState = {
  tx_type: '',
  q: '',
  location_id: '',
  date_from: '',
  date_to: '',
};

let ledTimer = null;

export async function renderLedger(container, ctx) {
  const locOpts = (ctx.locations || [])
    .map((l) => `<option value="${l.id}" ${String(l.id) === String(ledgerState.location_id) ? 'selected' : ''}>${escHtml(l.code)}</option>`)
    .join('');

  container.innerHTML = `
    <div class="view-header">
      <h1 class="view-title">${escHtml(i18n.t('led.title'))}</h1>
      <button type="button" class="btn btn-primary" id="led-new-tx-btn">${escHtml(i18n.t('led.recordMovement'))}</button>
    </div>

    <div class="panel" style="margin-bottom:16px;">
      <div class="panel-body">
        <div class="toolbar" style="margin-bottom:0;">
          <select id="led-type-sel">
            <option value="">${escHtml(i18n.t('led.allTypes'))}</option>
            <option value="IN" ${ledgerState.tx_type === 'IN' ? 'selected' : ''}>IN</option>
            <option value="OUT" ${ledgerState.tx_type === 'OUT' ? 'selected' : ''}>OUT</option>
            <option value="TRANSFER" ${ledgerState.tx_type === 'TRANSFER' ? 'selected' : ''}>TRANSFER</option>
            <option value="ADJUST" ${ledgerState.tx_type === 'ADJUST' ? 'selected' : ''}>ADJUST</option>
          </select>
          <select id="led-loc-sel">
            <option value="">${escHtml(i18n.t('cat.allLocations'))}</option>
            ${locOpts}
          </select>
          <input type="text" id="led-search-input" value="${escHtml(ledgerState.q)}"
                 placeholder="${escHtml(i18n.t('led.searchPlaceholder'))}" style="flex:1 1 220px;">
          <input type="date" id="led-date-from" value="${escHtml(ledgerState.date_from)}" title="From date">
          <input type="date" id="led-date-to" value="${escHtml(ledgerState.date_to)}" title="To date">
        </div>
      </div>
    </div>

    <div class="panel">
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>#</th>
              <th>${escHtml(i18n.t('led.colTime'))}</th>
              <th>${escHtml(i18n.t('led.colType'))}</th>
              <th>${escHtml(i18n.t('led.colItem'))}</th>
              <th>${escHtml(i18n.t('led.colFromTo'))}</th>
              <th class="num">${escHtml(i18n.t('led.colQty'))}</th>
              <th class="num">${escHtml(i18n.t('led.colBalance'))}</th>
              <th>${escHtml(i18n.t('led.colReason'))}</th>
              <th>${escHtml(i18n.t('led.colOperator'))}</th>
              <th style="text-align:end;">${escHtml(i18n.t('common.actions'))}</th>
            </tr>
          </thead>
          <tbody id="led-tbody">
            <tr><td colspan="10" class="text-muted">Loading…</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  `;

  const tbody = container.querySelector('#led-tbody');

  const loadTx = async () => {
    const res = await api.listTransactions({
      tx_type: ledgerState.tx_type,
      q: ledgerState.q,
      location_id: ledgerState.location_id,
      date_from: ledgerState.date_from,
      date_to: ledgerState.date_to,
      limit: 150,
    });
    const txs = res.transactions || [];
    if (txs.length === 0) {
      tbody.innerHTML = `<tr><td colspan="10" class="text-muted">${escHtml(i18n.t('common.noData'))}</td></tr>`;
      return;
    }

    tbody.innerHTML = txs.map((tx) => {
      const flow = tx.tx_type === 'TRANSFER'
        ? `${tx.from_location_code || '?'} to ${tx.to_location_code || '?'}`
        : (tx.to_location_code || tx.from_location_code || 'MAIN');

      return `
        <tr>
          <td class="mono text-muted">${tx.id}</td>
          <td class="text-small">${escHtml(i18n.formatDateTime(tx.created_at))}</td>
          <td><span class="badge badge-${escHtml(tx.tx_type)}">${escHtml(tx.tx_type)}</span></td>
          <td class="clickable" data-open-item="${tx.item_id}">
            <div style="font-weight:600;">${escHtml(tx.item_name)}</div>
            <div class="mono text-small text-muted">${escHtml(tx.item_sku)}</div>
          </td>
          <td class="mono">${escHtml(flow)}</td>
          <td class="num" style="font-weight:700;">${escHtml(tx.delta_text || tx.quantity_text)} <span class="text-small text-muted">${escHtml(tx.item_unit)}</span></td>
          <td class="num mono">${escHtml(tx.balance_after_text)}</td>
          <td>
            <div>${escHtml(tx.reason)}</div>
            ${tx.batch_id ? `<span class="attr-chip">${escHtml(tx.batch_id)}</span>` : ''}
          </td>
          <td>${escHtml(tx.operator)}</td>
          <td style="text-align:end;">
            ${tx.can_undo
              ? `<button type="button" class="btn btn-sm" data-undo-tx="${tx.id}">${escHtml(i18n.t('led.undo'))}</button>`
              : tx.undone
                ? `<span class="badge badge-muted">${escHtml(i18n.t('led.undone'))}</span>`
                : tx.reference_tx_id
                  ? `<span class="text-small text-muted mono">Reverses #${tx.reference_tx_id}</span>`
                  : ''}
          </td>
        </tr>
      `;
    }).join('');

    tbody.querySelectorAll('[data-open-item]').forEach((el) => {
      el.addEventListener('click', () => ctx.openItemDrawer(Number(el.getAttribute('data-open-item'))));
    });
    tbody.querySelectorAll('[data-undo-tx]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const txId = Number(btn.getAttribute('data-undo-tx'));
        btn.disabled = true;
        try {
          await api.undoTransaction(txId);
          audio.playSuccess();
          toasts.warn(i18n.t('led.undone'), `Transaction #${txId}`);
          await ctx.refreshAll();
        } catch (err) {
          audio.playError();
          toasts.error(err.message);
          btn.disabled = false;
        }
      });
    });
  };

  container.querySelector('#led-type-sel').addEventListener('change', (e) => {
    ledgerState.tx_type = e.target.value;
    loadTx();
  });
  container.querySelector('#led-loc-sel').addEventListener('change', (e) => {
    ledgerState.location_id = e.target.value;
    loadTx();
  });
  container.querySelector('#led-search-input').addEventListener('input', (e) => {
    ledgerState.q = e.target.value;
    clearTimeout(ledTimer);
    ledTimer = setTimeout(loadTx, 120);
  });
  container.querySelector('#led-date-from').addEventListener('change', (e) => {
    ledgerState.date_from = e.target.value;
    loadTx();
  });
  container.querySelector('#led-date-to').addEventListener('change', (e) => {
    ledgerState.date_to = e.target.value;
    loadTx();
  });
  container.querySelector('#led-new-tx-btn').addEventListener('click', () => openMovementModal(ctx));

  await loadTx();
}

async function openMovementModal(ctx) {
  const itemsRes = await api.listItems({});
  const items = itemsRes.items || [];
  const itemOpts = items
    .map((it) => `<option value="${it.id}">${escHtml(it.sku)} — ${escHtml(it.name)} (${escHtml(it.total_stock_text)} ${escHtml(it.unit)})</option>`)
    .join('');
  const locOpts = (ctx.locations || [])
    .map((l) => `<option value="${l.id}">${escHtml(l.code)} — ${escHtml(l.name)}</option>`)
    .join('');

  const html = `
    <form id="led-mov-form" class="form-grid">
      <div class="form-full">
        <label class="field-label">Item *</label>
        <select name="item_id" required style="width:100%;">${itemOpts}</select>
      </div>
      <div>
        <label class="field-label">Movement Type *</label>
        <select name="tx_type" id="led-m-type" style="width:100%;">
          <option value="IN">IN (Restock)</option>
          <option value="OUT">OUT (Consume / Issue)</option>
          <option value="TRANSFER">TRANSFER (Bin to Bin)</option>
          <option value="ADJUST">ADJUST (Physical Audit)</option>
        </select>
      </div>
      <div>
        <label class="field-label">Quantity *</label>
        <input type="text" name="quantity" class="mono" value="1" required style="width:100%;">
      </div>
      <div id="led-m-adj-wrap" class="hidden form-full">
        <label class="field-label">Adjust Mode</label>
        <select name="adjust_mode" style="width:100%;">
          <option value="TARGET">TARGET (Set exact physical count in bin)</option>
          <option value="DELTA">DELTA (Add or subtract signed delta)</option>
        </select>
      </div>
      <div id="led-m-from-wrap" class="hidden">
        <label class="field-label">${escHtml(i18n.t('scan.fromLoc'))}</label>
        <select name="from_location_id" style="width:100%;">${locOpts}</select>
      </div>
      <div id="led-m-to-wrap">
        <label class="field-label">${escHtml(i18n.t('scan.toLoc'))}</label>
        <select name="to_location_id" style="width:100%;">${locOpts}</select>
      </div>
      <div class="form-full">
        <label class="field-label">${escHtml(i18n.t('led.colReason'))}</label>
        <input type="text" name="reason" placeholder="Supplier invoice, job #, audit note…" style="width:100%;">
      </div>
      <div class="form-full" style="display:flex;justify-content:flex-end;gap:8px;margin-top:8px;">
        <button type="button" class="btn" id="led-m-cancel">${escHtml(i18n.t('common.cancel'))}</button>
        <button type="submit" class="btn btn-primary">${escHtml(i18n.t('common.confirm'))}</button>
      </div>
    </form>
  `;

  ctx.openModal(i18n.t('led.recordMovement'), html, (modalEl) => {
    const typeSel = modalEl.querySelector('#led-m-type');
    const adjWrap = modalEl.querySelector('#led-m-adj-wrap');
    const fromWrap = modalEl.querySelector('#led-m-from-wrap');
    const toWrap = modalEl.querySelector('#led-m-to-wrap');
    const sync = () => {
      const t = typeSel.value;
      adjWrap.classList.toggle('hidden', t !== 'ADJUST');
      fromWrap.classList.toggle('hidden', t !== 'OUT' && t !== 'TRANSFER');
      toWrap.classList.toggle('hidden', t === 'OUT');
    };
    typeSel.addEventListener('change', sync);
    sync();

    modalEl.querySelector('#led-m-cancel').addEventListener('click', () => ctx.closeModal());
    modalEl.querySelector('#led-mov-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        const tx = await api.recordMovement({
          item_id: Number(fd.get('item_id')),
          tx_type: String(fd.get('tx_type')),
          adjust_mode: String(fd.get('adjust_mode') || ''),
          quantity: String(fd.get('quantity')),
          from_location_id: fd.get('from_location_id') ? Number(fd.get('from_location_id')) : null,
          to_location_id: fd.get('to_location_id') ? Number(fd.get('to_location_id')) : null,
          reason: String(fd.get('reason') || ''),
          operator: api.operator,
        });
        audio.playSuccess();
        ctx.closeModal();
        toasts.success(`${tx.tx_type} ${tx.delta_text}`, tx.item_sku, async () => {
          await api.undoTransaction(tx.id);
          await ctx.refreshAll();
        });
        await ctx.refreshAll();
      } catch (err) {
        audio.playError();
        toasts.error(err.message);
      }
    });
  });
}
