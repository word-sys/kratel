import { api } from './api.js';
import { i18n, escHtml } from './i18n.js';
import { audio, toasts } from './audio_toast.js';

const csvState = {
  csvText: '',
  preview: null,
  mapping: {},
  mapUnmapped: true,
  policy: 'SKIP',
  dryRunResult: null,
};

export async function renderCSV(container, ctx) {
  container.innerHTML = `
    <div class="view-header">
      <h1 class="view-title">${escHtml(i18n.t('csv.title'))}</h1>
    </div>

    <div class="panel" style="margin-bottom:16px;">
      <div class="panel-header"><h3 class="panel-title">${escHtml(i18n.t('csv.dropTitle'))}</h3></div>
      <div class="panel-body">
        <div class="toolbar">
          <label class="btn" style="cursor:pointer;">
            📄 ${escHtml(i18n.t('csv.uploadFile'))}
            <input type="file" id="csv-file-input" accept=".csv,.tsv,.txt" class="hidden">
          </label>
          <button type="button" class="btn btn-primary" id="csv-analyze-btn">${escHtml(i18n.t('csv.analyze'))}</button>
          <button type="button" class="btn btn-ghost" id="csv-sample-btn">Insert Sample CSV</button>
        </div>
        <textarea id="csv-paste-area" rows="5" class="mono" style="width:100%;"
                  placeholder="${escHtml(i18n.t('csv.pastePlaceholder'))}">${escHtml(csvState.csvText)}</textarea>
      </div>
    </div>

    <div id="csv-mapper-section" class="${csvState.preview ? '' : 'hidden'}"></div>

    <div class="panel" style="margin-top:16px;">
      <div class="panel-header">
        <h3 class="panel-title">${escHtml(i18n.t('csv.exportTitle'))}</h3>
        <label class="checkbox-inline">
          <input type="checkbox" id="csv-bom-chk" checked>
          <span>${escHtml(i18n.t('csv.includeBom'))}</span>
        </label>
      </div>
      <div class="panel-body">
        <div style="display:flex;gap:10px;flex-wrap:wrap;">
          <button type="button" class="btn" data-exp="items">⬇ ${escHtml(i18n.t('csv.exportItems'))}</button>
          <button type="button" class="btn" data-exp="stock_levels">⬇ ${escHtml(i18n.t('csv.exportStock'))}</button>
          <button type="button" class="btn" data-exp="transactions">⬇ ${escHtml(i18n.t('csv.exportLedger'))}</button>
          <button type="button" class="btn" data-exp="reorder">⬇ ${escHtml(i18n.t('csv.exportReorder'))}</button>
        </div>
      </div>
    </div>
  `;

  const pasteArea = container.querySelector('#csv-paste-area');
  const mapperSec = container.querySelector('#csv-mapper-section');

  const analyzeText = async (text) => {
    csvState.csvText = text;
    if (!text.trim()) {
      toasts.warn('Please paste or upload CSV/TSV data first');
      return;
    }
    try {
      const prev = await api.previewCSVText(text);
      csvState.preview = prev;
      csvState.mapping = { ...(prev.suggested_mapping || {}) };
      csvState.dryRunResult = null;
      renderMapperSection(mapperSec, ctx);
    } catch (err) {
      toasts.error(err.message);
    }
  };

  container.querySelector('#csv-file-input').addEventListener('change', async (e) => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    const text = await f.text();
    pasteArea.value = text;
    await analyzeText(text);
  });

  // Auto-analyze immediately on direct Excel / Google Sheets clipboard paste
  pasteArea.addEventListener('paste', () => {
    setTimeout(() => analyzeText(pasteArea.value), 30);
  });

  container.querySelector('#csv-analyze-btn').addEventListener('click', () => analyzeText(pasteArea.value));

  container.querySelector('#csv-sample-btn').addEventListener('click', () => {
    const sample = "Part #\tBarcode\tName\tCategory\tUnit\tQty\tMin Stock\tUnit Cost\tBin\tSupplier\tVoltage\n" +
      "RES-4K7-0805\t869000881001\t4.7kΩ 1% SMD Resistor\tPassives\tpcs\t500\t100\t0.005\tA-01-B1\tMouser / DigiKey Express\t50V\n" +
      "CONN-JST-XH4\t869000881002\tJST-XH 4-Pin Header\tConnectors\tpcs\t40\t15\t0.18\tA-03-B3\tMouser / DigiKey Express\t250V\n";
    pasteArea.value = sample;
    analyzeText(sample);
  });

  container.querySelectorAll('[data-exp]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const bom = container.querySelector('#csv-bom-chk').checked;
      await api.exportCSV(btn.getAttribute('data-exp'), bom);
      toasts.success('CSV Downloaded');
    });
  });

  if (csvState.preview) {
    renderMapperSection(mapperSec, ctx);
  }
}

