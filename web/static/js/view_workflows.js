import { api } from './api.js';
import { i18n, escHtml } from './i18n.js';
import { audio, toasts } from './audio_toast.js';

let activeWfTab = 'kits'; // 'kits' | 'audits' | 'loans'
let selectedAuditId = null;

export async function renderWorkflows(container, ctx) {
  container.innerHTML = `
    <div class="view-header">
      <h1 class="view-title">${escHtml(i18n.t('wf.title'))}</h1>
    </div>

    <div class="subtabs">
      <button type="button" class="nav-tab ${activeWfTab === 'kits' ? 'active' : ''}" data-wf-tab="kits">${escHtml(i18n.t('wf.tabKits'))}</button>
      <button type="button" class="nav-tab ${activeWfTab === 'audits' ? 'active' : ''}" data-wf-tab="audits">${escHtml(i18n.t('wf.tabAudits'))}</button>
      <button type="button" class="nav-tab ${activeWfTab === 'loans' ? 'active' : ''}" data-wf-tab="loans">${escHtml(i18n.t('wf.tabLoans'))}</button>
    </div>

    <div id="wf-tab-body">Loading…</div>
  `;

  container.querySelectorAll('[data-wf-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeWfTab = btn.getAttribute('data-wf-tab');
      renderWorkflows(container, ctx);
    });
  });

  const body = container.querySelector('#wf-tab-body');
  if (activeWfTab === 'kits') {
    await renderKitsTab(body, ctx);
  } else if (activeWfTab === 'audits') {
    await renderAuditsTab(body, ctx);
  } else {
    await renderLoansTab(body, ctx);
  }
}

