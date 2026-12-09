import { api } from './api.js';
import { i18n, escHtml } from './i18n.js';
import { audio, toasts } from './audio_toast.js';

export async function renderDashboard(container, ctx) {
  const dash = await api.dashboard();

  const hasItems = dash.total_active_items > 0 || dash.total_archived_items > 0;
  const hasStock = Number(dash.total_stock_units_millis || 0) > 0;
  const setupGuideHtml = !hasItems || !hasStock
    ? `
      <section class="panel setup-guide" aria-labelledby="dash-setup-title">
        <div class="panel-header">
          <div>
            <h2 class="panel-title" id="dash-setup-title">${escHtml(i18n.t('dash.setupTitle'))}</h2>
            <p class="text-muted setup-intro">${escHtml(i18n.t('dash.setupIntro'))}</p>
          </div>
        </div>
        <ol class="setup-steps">
          <li class="setup-step ${hasItems ? 'complete' : ''}">
            <span class="setup-step-number" aria-hidden="true">1</span>
            <div class="setup-step-copy">
              <h3>${escHtml(i18n.t('dash.setupItemsTitle'))}</h3>
              <p class="text-muted">${escHtml(i18n.t('dash.setupItemsDesc'))}</p>
              ${hasItems ? `<span class="setup-step-status">${escHtml(i18n.t('dash.setupComplete'))}</span>` : ''}
            </div>
            <div class="setup-step-actions">
              <button type="button" class="btn btn-primary" id="dash-go-csv-btn">${escHtml(i18n.t('dash.importCsv'))}</button>
              <button type="button" class="btn" id="dash-go-catalog-btn">${escHtml(i18n.t('dash.setupOpenCatalog'))}</button>
            </div>
          </li>
          <li class="setup-step">
            <span class="setup-step-number" aria-hidden="true">2</span>
            <div class="setup-step-copy">
              <h3>${escHtml(i18n.t('dash.setupStockTitle'))}</h3>
              <p class="text-muted">${escHtml(i18n.t('dash.setupStockDesc'))}</p>
            </div>
            <div class="setup-step-actions">
              <button type="button" class="btn" id="dash-start-stockin-btn">${escHtml(i18n.t('dash.setupStockAction'))}</button>
            </div>
          </li>
          <li class="setup-step">
            <span class="setup-step-number" aria-hidden="true">3</span>
            <div class="setup-step-copy">
              <h3>${escHtml(i18n.t('dash.setupLocationsTitle'))}</h3>
              <p class="text-muted">${escHtml(i18n.t('dash.setupLocationsDesc'))}</p>
            </div>
            <div class="setup-step-actions">
              <button type="button" class="btn" id="dash-go-locations-btn">${escHtml(i18n.t('nav.locations'))}</button>
            </div>
          </li>
        </ol>
        <div class="setup-demo">
          <span class="text-muted">${escHtml(i18n.t('dash.setupDemoText'))}</span>
          <button type="button" class="btn" id="dash-load-demo-btn">${escHtml(i18n.t('dash.loadDemo'))}</button>
        </div>
      </section>`
    : '';

  const lowQueueRows = (dash.low_stock_queue || []).slice(0, 12).map((r) => `
    <tr class="clickable" data-open-item="${r.item_id}">
      <td>
        <div style="font-weight:600;">${escHtml(r.name)}</div>
        <div class="mono text-small text-muted">${escHtml(r.sku)} · ${escHtml(r.primary_location_code)}</div>
      </td>
      <td class="num"><span class="badge ${r.current_stock_millis <= 0 ? 'badge-out' : 'badge-low'}">${escHtml(r.current_stock_text)} / ${escHtml(r.min_stock_text)} ${escHtml(r.unit)}</span></td>
      <td class="num">${escHtml(r.suggested_order_text)} ${escHtml(r.unit)}</td>
      <td style="text-align:end;">
        <button type="button" class="btn btn-sm btn-success" data-quick-restock="${r.item_id}" data-qty="${escHtml(r.suggested_order_text)}" data-sku="${escHtml(r.sku)}">
          ${escHtml(i18n.t('dash.quickRestock'))}
        </button>
      </td>
    </tr>
  `).join('');

  const recentRows = (dash.recent_transactions || []).slice(0, 15).map((tx) => `
    <tr>
      <td><span class="badge badge-${escHtml(tx.tx_type)}">${escHtml(tx.tx_type)}</span></td>
      <td class="clickable" data-open-item="${tx.item_id}">
        <div style="font-weight:600;">${escHtml(tx.item_name)}</div>
        <div class="mono text-small text-muted">${escHtml(tx.item_sku)} · ${escHtml(tx.from_location_code || tx.to_location_code || 'MAIN')}</div>
      </td>
      <td class="num" style="font-weight:700;">${escHtml(tx.delta_text || tx.quantity_text)} ${escHtml(tx.item_unit)}</td>
      <td class="text-small text-muted">${escHtml(tx.operator)}<br>${escHtml(i18n.formatDateTime(tx.created_at))}</td>
      <td style="text-align:end;">
        ${tx.can_undo
          ? `<button type="button" class="btn btn-sm" data-undo-tx="${tx.id}">${escHtml(i18n.t('led.undo'))}</button>`
          : tx.undone
            ? `<span class="badge badge-muted">${escHtml(i18n.t('led.undone'))}</span>`
            : ''}
      </td>
    </tr>
  `).join('');

  const extraAlertsHtml = (dash.expiring_soon_count > 0 || dash.active_loan_count > 0)
    ? `
      <div class="two-col-grid" style="margin-top:16px;">
        <div class="panel">
          <div class="panel-header">
            <h3 class="panel-title">${escHtml(i18n.t('dash.expiringTitle'))} (${dash.expiring_soon_count})</h3>
          </div>
          <div class="table-wrap">
            <table class="data-table">
              <tbody>
                ${(dash.expiring_items || []).slice(0, 8).map((it) => `
                  <tr class="clickable" data-open-item="${it.id}">
                    <td><div style="font-weight:600;">${escHtml(it.name)}</div><div class="mono text-small text-muted">${escHtml(it.sku)} ${it.lot_number ? '· ' + escHtml(it.lot_number) : ''}</div></td>
                    <td class="mono">${escHtml(it.expiry_date)}</td>
                    <td style="text-align:end;"><span class="badge ${it.expiry_status === 'EXPIRED' ? 'badge-expired' : 'badge-expiring'}">${escHtml(it.expiry_status)}</span></td>
                  </tr>
                `).join('') || `<tr><td colspan="3" class="text-muted">${escHtml(i18n.t('common.noData'))}</td></tr>`}
              </tbody>
            </table>
          </div>
        </div>

        <div class="panel">
          <div class="panel-header">
            <h3 class="panel-title">${escHtml(i18n.t('dash.activeLoansTitle'))} (${dash.active_loan_count})</h3>
          </div>
          <div class="table-wrap">
            <table class="data-table">
              <tbody>
                ${(dash.active_loans || []).slice(0, 8).map((ln) => `
                  <tr>
                    <td><div style="font-weight:600;">${escHtml(ln.item_name)}</div><div class="text-small text-muted">${escHtml(ln.borrower)} · ${escHtml(ln.quantity_text)} ${escHtml(ln.item_unit)}</div></td>
                    <td>${ln.is_overdue ? `<span class="badge badge-out">${escHtml(i18n.t('wf.overdue'))}</span>` : `<span class="mono text-small">${escHtml(ln.due_at || '—')}</span>`}</td>
                    <td style="text-align:end;"><button type="button" class="btn btn-sm btn-success" data-return-loan="${ln.id}">${escHtml(i18n.t('wf.returnTool'))}</button></td>
                  </tr>
                `).join('') || `<tr><td colspan="3" class="text-muted">${escHtml(i18n.t('common.noData'))}</td></tr>`}
              </tbody>
            </table>
          </div>
        </div>
      </div>`
    : '';

  container.innerHTML = `
    ${setupGuideHtml}
    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label">${escHtml(i18n.t('dash.totalSkus'))}</div>
        <div class="kpi-value">${dash.total_active_items}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">${escHtml(i18n.t('dash.totalUnits'))}</div>
        <div class="kpi-value">${escHtml(dash.total_stock_units_text)}</div>
      </div>
      <div class="kpi-card kpi-ok">
        <div class="kpi-label">${escHtml(i18n.t('dash.valuation'))}</div>
        <div class="kpi-value">${escHtml(i18n.formatMoneyMillis(dash.total_valuation_millis, ctx.settings.currency))}</div>
      </div>
      <div class="kpi-card ${dash.low_stock_count > 0 ? 'kpi-warn' : ''}">
        <div class="kpi-label">${escHtml(i18n.t('dash.lowStock'))}</div>
        <div class="kpi-value">${dash.low_stock_count}</div>
      </div>
      <div class="kpi-card ${dash.expiring_soon_count > 0 ? 'kpi-warn' : ''}">
        <div class="kpi-label">${escHtml(i18n.t('dash.expiringSoon'))}</div>
        <div class="kpi-value">${dash.expiring_soon_count}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">${escHtml(i18n.t('dash.activeLoans'))}</div>
        <div class="kpi-value">${dash.active_loan_count}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">${escHtml(i18n.t('dash.todayMoves'))}</div>
        <div class="kpi-value">${dash.today_movement_count}</div>
      </div>
    </div>

    <div class="split-grid">
      <div class="panel">
        <div class="panel-header">
          <h3 class="panel-title">${escHtml(i18n.t('dash.lowStockQueue'))} (${dash.low_stock_count})</h3>
          <button type="button" class="btn btn-sm" id="dash-export-reorder-btn">${escHtml(i18n.t('dash.exportReorder'))}</button>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>${escHtml(i18n.t('cat.colName'))}</th>
                <th class="num">${escHtml(i18n.t('cat.colStock'))}</th>
                <th class="num">${escHtml(i18n.t('scan.qty'))}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              ${lowQueueRows || `<tr><td colspan="4" class="text-muted">${escHtml(i18n.t('common.noData'))}</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>

      <div class="panel">
        <div class="panel-header">
          <h3 class="panel-title">${escHtml(i18n.t('dash.recentActivity'))}</h3>
          <button type="button" class="btn btn-sm btn-ghost" id="dash-view-all-ledger-btn">${escHtml(i18n.t('nav.ledger'))}</button>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <tbody>
              ${recentRows || `<tr><td colspan="5" class="text-muted">${escHtml(i18n.t('common.noData'))}</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    </div>

    ${extraAlertsHtml}
  `;

  const demoBtn = container.querySelector('#dash-load-demo-btn');
  if (demoBtn) {
    demoBtn.addEventListener('click', async () => {
      demoBtn.disabled = true;
      try {
        await api.seedDemo(false);
        audio.playSuccess();
        toasts.success('Workshop Demo Loaded', '18 items, hierarchical bins, kits & loans ready.');
        await ctx.refreshAll();
      } catch (err) {
        toasts.error(err.message);
        demoBtn.disabled = false;
      }
    });
  }

  const csvBtn = container.querySelector('#dash-go-csv-btn');
  if (csvBtn) {
    csvBtn.addEventListener('click', () => ctx.navigate('csv'));
  }

  const catalogBtn = container.querySelector('#dash-go-catalog-btn');
  if (catalogBtn) {
    catalogBtn.addEventListener('click', () => ctx.navigate('catalog'));
  }

  const stockInBtn = container.querySelector('#dash-start-stockin-btn');
  if (stockInBtn) {
    stockInBtn.addEventListener('click', () => {
      ctx.quickScan.setMode('IN');
      ctx.quickScan.focusInput();
    });
  }

  const locationsBtn = container.querySelector('#dash-go-locations-btn');
  if (locationsBtn) {
    locationsBtn.addEventListener('click', () => ctx.navigate('locations'));
  }

  container.querySelector('#dash-export-reorder-btn').addEventListener('click', () => api.exportCSV('reorder', true));
  container.querySelector('#dash-view-all-ledger-btn').addEventListener('click', () => ctx.navigate('ledger'));

  container.querySelectorAll('[data-open-item]').forEach((el) => {
    el.addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      ctx.openItemDrawer(Number(el.getAttribute('data-open-item')));
    });
  });

  container.querySelectorAll('[data-quick-restock]').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const itemId = Number(btn.getAttribute('data-quick-restock'));
      const qty = btn.getAttribute('data-qty') || '1';
      const sku = btn.getAttribute('data-sku') || '';
      btn.disabled = true;
      try {
        const tx = await api.recordMovement({
          item_id: itemId,
          tx_type: 'IN',
          quantity: qty,
          reason: 'Quick reorder restock',
          operator: api.operator,
        });
        audio.playSuccess();
        toasts.success(`Restocked +${qty} (${sku})`, '', async () => {
          await api.undoTransaction(tx.id);
          await ctx.refreshAll();
        });
        await ctx.refreshAll();
      } catch (err) {
        toasts.error(err.message);
        btn.disabled = false;
      }
    });
  });

  container.querySelectorAll('[data-undo-tx]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const txId = Number(btn.getAttribute('data-undo-tx'));
      btn.disabled = true;
      try {
        await api.undoTransaction(txId);
        audio.playSuccess();
        toasts.warn(i18n.t('led.undone'), `Transaction #${txId}`);
        await ctx.refreshAll();
      } catch (err) {
        toasts.error(err.message);
        btn.disabled = false;
      }
    });
  });

  container.querySelectorAll('[data-return-loan]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const loanId = Number(btn.getAttribute('data-return-loan'));
      btn.disabled = true;
      try {
        await api.returnLoan(loanId, { operator: api.operator });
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
