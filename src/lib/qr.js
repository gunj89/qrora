import qrcode from 'qrcode-generator';

if (qrcode.stringToBytesFuncs && qrcode.stringToBytesFuncs['UTF-8']) {
  qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8'];
}

const inFinder = (r, c, n) => (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7);

export function luminance(hex) {
  const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(v => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

export function contrastWarning(fg, bg) {
  const a = luminance(fg), b = luminance(bg);
  const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  if (a > b) return 'Light code on a dark background. Some scanner apps cannot read inverted codes.';
  if (ratio < 3) return 'Low contrast between code and background. Phones may fail to scan it.';
  return '';
}

/**
 * Draws a QR code.
 * opts: { style: 'square'|'rounded'|'dots', fg, bg, size (px), margin (modules), logoImg (HTMLImageElement|null) }
 * returns { canvas, svg, modules }
 */
export function renderQR(text, opts = {}) {
  const { style = 'rounded', fg = '#141a2b', bg = '#ffffff', size = 1024, margin = 3, logoImg = null } = opts;
  const qr = qrcode(0, logoImg ? 'H' : 'M'); // a logo covers part of the code, so use the highest error correction
  qr.addData(text, 'Byte');
  qr.make();

  const n = qr.getModuleCount();
  const total = n + 2 * margin;
  const cell = Math.max(1, Math.floor(size / total));
  const S = cell * total;

  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = S;
  const ctx = canvas.getContext('2d');
  const rr = (x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); ctx.fill(); };
  const srr = (x, y, w, h, r, fill) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`;

  ctx.fillStyle = bg; ctx.fillRect(0, 0, S, S);
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${S}" height="${S}" shape-rendering="${style === 'square' ? 'crispEdges' : 'geometricPrecision'}"><rect width="${total}" height="${total}" fill="${bg}"/>`;

  let hole = null;
  if (logoImg) {
    const hs = Math.round(n * 0.22) | 1;
    const start = Math.floor((n - hs) / 2);
    hole = { a: start - 1, b: start + hs };
  }
  const inHole = (r, c) => hole && r > hole.a && r < hole.b && c > hole.a && c < hole.b;

  ctx.fillStyle = fg;
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    if (!qr.isDark(r, c) || inFinder(r, c, n) || inHole(r, c)) continue;
    const x = (c + margin) * cell, y = (r + margin) * cell, sx = c + margin, sy = r + margin;
    if (style === 'square') { ctx.fillRect(x, y, cell, cell); svg += `<rect x="${sx}" y="${sy}" width="1" height="1" fill="${fg}"/>`; }
    else if (style === 'rounded') { rr(x + cell * .04, y + cell * .04, cell * .92, cell * .92, cell * .32); svg += srr(sx + .04, sy + .04, .92, .92, .32, fg); }
    else { ctx.beginPath(); ctx.arc(x + cell / 2, y + cell / 2, cell * .43, 0, Math.PI * 2); ctx.fill(); svg += `<circle cx="${sx + .5}" cy="${sy + .5}" r=".43" fill="${fg}"/>`; }
  }

  const rad = style === 'square' ? 0 : style === 'rounded' ? 1.6 : 2.4;
  [[0, 0], [0, n - 7], [n - 7, 0]].forEach(([r, c]) => {
    const X = c + margin, Y = r + margin;
    ctx.fillStyle = fg; rr(X * cell, Y * cell, 7 * cell, 7 * cell, rad * cell);
    ctx.fillStyle = bg; rr((X + 1) * cell, (Y + 1) * cell, 5 * cell, 5 * cell, Math.max(0, rad - .8) * cell);
    ctx.fillStyle = fg; rr((X + 2) * cell, (Y + 2) * cell, 3 * cell, 3 * cell, Math.max(0, rad - 1.2) * cell);
    svg += srr(X, Y, 7, 7, rad, fg) + srr(X + 1, Y + 1, 5, 5, Math.max(0, rad - .8), bg) + srr(X + 2, Y + 2, 3, 3, Math.max(0, rad - 1.2), fg);
  });

  if (hole && logoImg) {
    const x0 = (hole.a + 1 + margin) * cell, w = (hole.b - hole.a - 1) * cell, pad = cell * .5;
    ctx.fillStyle = bg; rr(x0, x0, w, w, cell);
    const box = w - pad * 2, k = Math.min(box / logoImg.width, box / logoImg.height);
    const iw = logoImg.width * k, ih = logoImg.height * k;
    ctx.drawImage(logoImg, x0 + pad + (box - iw) / 2, x0 + pad + (box - ih) / 2, iw, ih);
    // SVG: embed the logo through the canvas so the file stays self-contained
    const tmp = document.createElement('canvas'); tmp.width = Math.ceil(iw); tmp.height = Math.ceil(ih);
    tmp.getContext('2d').drawImage(logoImg, 0, 0, tmp.width, tmp.height);
    const sx0 = hole.a + 1 + margin, sw = hole.b - hole.a - 1, sbox = sw - 1, sk = Math.min(sbox / logoImg.width, sbox / logoImg.height);
    svg += srr(sx0, sx0, sw, sw, 1, bg) + `<image href="${tmp.toDataURL('image/png')}" x="${sx0 + .5 + (sbox - logoImg.width * sk) / 2}" y="${sx0 + .5 + (sbox - logoImg.height * sk) / 2}" width="${logoImg.width * sk}" height="${logoImg.height * sk}"/>`;
  }
  svg += '</svg>';
  return { canvas, svg, modules: n };
}