async function renderKitsTab(body, ctx) {
  const res = await api.listKits();
  const kits = res.kits || [];

  body.innerHTML = `
    <div class="toolbar" style="justify-content:space-between;">
      <div class="text-muted text-small">Consume or assemble multi-part repair bundles & BOMs atomically with 1-click Batch Undo.</div>
      <button type="button" class="btn btn-primary" id="wf-new-kit-btn">${escHtml(i18n.t('wf.newKit'))}</button>
    </div>

    <div class="two-col-grid">
      ${kits.map((k) => `
        <div class="panel">
          <div class="panel-header">
            <div>
              <div class="mono text-small text-muted">${escHtml(k.code)} · ${escHtml(k.barcode)}</div>
              <h3 class="panel-title">${escHtml(k.name)}</h3>
            </div>
            <div style="display:flex;gap:6px;align-items:center;">
              <span class="badge ${k.max_buildable > 0 ? 'badge-ok' : 'badge-out'}">${escHtml(i18n.t('wf.maxBuildable'))}: ${k.max_buildable}</span>
              <span class="badge badge-muted">${escHtml(i18n.formatMoneyMillis(k.total_cost_millis, ctx.settings.currency))}</span>
            </div>
          </div>
          <div class="panel-body">
            ${k.description ? `<p class="text-small text-muted" style="margin-top:0;">${escHtml(k.description)}</p>` : ''}
            <table class="data-table" style="margin-bottom:12px;">
              <thead>
                <tr>
                  <th>Component</th>
                  <th class="num">Req</th>
                  <th class="num">Avail</th>
                </tr>
              </thead>
              <tbody>
                ${(k.components || []).map((c) => `
                  <tr>
                    <td><span class="mono text-small">${escHtml(c.item_sku)}</span> ${escHtml(c.item_name)}</td>
                    <td class="num">${escHtml(c.quantity_text)} ${escHtml(c.item_unit)}</td>
                    <td class="num"><span class="badge ${c.sufficient ? 'badge-ok' : 'badge-out'}">${escHtml(c.available_text)}</span></td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
            <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;justify-content:space-between;">
              <div style="display:flex;gap:6px;align-items:center;">
                <label class="text-small text-muted">Qty:</label>
                <input type="number" min="1" value="1" class="mono kit-mult-input" data-kit-id="${k.id}" style="width:64px;">
                <button type="button" class="btn btn-sm btn-danger" data-exec-kit="${k.id}" data-mode="OUT">${escHtml(i18n.t('wf.executeOut'))}</button>
                <button type="button" class="btn btn-sm btn-success" data-exec-kit="${k.id}" data-mode="IN">${escHtml(i18n.t('wf.executeIn'))}</button>
              </div>
              <button type="button" class="btn btn-sm btn-ghost" data-del-kit="${k.id}">${escHtml(i18n.t('common.delete'))}</button>
            </div>
          </div>
        </div>
      `).join('') || `<div class="panel panel-body text-muted">${escHtml(i18n.t('common.noData'))}</div>`}
    </div>
  `;

  body.querySelector('#wf-new-kit-btn').addEventListener('click', () => openNewKitModal(ctx));

  body.querySelectorAll('[data-exec-kit]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const kitId = Number(btn.getAttribute('data-exec-kit'));
      const mode = btn.getAttribute('data-mode');
      const multInput = body.querySelector(`.kit-mult-input[data-kit-id="${kitId}"]`);
      const multiplier = Math.max(1, Number(multInput ? multInput.value : 1));
      btn.disabled = true;
      try {
        const res = await api.executeKit(kitId, {
          mode,
          multiplier,
          operator: api.operator,
        });
        audio.playSuccess();
        toasts.success(
          `Kit ${mode} x${multiplier}: ${res.kit.name}`,
          `${res.transactions.length} ledger movements recorded`,
          async () => {
            await api.undoBatch(res.batch_id);
            toasts.warn(i18n.t('led.undone'), res.kit.name);
            await ctx.refreshAll();
          },
          i18n.t('led.batchUndo')
        );
        await ctx.refreshAll();
      } catch (err) {
        audio.playError();
        toasts.error(err.message);
        btn.disabled = false;
      }
    });
  });

  body.querySelectorAll('[data-del-kit]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await api.deleteKit(Number(btn.getAttribute('data-del-kit')));
      toasts.success('Kit deleted');
      await ctx.refreshAll();
    });
  });
}

async function openNewKitModal(ctx) {
  const itemsRes = await api.listItems({});
  const items = itemsRes.items || [];
  const itemOptions = items.map((it) => `<option value="${it.id}">${escHtml(it.sku)} — ${escHtml(it.name)} (${escHtml(it.unit)})</option>`).join('');

  const compRow = () => `
    <div class="kit-comp-row" style="display:flex;gap:6px;align-items:center;">
      <select class="kc-item" style="flex:1;">${itemOptions}</select>
      <input type="text" class="kc-qty mono" value="1" style="width:80px;" placeholder="Qty">
      <button type="button" class="btn btn-sm btn-ghost kc-rm">Remove</button>
    </div>
  `;

  const html = `
    <form id="kit-create-form" class="form-grid">
      <div>
        <label class="field-label">Kit Code (optional)</label>
        <input type="text" name="code" class="mono" placeholder="e.g. IOT-NODE-V2" style="width:100%;">
      </div>
      <div>
        <label class="field-label">Category</label>
        <input type="text" name="category" placeholder="Repairs / Assemblies" style="width:100%;">
      </div>
      <div class="form-full">
        <label class="field-label">Kit Name *</label>
        <input type="text" name="name" required placeholder="e.g. USB-C Port Repair Kit" style="width:100%;">
      </div>
      <div class="form-full">
        <label class="field-label">Description</label>
        <input type="text" name="description" style="width:100%;">
      </div>
      <div class="form-full">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
          <label class="field-label" style="margin:0;">Required Components</label>
          <button type="button" class="btn btn-sm" id="kc-add-btn">+ Add Component</button>
        </div>
        <div id="kc-rows" style="display:flex;flex-direction:column;gap:6px;">${compRow()}</div>
      </div>
      <div class="form-full" style="display:flex;justify-content:flex-end;gap:8px;margin-top:8px;">
        <button type="button" class="btn" id="kc-cancel">${escHtml(i18n.t('common.cancel'))}</button>
        <button type="submit" class="btn btn-primary">${escHtml(i18n.t('common.save'))}</button>
      </div>
    </form>
  `;

  ctx.openModal(i18n.t('wf.newKit'), html, (modalEl) => {
    const rowsWrap = modalEl.querySelector('#kc-rows');
    const bindRm = () => rowsWrap.querySelectorAll('.kc-rm').forEach((b) => (b.onclick = () => b.closest('.kit-comp-row').remove()));
    bindRm();

    modalEl.querySelector('#kc-add-btn').addEventListener('click', () => {
      rowsWrap.insertAdjacentHTML('beforeend', compRow());
      bindRm();
    });
    modalEl.querySelector('#kc-cancel').addEventListener('click', () => ctx.closeModal());

    modalEl.querySelector('#kit-create-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const components = [];
      rowsWrap.querySelectorAll('.kit-comp-row').forEach((r) => {
        components.push({
          item_id: Number(r.querySelector('.kc-item').value),
          quantity: r.querySelector('.kc-qty').value.trim() || '1',
        });
      });
      try {
        await api.createKit({
          code: String(fd.get('code') || '').trim(),
          category: String(fd.get('category') || '').trim(),
          name: String(fd.get('name') || '').trim(),
          description: String(fd.get('description') || '').trim(),
          components,
        });
        audio.playSuccess();
        ctx.closeModal();
        toasts.success('Kit Created');
        await ctx.refreshAll();
      } catch (err) {
        toasts.error(err.message);
      }
    });
  });
}

async function renderAuditsTab(body, ctx) {
  const res = await api.listAudits();
  const audits = res.audits || [];
  if (!selectedAuditId && audits.length > 0) {
    selectedAuditId = audits[0].id;
  }

  body.innerHTML = `
    <div class="toolbar" style="justify-content:space-between;">
      <div class="text-muted text-small">Count shelves rapidly by scanning barcodes, review live variances, and commit atomic ADJUST ledger entries.</div>
      <button type="button" class="btn btn-primary" id="wf-new-audit-btn">${escHtml(i18n.t('wf.newAudit'))}</button>
    </div>

    <div class="split-grid">
      <div class="panel">
        <div class="panel-header"><h3 class="panel-title">Audit Sessions (${audits.length})</h3></div>
        <div class="table-wrap">
          <table class="data-table">
            <tbody>
              ${audits.map((a) => `
                <tr class="clickable ${a.id === selectedAuditId ? 'selected' : ''}" data-select-audit="${a.id}"
                    style="${a.id === selectedAuditId ? 'background:var(--bg-selected);' : ''}">
                  <td>
                    <div class="mono" style="font-weight:700;">${escHtml(a.code)} · ${escHtml(a.location_code || 'ALL BINS')}</div>
                    <div style="font-weight:600;">${escHtml(a.name)}</div>
                    <div class="text-small text-muted">${a.counted_lines}/${a.total_lines} counted · ${a.variance_lines} variances</div>
                  </td>
                  <td style="text-align:end;"><span class="badge ${a.status === 'OPEN' ? 'badge-warn' : a.status === 'COMMITTED' ? 'badge-ok' : 'badge-muted'}">${escHtml(a.status)}</span></td>
                </tr>
              `).join('') || `<tr><td colspan="2" class="text-muted">${escHtml(i18n.t('common.noData'))}</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>

      <div class="panel" id="audit-detail-box">
        <div class="panel-body text-muted">Select or create a cycle-count session.</div>
      </div>
    </div>
  `;

  body.querySelector('#wf-new-audit-btn').addEventListener('click', () => openNewAuditModal(ctx));
  body.querySelectorAll('[data-select-audit]').forEach((row) => {
    row.addEventListener('click', () => {
      selectedAuditId = Number(row.getAttribute('data-select-audit'));
      renderAuditsTab(body, ctx);
    });
  });

  if (selectedAuditId) {
    await renderAuditDetail(body.querySelector('#audit-detail-box'), selectedAuditId, ctx, () => renderAuditsTab(body, ctx));
  }
}

async function renderAuditDetail(panel, sessionId, ctx, reloadFn) {
  let sess;
  try {
    sess = await api.getAudit(sessionId);
  } catch (err) {
    panel.innerHTML = `<div class="panel-body text-muted">${escHtml(err.message)}</div>`;
    return;
  }

  const isOpen = sess.status === 'OPEN';
  panel.innerHTML = `
    <div class="panel-header">
      <div>
        <div class="mono text-small text-muted">${escHtml(sess.code)} · ${escHtml(sess.location_code || 'All Locations')}</div>
        <h3 class="panel-title">${escHtml(sess.name)}</h3>
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;">
        ${isOpen ? `
          <button type="button" class="btn btn-sm btn-success" id="aud-commit-btn">${escHtml(i18n.t('wf.commitAudit'))}</button>
          <button type="button" class="btn btn-sm btn-danger" id="aud-cancel-btn">${escHtml(i18n.t('wf.cancelAudit'))}</button>
        ` : `<span class="badge badge-muted">${escHtml(sess.status)}</span>`}
      </div>
    </div>
    <div class="panel-body">
      ${isOpen ? `
        <form id="aud-count-form" class="toolbar" style="margin-bottom:14px;">
          <input type="text" id="aud-scan-code" class="mono" placeholder="${escHtml(i18n.t('wf.scanCount'))}" required style="flex:1;min-width:190px;">
          <input type="text" id="aud-scan-qty" class="mono" value="1" style="width:80px;" title="Quantity">
          <label class="checkbox-inline">
            <input type="checkbox" id="aud-inc-chk" checked>
            <span>${escHtml(i18n.t('wf.incrementMode'))}</span>
          </label>
          <button type="submit" class="btn btn-primary">${escHtml(i18n.t('common.confirm'))}</button>
        </form>
      ` : ''}

      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Item / Bin</th>
              <th class="num">${escHtml(i18n.t('wf.expected'))}</th>
              <th class="num">${escHtml(i18n.t('wf.counted'))}</th>
              <th class="num">${escHtml(i18n.t('wf.variance'))}</th>
            </tr>
          </thead>
          <tbody>
            ${(sess.lines || []).map((ln) => `
              <tr>
                <td>
                  <div style="font-weight:600;">${escHtml(ln.item_name)}</div>
                  <div class="mono text-small text-muted">${escHtml(ln.item_sku)} · ${escHtml(ln.location_code)}</div>
                </td>
                <td class="num">${escHtml(ln.expected_text)} ${escHtml(ln.item_unit)}</td>
                <td class="num" style="font-weight:700;">${ln.counted ? escHtml(ln.counted_text) : '<span class="text-muted">—</span>'}</td>
                <td class="num">
                  ${ln.counted
                    ? `<span class="badge ${ln.variance_millis === 0 ? 'badge-ok' : 'badge-warn'}">${escHtml(ln.variance_text)}</span>`
                    : `<span class="text-muted text-small">Pending</span>`}
                </td>
              </tr>
            `).join('') || `<tr><td colspan="4" class="text-muted">${escHtml(i18n.t('common.noData'))}</td></tr>`}
          </tbody>
        </table>
      </div>
    </div>
  `;

  if (isOpen) {
    panel.querySelector('#aud-count-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const code = panel.querySelector('#aud-scan-code').value.trim();
      const qty = panel.querySelector('#aud-scan-qty').value.trim() || '1';
      const inc = panel.querySelector('#aud-inc-chk').checked;
      try {
        await api.recordAuditCount(sess.id, {
          code,
          quantity: qty,
          increment_mode: inc,
        });
        audio.playSuccess();
        panel.querySelector('#aud-scan-code').value = '';
        await reloadFn();
      } catch (err) {
        audio.playError();
        toasts.error(err.message);
      }
    });

    panel.querySelector('#aud-commit-btn').addEventListener('click', async () => {
      try {
        const res = await api.commitAudit(sess.id);
        audio.playSuccess();
        toasts.success(
          `Stocktake Committed (${res.adjustments_count} adjustments)`,
          sess.name,
          res.batch_id && res.adjustments_count > 0
            ? async () => {
                await api.undoBatch(res.batch_id);
                await ctx.refreshAll();
              }
            : null,
          i18n.t('led.batchUndo')
        );
        await ctx.refreshAll();
      } catch (err) {
        toasts.error(err.message);
      }
    });

    panel.querySelector('#aud-cancel-btn').addEventListener('click', async () => {
      await api.cancelAudit(sess.id);
      toasts.warn('Audit session cancelled');
      await reloadFn();
    });
  }
}

