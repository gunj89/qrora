import { renderQR } from '../lib/qr.js';

// Decorative sample QR in the hero (points nowhere real).
const img = document.getElementById('hero-qr');
if (img) {
  const r = renderQR('https://qrora.example/Sample7?q=1', { style: 'rounded', fg: '#141a2b', bg: '#ffffff', size: 640, margin: 2 });
  img.src = r.canvas.toDataURL('image/png');
}
