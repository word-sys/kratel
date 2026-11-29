import { api } from './api.js';
import { i18n, escHtml } from './i18n.js';
import { audio, toasts } from './audio_toast.js';
import { openCameraScanner } from './camera_scanner.js';

export class QuickScanController {
  constructor(callbacks) {
    this.callbacks = callbacks; // { onDataChanged, onOpenItem, onOpenNewItemModal, onOpenModal, closeModal }
    this.mode = localStorage.getItem('kratel_scan_mode') || 'OUT';
    this.burstBuffer = '';
    this.lastKeyTime = 0;
  }

  init() {
    this.form = document.getElementById('scan-form');
    this.codeInput = document.getElementById('scan-code-input');
    this.qtyInput = document.getElementById('scan-qty-input');
    this.fromLocSelect = document.getElementById('scan-from-loc');
    this.toLocWrap = document.getElementById('scan-to-loc-wrap');
    this.toLocSelect = document.getElementById('scan-to-loc');
    this.reasonInput = document.getElementById('scan-reason-input');
    this.audioBtn = document.getElementById('scan-audio-btn');
    this.cameraBtn = document.getElementById('scan-camera-btn');

    document.querySelectorAll('.mode-pill[data-mode]').forEach((btn) => {
      btn.addEventListener('click', () => this.setMode(btn.getAttribute('data-mode')));
    });

    this.form.addEventListener('submit', async (e) => {
      e.preventDefault();
      await this.submitCurrent();
    });

    this.audioBtn.addEventListener('click', () => {
      audio.setEnabled(!audio.enabled);
      this.syncAudioButton();
    });

    this.cameraBtn.addEventListener('click', () => {
      openCameraScanner((decodedCode) => {
        this.codeInput.value = decodedCode;
        this.submitCurrent();
      });
    });

    this.bindGlobalScannerShortcuts();
    this.setMode(this.mode);
    this.syncAudioButton();
  }

  syncAudioButton() {
    if (!this.audioBtn) return;
    this.audioBtn.textContent = audio.enabled ? `🔊 ${i18n.t('scan.audioOn')}` : `🔇 ${i18n.t('scan.audioOff')}`;
  }