function openNewAuditModal(ctx) {
  const locOpts = (ctx.locations || [])
    .map((l) => `<option value="${l.id}">${escHtml(l.code)} — ${escHtml(l.name)}</option>`)
    .join('');

  const html = `
    <form id="aud-create-form" class="form-grid">
      <div class="form-full">
        <label class="field-label">Session Name *</label>
        <input type="text" name="name" required placeholder="e.g. Rack A Monthly Cycle Count" style="width:100%;">
      </div>
      <div class="form-full">
        <label class="field-label">Scope Location (Optional)</label>
        <select name="location_id" style="width:100%;">
          <option value="">— Entire Workshop —</option>
          ${locOpts}
        </select>
      </div>
      <div class="form-full">
        <label class="field-label">Notes</label>
        <input type="text" name="notes" style="width:100%;">
      </div>
      <div class="form-full" style="display:flex;justify-content:flex-end;gap:8px;">
        <button type="button" class="btn" id="aud-m-cancel">${escHtml(i18n.t('common.cancel'))}</button>
        <button type="submit" class="btn btn-primary">${escHtml(i18n.t('common.confirm'))}</button>
      </div>
    </form>
  `;

  ctx.openModal(i18n.t('wf.newAudit'), html, (modalEl) => {
    modalEl.querySelector('#aud-m-cancel').addEventListener('click', () => ctx.closeModal());
    modalEl.querySelector('#aud-create-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        const created = await api.createAudit({
          name: String(fd.get('name') || '').trim(),
          location_id: fd.get('location_id') ? Number(fd.get('location_id')) : null,
          notes: String(fd.get('notes') || '').trim(),
          operator: api.operator,
        });
        selectedAuditId = created.id;
        audio.playSuccess();
        ctx.closeModal();
        await ctx.refreshAll();
      } catch (err) {
        toasts.error(err.message);
      }
    });
  });
}

