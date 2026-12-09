import { escHtml } from './i18n.js';

export function openCameraScanner(onDecoded) {
  const existing = document.getElementById('camera-scanner-modal');
  if (existing) existing.remove();

  const backdrop = document.createElement('div');
  backdrop.id = 'camera-scanner-modal';
  backdrop.className = 'modal-backdrop';

  const hasNativeDetector = typeof window.BarcodeDetector === 'function';
  const secureCtx = window.isSecureContext;

  backdrop.innerHTML = `
    <div class="modal" role="dialog" aria-modal="true">
      <div class="modal-header">
        <h3 class="panel-title">Optical Barcode & QR Scanner</h3>
        <button type="button" class="btn btn-sm btn-ghost" id="cam-close-btn">Close</button>
      </div>
      <div class="modal-body">
        <div id="cam-video-area" class="camera-preview-wrap ${!secureCtx ? 'hidden' : ''}">
          <video id="cam-video" playsinline muted></video>
          <div class="scan-reticle"></div>
        </div>
        <div id="cam-status" class="text-small text-muted" style="margin-block:10px;">
          ${!secureCtx
            ? 'Live webcam/phone streaming requires HTTPS (--tls-auto) on LAN devices. Use the Photo Capture button or manual entry below.'
            : hasNativeDetector
              ? 'Initializing camera… point barcode or QR code inside the amber frame.'
              : 'Camera active. If your browser lacks native BarcodeDetector, use Photo Capture or enter the code manually.'}
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-block:10px;">
          <label class="btn btn-primary" style="cursor:pointer;">
            Capture Photo / Image
            <input type="file" id="cam-file-input" accept="image/*" capture="environment" class="hidden">
          </label>
          <input type="text" id="cam-manual-input" class="mono" placeholder="Or type barcode manually…" style="flex:1;min-width:160px;">
          <button type="button" class="btn btn-success" id="cam-manual-submit">Apply</button>
        </div>
      </div>
    </div>
  `;

  document.body.appendChild(backdrop);

  let stream = null;
  let rafId = 0;
  let closed = false;

  const cleanup = () => {
    closed = true;
    if (rafId) cancelAnimationFrame(rafId);
    if (stream) {
      stream.getTracks().forEach((tr) => tr.stop());
      stream = null;
    }
    backdrop.remove();
  };

  const finishWithCode = (code) => {
    const cleaned = (code || '').trim();
    if (!cleaned) return;
    cleanup();
    onDecoded(cleaned);
  };

  backdrop.querySelector('#cam-close-btn').addEventListener('click', cleanup);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) cleanup();
  });

  const manualInput = backdrop.querySelector('#cam-manual-input');
  backdrop.querySelector('#cam-manual-submit').addEventListener('click', () => finishWithCode(manualInput.value));
  manualInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      finishWithCode(manualInput.value);
    }
  });

  const statusEl = backdrop.querySelector('#cam-status');
  const videoEl = backdrop.querySelector('#cam-video');

  let detector = null;
  if (hasNativeDetector) {
    try {
      detector = new window.BarcodeDetector({
        formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'qr_code', 'data_matrix'],
      });
    } catch (_) {
      detector = null;
    }
  }

  // Photo capture fallback (works on mobile Safari/Chrome over plain HTTP as well)
  backdrop.querySelector('#cam-file-input').addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    if (!detector) {
      statusEl.innerHTML = `<span style="color:var(--color-warn);">Browser image BarcodeDetector unavailable on this engine. Please type the code above or use a USB/Bluetooth scanner.</span>`;
      return;
    }
    try {
      const bitmap = await createImageBitmap(file);
      const codes = await detector.detect(bitmap);
      if (codes && codes.length > 0 && codes[0].rawValue) {
        finishWithCode(codes[0].rawValue);
      } else {
        statusEl.textContent = `No barcode detected in ${escHtml(file.name)}. Try a closer, well-lit photo.`;
      }
    } catch (err) {
      statusEl.textContent = `Image decode error: ${err.message}`;
    }
  });

  // Start live video scanning if secure context & mediaDevices exist
  if (secureCtx && navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
      .then((mediaStream) => {
        if (closed) {
          mediaStream.getTracks().forEach((tr) => tr.stop());
          return;
        }
        stream = mediaStream;
        videoEl.srcObject = mediaStream;
        videoEl.play();

        if (!detector) return;
        let lastScan = 0;
        const tick = async (ts) => {
          if (closed) return;
          if (ts - lastScan > 180 && videoEl.readyState >= 2) {
            lastScan = ts;
            try {
              const found = await detector.detect(videoEl);
              if (found && found.length > 0 && found[0].rawValue) {
                finishWithCode(found[0].rawValue);
                return;
              }
            } catch (_) {}
          }
          rafId = requestAnimationFrame(tick);
        };
        rafId = requestAnimationFrame(tick);
      })
      .catch((err) => {
        statusEl.textContent = `Camera unavailable (${err.message}). Use Photo Capture or type code manually.`;
        backdrop.querySelector('#cam-video-area').classList.add('hidden');
      });
  }
}