function renderMapperSection(section, ctx) {
  const prev = csvState.preview;
  if (!prev) {
    section.classList.add('hidden');
    return;
  }
  section.classList.remove('hidden');

  const delimLabel = prev.detected_delimiter === '\t' ? 'TAB (Clipboard TSV)' : (prev.detected_delimiter === ';' ? 'Semicolon (;)' : 'Comma (,)');
  const fields = prev.available_fields || [];

  const rowsHtml = (prev.headers || []).map((hdr, colIdx) => {
    const sample1 = (prev.sample_rows && prev.sample_rows[0] && prev.sample_rows[0][colIdx]) || '';
    const sample2 = (prev.sample_rows && prev.sample_rows[1] && prev.sample_rows[1][colIdx]) || '';
    const curTarget = csvState.mapping[hdr] || '';
    return `
      <tr>
        <td class="mono" style="font-weight:700;">${escHtml(hdr)}</td>
        <td class="text-small text-muted">${escHtml(sample1)}${sample2 ? `<br>${escHtml(sample2)}` : ''}</td>
        <td>
          <select class="csv-map-sel" data-hdr="${escHtml(hdr)}" style="width:100%;">
            ${fields.map((f) => `<option value="${escHtml(f.key)}" ${f.key === curTarget ? 'selected' : ''}>${escHtml(f.label)}</option>`).join('')}
          </select>
        </td>
      </tr>
    `;
  }).join('');

  const dryHtml = csvState.dryRunResult ? renderImportSummary(csvState.dryRunResult) : '';

  section.innerHTML = `
    <div class="panel">
      <div class="panel-header">
        <div>
          <h3 class="panel-title">${escHtml(i18n.t('csv.mappingTitle'))}</h3>
          <div class="text-small text-muted">${escHtml(i18n.t('csv.detectedDelim'))}: <strong class="mono">${escHtml(delimLabel)}</strong> · ${escHtml(i18n.t('csv.rowsDetected'))}: <strong>${prev.total_rows}</strong></div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="btn" id="csv-dry-run-btn">${escHtml(i18n.t('csv.dryRun'))}</button>
          <button type="button" class="btn btn-success" id="csv-commit-btn">${escHtml(i18n.t('csv.commit'))}</button>
        </div>
      </div>
      <div class="panel-body">
        <div class="toolbar" style="margin-bottom:12px;">
          <label class="checkbox-inline">
            <input type="checkbox" id="csv-unmapped-attr" ${csvState.mapUnmapped ? 'checked' : ''}>
            <span>${escHtml(i18n.t('csv.mapUnmapped'))}</span>
          </label>
          <div style="margin-inline-start:auto;display:flex;gap:8px;align-items:center;">
            <label class="text-small text-muted">${escHtml(i18n.t('csv.duplicatePolicy'))}:</label>
            <select id="csv-policy-sel">
              <option value="SKIP" ${csvState.policy === 'SKIP' ? 'selected' : ''}>${escHtml(i18n.t('csv.policySkip'))}</option>
              <option value="UPDATE" ${csvState.policy === 'UPDATE' ? 'selected' : ''}>${escHtml(i18n.t('csv.policyUpdate'))}</option>
              <option value="ADD_STOCK" ${csvState.policy === 'ADD_STOCK' ? 'selected' : ''}>${escHtml(i18n.t('csv.policyAddStock'))}</option>
            </select>
          </div>
        </div>

        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Spreadsheet Header</th>
                <th>Sample Values</th>
                <th>Kratel Target Field</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>

        <div id="csv-dry-result" style="margin-top:14px;">${dryHtml}</div>
      </div>
    </div>
  `;

  section.querySelectorAll('.csv-map-sel').forEach((sel) => {
    sel.addEventListener('change', () => {
      csvState.mapping[sel.getAttribute('data-hdr')] = sel.value;
    });
  });
  section.querySelector('#csv-unmapped-attr').addEventListener('change', (e) => {
    csvState.mapUnmapped = e.target.checked;
  });
  section.querySelector('#csv-policy-sel').addEventListener('change', (e) => {
    csvState.policy = e.target.value;
  });

  const runImport = async (dryRun) => {
    try {
      const res = await api.importCSV({
        csv_text: csvState.csvText,
        column_mapping: csvState.mapping,
        map_unmapped_to_attributes: csvState.mapUnmapped,
        duplicate_policy: csvState.policy,
        dry_run: dryRun,
        operator: api.operator,
      });
      csvState.dryRunResult = res;
      section.querySelector('#csv-dry-result').innerHTML = renderImportSummary(res);
      audio.playSuccess();
      if (!dryRun) {
        toasts.success(
          `CSV Import Committed (+${res.items_created} items, ${res.opening_tx_count} IN txs)`,
          '',
          res.batch_id && res.opening_tx_count > 0
            ? async () => {
                await api.undoBatch(res.batch_id);
                await ctx.refreshAll();
              }
            : null,
          i18n.t('led.batchUndo')
        );
        await ctx.refreshAll();
      }
    } catch (err) {
      audio.playError();
      toasts.error(err.message);
    }
  };

  section.querySelector('#csv-dry-run-btn').addEventListener('click', () => runImport(true));
  section.querySelector('#csv-commit-btn').addEventListener('click', () => runImport(false));
}