async function renderLoansTab(body, ctx) {
  const res = await api.listLoans('');
  const loans = res.loans || [];

  body.innerHTML = `
    <div class="toolbar" style="justify-content:space-between;">
      <div class="text-muted text-small">Track returnable meters, scopes, and test gear checked out to benches or field kits.</div>
      <button type="button" class="btn btn-primary" id="wf-new-loan-btn">${escHtml(i18n.t('wf.checkOutTool'))}</button>
    </div>

    <div class="panel">
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Tool / Item</th>
              <th class="num">Qty</th>
              <th>${escHtml(i18n.t('wf.borrower'))}</th>
              <th>${escHtml(i18n.t('wf.dueAt'))}</th>
              <th>Status</th>
              <th style="text-align:end;">${escHtml(i18n.t('common.actions'))}</th>
            </tr>
          </thead>
          <tbody>
            ${loans.map((ln) => `
              <tr>
                <td>
                  <div style="font-weight:600;">${escHtml(ln.item_name)}</div>
                  <div class="mono text-small text-muted">${escHtml(ln.item_sku)} · ${escHtml(ln.location_code)}</div>
                </td>
                <td class="num">${escHtml(ln.quantity_text)} ${escHtml(ln.item_unit)}</td>
                <td>
                  <div style="font-weight:600;">${escHtml(ln.borrower)}</div>
                  ${ln.notes ? `<div class="text-small text-muted">${escHtml(ln.notes)}</div>` : ''}
                </td>
                <td class="mono">${escHtml(ln.due_at || '—')}</td>
                <td>
                  ${ln.status === 'RETURNED'
                    ? `<span class="badge badge-ok">RETURNED</span>`
                    : ln.is_overdue
                      ? `<span class="badge badge-out">${escHtml(i18n.t('wf.overdue'))}</span>`
                      : `<span class="badge badge-warn">ACTIVE</span>`}
                </td>
                <td style="text-align:end;">
                  ${ln.status === 'ACTIVE'
                    ? `<button type="button" class="btn btn-sm btn-success" data-ret-loan="${ln.id}">${escHtml(i18n.t('wf.returnTool'))}</button>`
                    : `<span class="text-small text-muted">${escHtml(i18n.formatDateTime(ln.returned_at))}</span>`}
                </td>
              </tr>
            `).join('') || `<tr><td colspan="6" class="text-muted">${escHtml(i18n.t('common.noData'))}</td></tr>`}
          </tbody>
        </table>
      </div>
    </div>
  `;

  body.querySelector('#wf-new-loan-btn').addEventListener('click', () => openNewLoanModal(ctx));
  body.querySelectorAll('[data-ret-loan]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      try {
        await api.returnLoan(Number(btn.getAttribute('data-ret-loan')), { operator: api.operator });
        audio.playSuccess();
        toasts.success('Tool Returned to Stock');
        await ctx.refreshAll();
      } catch (err) {
        toasts.error(err.message);
        btn.disabled = false;
      }
    });
  });
}