  setMode(mode) {
    const valid = ['IN', 'OUT', 'LOOKUP', 'TRANSFER', 'ADJUST'].includes(mode) ? mode : 'OUT';
    this.mode = valid;
    localStorage.setItem('kratel_scan_mode', valid);

    document.querySelectorAll('.mode-pill[data-mode]').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-mode') === valid);
    });

    if (this.toLocWrap) {
      this.toLocWrap.classList.toggle('hidden', valid !== 'TRANSFER');
    }
    if (this.qtyInput) {
      this.qtyInput.disabled = valid === 'LOOKUP';
    }
  }

  updateLocations(locations = []) {
    if (!this.fromLocSelect || !this.toLocSelect) return;
    const prevFrom = this.fromLocSelect.value;
    const prevTo = this.toLocSelect.value;

    const autoOption = `<option value="">Auto / Default</option>`;
    const locOptions = locations
      .map((l) => `<option value="${l.id}">${escHtml(l.code)} — ${escHtml(l.name)}</option>`)
      .join('');

    this.fromLocSelect.innerHTML = autoOption + locOptions;
    this.toLocSelect.innerHTML = locOptions;

    if (prevFrom && locations.some((l) => String(l.id) === prevFrom)) {
      this.fromLocSelect.value = prevFrom;
    }
    if (prevTo && locations.some((l) => String(l.id) === prevTo)) {
      this.toLocSelect.value = prevTo;
    } else if (locations.length > 1) {
      this.toLocSelect.value = String(locations[1].id);
    }
  }

  focusInput() {
    if (this.codeInput) {
      this.codeInput.focus();
      this.codeInput.select();
    }
  }

  bindGlobalScannerShortcuts() {
    document.addEventListener('keydown', (e) => {
      const target = e.target;
      const inEditable = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable);

      if (e.key === 'F2' || (e.key === '/' && !inEditable && !e.ctrlKey && !e.metaKey)) {
        e.preventDefault();
        this.focusInput();
        return;
      }

      if (e.altKey && ['1', '2', '3', '4', '5'].includes(e.key)) {
        e.preventDefault();
        const modes = ['IN', 'OUT', 'LOOKUP', 'TRANSFER', 'ADJUST'];
        this.setMode(modes[Number(e.key) - 1]);
        this.focusInput();
        return;
      }

      // USB HID Keyboard-Wedge Scanner Burst Detector:
      // Captures rapid barcode typing (< 55ms between keys) even if focus isn't in the scan bar.
      if (inEditable || e.ctrlKey || e.metaKey || e.altKey) return;
      if (document.querySelector('.modal-backdrop:not(.hidden)')) return;

      const now = performance.now();
      if (now - this.lastKeyTime > 80) {
        this.burstBuffer = '';
      }
      this.lastKeyTime = now;

      if (e.key === 'Enter' && this.burstBuffer.length >= 3) {
        e.preventDefault();
        const code = this.burstBuffer;
        this.burstBuffer = '';
        this.codeInput.value = code;
        this.submitCurrent();
        return;
      }

      if (e.key.length === 1) {
        this.burstBuffer += e.key;
      }
    });
  }

  async submitCurrent() {
    const code = (this.codeInput.value || '').trim();
    if (!code) {
      this.focusInput();
      return;
    }

    const fromVal = this.fromLocSelect.value ? Number(this.fromLocSelect.value) : null;
    const toVal = this.toLocSelect.value ? Number(this.toLocSelect.value) : null;

    const payload = {
      code,
      mode: this.mode,
      quantity: (this.qtyInput.value || '1').trim(),
      location_id: fromVal,
      to_location_id: this.mode === 'TRANSFER' ? toVal : null,
      reason: (this.reasonInput.value || '').trim(),
      operator: api.operator,
    };

    try {
      const res = await api.scan(payload);
      this.codeInput.value = '';
      this.focusInput();

      switch (res.action) {
        case 'LOCATION_SWITCHED':
          audio.playSuccess();
          if (res.switched_location && this.fromLocSelect) {
            this.fromLocSelect.value = String(res.switched_location.id);
          }
          toasts.success(
            `${i18n.t('scan.switchedBin')} ${res.switched_location.code}`,
            res.switched_location.breadcrumb || res.switched_location.name
          );
          break;

        case 'KIT_EXECUTED':
          audio.playSuccess();
          toasts.success(
            `${i18n.t('scan.kitExecuted')}: ${res.executed_kit.name}`,
            `Code: ${res.executed_kit.code}`,
            res.undo_batch_id
              ? async () => {
                  await api.undoBatch(res.undo_batch_id);
                  toasts.warn(i18n.t('led.undone'), res.executed_kit.name);
                  await this.callbacks.onDataChanged();
                }
              : null,
            i18n.t('scan.undo')
          );
          await this.callbacks.onDataChanged();
          break;

        case 'ITEM_LOOKUP':
          audio.playSuccess();
          if (res.item) {
            this.callbacks.onOpenItem(res.item.id);
          }
          break;

        case 'MOVEMENT_RECORDED': {
          audio.playSuccess();
          const tx = res.transaction;
          const item = res.item;
          const title = `${tx.tx_type} ${tx.delta_text} ${item.unit} — ${item.name}`;
          const detail = `SKU: ${item.sku} | Total: ${item.total_stock_text} ${item.unit} (${res.match_source})`;
          toasts.success(
            title,
            detail,
            res.undo_tx_id
              ? async () => {
                  await api.undoTransaction(res.undo_tx_id);
                  toasts.warn(i18n.t('led.undone'), `${item.sku}`);
                  await this.callbacks.onDataChanged();
                }
              : null,
            i18n.t('scan.undo')
          );
          await this.callbacks.onDataChanged();
          break;
        }

        case 'UNKNOWN_BARCODE':
          audio.playUnknown();
          this.showUnknownBarcodeModal(res.scanned_code, res.suggested_sku);
          break;
      }
    } catch (err) {
      audio.playError();
      toasts.error(err.message || 'Scan failed', err.code || '');
      this.focusInput();
    }
  }

  showUnknownBarcodeModal(scannedCode, suggestedSKU) {
    const html = `
      <p>${escHtml(i18n.t('scan.unknownPrompt'))}</p>
      <div style="padding:12px;border-radius:8px;background:var(--bg-elevated);border:1px solid var(--border-subtle);margin-block:12px;">
        <div class="text-small text-muted">Scanned Barcode</div>
        <div class="mono" style="font-size:18px;font-weight:700;">${escHtml(scannedCode)}</div>
      </div>
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:16px;">
        <button type="button" class="btn" id="unk-cancel-btn">${escHtml(i18n.t('common.cancel'))}</button>
        <button type="button" class="btn btn-primary" id="unk-create-btn">${escHtml(i18n.t('scan.createNewItem'))}</button>
      </div>
    `;
    this.callbacks.openModal(i18n.t('scan.unknownTitle'), html, (modalEl) => {
      modalEl.querySelector('#unk-cancel-btn').addEventListener('click', () => {
        this.callbacks.closeModal();
        this.focusInput();
      });
      modalEl.querySelector('#unk-create-btn').addEventListener('click', () => {
        this.callbacks.closeModal();
        this.callbacks.onOpenNewItemModal({
          barcode: scannedCode,
          sku: suggestedSKU || '',
          opening_location_id: this.fromLocSelect.value ? Number(this.fromLocSelect.value) : null,
        });
      });
    });
  }
}
