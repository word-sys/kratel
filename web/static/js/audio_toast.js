import { escHtml } from './i18n.js';

class AudioFeedback {
  constructor() {
    this.enabled = localStorage.getItem('kratel_audio') !== 'false';
    this.ctx = null;
  }

  setEnabled(on) {
    this.enabled = Boolean(on);
    localStorage.setItem('kratel_audio', this.enabled ? 'true' : 'false');
  }

  ensureContext() {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return null;
      this.ctx = new Ctor();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  playTone(freq, startOffset, duration, type = 'sine', volume = 0.08) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ctx.currentTime + startOffset);
      gain.gain.setValueAtTime(0.001, ctx.currentTime + startOffset);
      gain.gain.exponentialRampToValueAtTime(volume, ctx.currentTime + startOffset + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + startOffset + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + startOffset);
      osc.stop(ctx.currentTime + startOffset + duration + 0.02);
    } catch (_) {}
  }

  playSuccess() {
    this.playTone(987.77, 0, 0.07, 'triangle', 0.09);
    this.playTone(1318.51, 0.075, 0.11, 'triangle', 0.09);
  }

  playUnknown() {
    this.playTone(587.33, 0, 0.09, 'sine', 0.08);
    this.playTone(440.0, 0.1, 0.13, 'sine', 0.08);
  }

  playError() {
    this.playTone(220.0, 0, 0.12, 'sawtooth', 0.06);
    this.playTone(164.81, 0.13, 0.16, 'sawtooth', 0.06);
  }
}

class ToastManager {
  constructor() {
    this.lastUndoFn = null;
  }

  container() {
    let el = document.getElementById('toast-container');
    if (!el) {
      el = document.createElement('div');
      el.id = 'toast-container';
      el.className = 'toast-container';
      document.body.appendChild(el);
    }
    return el;
  }

  show({ message, detail = '', variant = 'info', undoLabel = 'Undo', onUndo = null, durationMs = 6500 }) {
    const box = this.container();
    const toast = document.createElement('div');
    toast.className = `toast toast-${variant}`;

    const textWrap = document.createElement('div');
    textWrap.innerHTML = `<div style="font-weight:700;font-size:13px;">${escHtml(message)}</div>` +
      (detail ? `<div class="text-muted text-small">${escHtml(detail)}</div>` : '');
    toast.appendChild(textWrap);

    const actions = document.createElement('div');
    actions.style.display = 'flex';
    actions.style.gap = '6px';
    actions.style.alignItems = 'center';

    if (typeof onUndo === 'function') {
      this.lastUndoFn = onUndo;
      const undoBtn = document.createElement('button');
      undoBtn.type = 'button';
      undoBtn.className = 'btn btn-sm btn-primary';
      undoBtn.textContent = undoLabel;
      undoBtn.addEventListener('click', async () => {
        undoBtn.disabled = true;
        try {
          await onUndo();
          if (this.lastUndoFn === onUndo) this.lastUndoFn = null;
          toast.remove();
        } catch (err) {
          undoBtn.disabled = false;
          this.error(err.message || 'Undo failed');
        }
      });
      actions.appendChild(undoBtn);
    }

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'btn btn-sm btn-ghost';
    closeBtn.textContent = 'Close';
    closeBtn.addEventListener('click', () => toast.remove());
    actions.appendChild(closeBtn);

    toast.appendChild(actions);
    box.appendChild(toast);

    while (box.children.length > 4) {
      box.firstElementChild.remove();
    }

    if (durationMs > 0) {
      let timer = setTimeout(() => toast.remove(), durationMs);
      toast.addEventListener('mouseenter', () => clearTimeout(timer));
      toast.addEventListener('mouseleave', () => {
        timer = setTimeout(() => toast.remove(), 3500);
      });
    }
    return toast;
  }

  success(message, detail = '', onUndo = null, undoLabel = 'Undo') {
    return this.show({ message, detail, variant: 'success', onUndo, undoLabel });
  }

  warn(message, detail = '') {
    return this.show({ message, detail, variant: 'warn' });
  }

  error(message, detail = '') {
    return this.show({ message, detail, variant: 'error', durationMs: 8000 });
  }

  async triggerLastUndo() {
    if (typeof this.lastUndoFn === 'function') {
      const fn = this.lastUndoFn;
      this.lastUndoFn = null;
      await fn();
      return true;
    }
    return false;
  }
}

export const audio = new AudioFeedback();
export const toasts = new ToastManager();