function renderImportSummary(r) {
  return `
    <div style="padding:12px;border-radius:8px;background:var(--bg-elevated);border:1px solid ${r.dry_run ? 'var(--accent)' : 'var(--color-in)'};">
      <div style="font-weight:700;margin-bottom:8px;">
        ${r.dry_run ? 'Dry-Run Validation Preview (Zero DB Changes Made)' : 'Import Committed Successfully'}
      </div>
      <div style="display:flex;gap:12px;flex-wrap:wrap;font-size:13px;">
        <span class="badge badge-ok">Created: ${r.items_created}</span>
        <span class="badge badge-TRANSFER">Updated: ${r.items_updated}</span>
        <span class="badge badge-muted">Skipped: ${r.items_skipped}</span>
        <span class="badge badge-muted">Bins Created: ${r.locations_created}</span>
        <span class="badge badge-muted">Suppliers Created: ${r.suppliers_created}</span>
        <span class="badge badge-IN">Opening IN Txs: ${r.opening_tx_count}</span>
        ${r.error_count > 0 ? `<span class="badge badge-out">Errors: ${r.error_count}</span>` : ''}
        ${r.warning_count > 0 ? `<span class="badge badge-warn">Warnings: ${r.warning_count}</span>` : ''}
      </div>
      ${(r.issues && r.issues.length > 0) ? `
        <div style="margin-top:10px;max-height:180px;overflow-y:auto;">
          <table class="data-table">
            <tbody>
              ${r.issues.slice(0, 25).map((iss) => `
                <tr>
                  <td class="mono">Row ${iss.row_number}</td>
                  <td><span class="badge ${iss.severity === 'ERROR' ? 'badge-out' : 'badge-warn'}">${escHtml(iss.severity)}</span></td>
                  <td class="mono">${escHtml(iss.field)}</td>
                  <td>${escHtml(iss.message)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      ` : ''}
    </div>
  `;
}
