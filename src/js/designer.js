import { renderQR, contrastWarning } from '../lib/qr.js';
import { esc, downloadBlob, toast } from '../lib/util.js';

/**
 * QR card: live preview, style controls, optional download buttons.
 * getText() returns the text to encode (called on every redraw).
 */
export function mountDesigner(root, { getText, initial = {}, downloads = false, fileName = 'qrora' } = {}) {
  const st = {
    style: ['square', 'rounded', 'dots'].includes(initial.style) ? initial.style : 'rounded',
    fg: /^#[0-9a-f]{6}$/i.test(initial.fg || '') ? initial.fg : '#141a2b',
    bg: /^#[0-9a-f]{6}$/i.test(initial.bg || '') ? initial.bg : '#ffffff',
    logoImg: null,
  };
  let last = null;

  root.innerHTML = `
    <div class="stage"><img alt="QR code preview" class="qr-img"></div>
    <p class="warn" hidden></p>
    ${downloads ? `<div class="actions">
      <button type="button" class="btn primary" data-dl="png">Download PNG</button>
      <button type="button" class="btn" data-dl="svg">Download SVG</button>
    </div>` : ''}
    <div class="ctl">
      <span class="label">Dot style</span>
      <div class="seg" role="group" aria-label="Dot style">
        ${['square', 'rounded', 'dots'].map(v => `<button type="button" data-style="${v}" aria-pressed="${v === st.style}">${v[0].toUpperCase() + v.slice(1)}</button>`).join('')}
      </div>
    </div>
    <div class="row2">
      <div><label class="label" for="d-fg">Code color</label><div class="color"><input type="color" id="d-fg" value="${esc(st.fg)}"><code>${esc(st.fg.toUpperCase())}</code></div></div>
      <div><label class="label" for="d-bg">Background</label><div class="color"><input type="color" id="d-bg" value="${esc(st.bg)}"><code>${esc(st.bg.toUpperCase())}</code></div></div>
    </div>
    <div class="ctl">
      <span class="label">Center logo (optional)</span>
      <div class="logo">
        <label class="btn small" for="d-logo">Upload image</label>
        <input type="file" id="d-logo" accept="image/*" hidden>
        <span class="muted small-text" data-logoname>No logo</span>
        <button type="button" class="btn small" data-logoclear hidden>Remove</button>
      </div>
      <p class="muted small-text">Logos are not saved with the link. Add it again before downloading.</p>
    </div>`;

  const $r = s => root.querySelector(s);
  const img = $r('.qr-img'), warn = $r('.warn');

  function draw() {
    try {
      last = renderQR(getText(), { ...st, size: 1024, margin: 3 });
      img.src = last.canvas.toDataURL('image/png');
      img.style.imageRendering = st.style === 'square' ? 'pixelated' : 'auto';
      const w = contrastWarning(st.fg, st.bg);
      warn.textContent = w; warn.hidden = !w;
    } catch (e) {
      warn.textContent = 'This link is too long for a QR code.'; warn.hidden = false;
    }
  }

  root.querySelectorAll('[data-style]').forEach(b => b.onclick = () => {
    st.style = b.dataset.style;
    root.querySelectorAll('[data-style]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    draw();
  });
  for (const [id, key] of [['d-fg', 'fg'], ['d-bg', 'bg']]) {
    const input = $r('#' + id);
    input.addEventListener('input', () => { st[key] = input.value; input.nextElementSibling.textContent = input.value.toUpperCase(); draw(); });
  }
  $r('#d-logo').addEventListener('change', e => {
    const f = e.target.files[0]; if (!f) return;
    const rd = new FileReader();
    rd.onload = () => {
      const im = new Image();
      im.onload = () => { st.logoImg = im; $r('[data-logoname]').textContent = f.name.slice(0, 28); $r('[data-logoclear]').hidden = false; draw(); };
      im.onerror = () => toast('That file is not a usable image.', true);
      im.src = rd.result;
    };
    rd.readAsDataURL(f);
  });
  $r('[data-logoclear]').onclick = () => { st.logoImg = null; $r('#d-logo').value = ''; $r('[data-logoname]').textContent = 'No logo'; $r('[data-logoclear]').hidden = true; draw(); };

  root.querySelectorAll('[data-dl]').forEach(b => b.onclick = () => {
    if (!last) return;
    if (b.dataset.dl === 'png') last.canvas.toBlob(blob => downloadBlob(blob, fileName + '.png'), 'image/png');
    else downloadBlob(new Blob([last.svg], { type: 'image/svg+xml' }), fileName + '.svg');
  });

  draw();
  return {
    redraw: draw,
    get design() { return { style: st.style, fg: st.fg, bg: st.bg }; },
  };
}