async function openNewLoanModal(ctx) {
  const itemsRes = await api.listItems({});
  const items = itemsRes.items || [];
  const itemOpts = items.map((it) => `<option value="${it.id}">${escHtml(it.sku)} — ${escHtml(it.name)} (${escHtml(it.total_stock_text)} avail)</option>`).join('');

  const html = `
    <form id="loan-create-form" class="form-grid">
      <div class="form-full">
        <label class="field-label">Tool / Equipment *</label>
        <select name="item_id" required style="width:100%;">${itemOpts}</select>
      </div>
      <div>
        <label class="field-label">${escHtml(i18n.t('wf.borrower'))} *</label>
        <input type="text" name="borrower" required placeholder="e.g. Bench 2 — Elena" style="width:100%;">
      </div>
      <div>
        <label class="field-label">Quantity</label>
        <input type="text" name="quantity" class="mono" value="1" style="width:100%;">
      </div>
      <div>
        <label class="field-label">${escHtml(i18n.t('wf.dueAt'))}</label>
        <input type="date" name="due_at" style="width:100%;">
      </div>
      <div>
        <label class="field-label">Notes</label>
        <input type="text" name="notes" placeholder="Optional job note" style="width:100%;">
      </div>
      <div class="form-full" style="display:flex;justify-content:flex-end;gap:8px;">
        <button type="button" class="btn" id="ln-m-cancel">${escHtml(i18n.t('common.cancel'))}</button>
        <button type="submit" class="btn btn-primary">${escHtml(i18n.t('common.confirm'))}</button>
      </div>
    </form>
  `;

  ctx.openModal(i18n.t('wf.checkOutTool'), html, (modalEl) => {
    modalEl.querySelector('#ln-m-cancel').addEventListener('click', () => ctx.closeModal());
    modalEl.querySelector('#loan-create-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        await api.checkOutLoan({
          item_id: Number(fd.get('item_id')),
          quantity: String(fd.get('quantity') || '1').trim(),
          borrower: String(fd.get('borrower') || '').trim(),
          due_at: String(fd.get('due_at') || '').trim(),
          notes: String(fd.get('notes') || '').trim(),
          operator: api.operator,
        });
        audio.playSuccess();
        ctx.closeModal();
        toasts.success('Tool Checked Out');
        await ctx.refreshAll();
      } catch (err) {
        audio.playError();
        toasts.error(err.message);
      }
    });
  });
}
