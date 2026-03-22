/* ═══════════════════════════════════════
   FUTBOLSCAN — EXPORT ENGINE
   High-quality PNG export + clipboard copy
═══════════════════════════════════════ */

const Exporter = (() => {

  const FORMATS = {
    '1080-1080': { w: 1080, h: 1080,  label: 'Instagram Cuadrado' },
    '1080-1350': { w: 1080, h: 1350,  label: 'Instagram Retrato' },
    '1200-675':  { w: 1200, h: 675,   label: 'Twitter Horizontal' },
    '1080-566':  { w: 1080, h: 566,   label: 'Twitter Alt' },
  };

  function loadHtml2Canvas() {
    if (window.html2canvas) return Promise.resolve(window.html2canvas);
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js';
      script.onload  = () => resolve(window.html2canvas);
      script.onerror = () => reject(new Error('No se pudo cargar html2canvas'));
      document.head.appendChild(script);
    });
  }

  async function renderToCanvas(cardEl) {
    const h2c = await loadHtml2Canvas();
    await document.fonts.ready;

    const isDark = document.documentElement.getAttribute('data-theme') !== 'light';
    return h2c(cardEl, {
      backgroundColor: isDark ? '#141414' : '#F5F5F5',
      scale: 3,          // Alta resolución
      useCORS: true,
      allowTaint: true,
      logging: false,
      width:  cardEl.offsetWidth,
      height: cardEl.offsetHeight,
    });
  }

  async function exportCard(cardEl, formatKey, filename) {
    const format = FORMATS[formatKey] || FORMATS['1080-1080'];
    const src    = await renderToCanvas(cardEl);

    const out = document.createElement('canvas');
    out.width  = format.w;
    out.height = format.h;
    const ctx  = out.getContext('2d');

    const isDark = document.documentElement.getAttribute('data-theme') !== 'light';
    ctx.fillStyle = isDark ? '#141414' : '#F5F5F5';
    ctx.fillRect(0, 0, format.w, format.h);

    // Centrar y escalar preservando proporción
    const scale  = Math.min(format.w / src.width, format.h / src.height);
    const sw     = src.width  * scale;
    const sh     = src.height * scale;
    const ox     = (format.w - sw) / 2;
    const oy     = (format.h - sh) / 2;

    // Activar alta calidad de interpolación
    ctx.imageSmoothingEnabled  = true;
    ctx.imageSmoothingQuality  = 'high';
    ctx.drawImage(src, ox, oy, sw, sh);

    const link     = document.createElement('a');
    link.download  = filename || `futbolscan_${Date.now()}.png`;
    link.href      = out.toDataURL('image/png', 1.0);
    link.click();

    return out; // devuelve el canvas para uso posterior (clipboard)
  }

  async function copyToClipboard(cardEl) {
    if (!navigator.clipboard || !window.ClipboardItem) {
      return { ok: false, reason: 'no-api' };
    }
    try {
      const src  = await renderToCanvas(cardEl);
      return new Promise(resolve => {
        src.toBlob(async blob => {
          try {
            await navigator.clipboard.write([
              new ClipboardItem({ 'image/png': blob })
            ]);
            resolve({ ok: true });
          } catch (e) {
            resolve({ ok: false, reason: e.message });
          }
        }, 'image/png', 1.0);
      });
    } catch (e) {
      return { ok: false, reason: e.message };
    }
  }

  function getFormat(key) { return FORMATS[key] || FORMATS['1080-1080']; }

  return { exportCard, copyToClipboard, getFormat, FORMATS };

})();
