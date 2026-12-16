import { renderQR } from '../lib/qr.js';
import { $, normalizeUrl, downloadBlob } from '../lib/util.js';

// Decorative sample QR in the hero (points nowhere real).
const img = document.getElementById('hero-qr');
if (img) {
  const r = renderQR('https://qrora.example/Sample7?q=1', { style: 'rounded', fg: '#c1121f', bg: '#ffffff', size: 640, margin: 2 });
  img.src = r.canvas.toDataURL('image/png');
}

// Guest QR: encodes the original link as-is. No account, no short link, no tracking, nothing stored.
const form = $('#quick-form');
if (form) {
  const input = $('#quick-url'), hint = $('#quick-hint'), out = $('#quick-out'), qimg = $('#quick-img');
  let canvas = null;

  function show(bad) {
    hint.textContent = bad || '';
    hint.className = 'hint' + (bad ? ' bad' : '');
  }

  form.addEventListener('submit', e => {
    e.preventDefault();
    const url = normalizeUrl(input.value);
    if (!url) { out.hidden = true; canvas = null; show('Enter a valid link, for example example.com/page'); return; }
    try {
      const r = renderQR(url, { style: 'square', fg: '#111111', bg: '#ffffff', size: 1024, margin: 3 });
      canvas = r.canvas;
      qimg.src = canvas.toDataURL('image/png');
      qimg.style.imageRendering = 'pixelated';
      out.hidden = false;
      show('');
    } catch {
      out.hidden = true; canvas = null;
      show('This link is too long for a QR code.');
    }
  });
  input.addEventListener('input', () => show(''));

  $('#quick-dl').onclick = () => {
    if (canvas) canvas.toBlob(b => downloadBlob(b, 'qr-code.png'), 'image/png');
  };
}