import { account, tablesDB, DB, LINKS, CLICKS, ID, Query, Permission, Role, shortBase } from '../lib/appwrite.js';
import { $, $$, esc, fmt, ago, hostOf, normalizeUrl, randomCode, regionName, toast, copy, errMessage } from '../lib/util.js';
import { mountDesigner } from './designer.js';

const view = $('#view');
let user;
let token = 0; // bumps on every navigation so slow responses from old pages are ignored

const shortUrl = (code, qr = false) => `${shortBase()}/${code}${qr ? '?q=1' : ''}`;
const shortLabel = code => `${shortBase().replace(/^https?:\/\//, '')}/${code}`;
const ownerPerms = uid => [Permission.read(Role.user(uid)), Permission.update(Role.user(uid)), Permission.delete(Role.user(uid))];
const parseDesign = s => { try { return JSON.parse(s || '{}'); } catch { return {}; } };

(async function init() {
  try { user = await account.get(); } catch { location.replace('login.html'); return; }
  $('#who').textContent = user.name || user.email;
  $('#signout').onclick = async () => {
    try { await account.deleteSession({ sessionId: 'current' }); } catch { /* already gone */ }
    location.replace('login.html');
  };
  window.addEventListener('hashchange', route);
  route();
})();

function route() {
  const [page, id] = location.hash.replace(/^#\/?/, '').split('/');
  const my = ++token;
  window.scrollTo(0, 0);
  if (page === 'new') return newView(my);
  if (page === 'link' && id) return detailView(id, my);
  return listView(my);
}

function fail(e, my, back = true) {
  if (my !== token) return;
  if (e && e.code === 401) { location.replace('login.html'); return; }
  view.innerHTML = `<div class="panel empty"><h2>Could not load this page</h2><p class="muted">${esc(errMessage(e))}</p>
    ${back ? '<a class="btn" href="#/">Back to links</a>' : ''}</div>`;
}

/* ---------------------------------------------------------------- links list */

async function listView(my) {
  view.innerHTML = `<div class="head"><h1>Your links</h1><a class="btn primary" href="#/new">New link</a></div>
    <div id="list" class="stack"><div class="panel muted">Loading links…</div></div>`;
  let rows;
  try {
    ({ rows } = await tablesDB.listRows({ databaseId: DB, tableId: LINKS, queries: [Query.orderDesc('$createdAt'), Query.limit(100)] }));
  } catch (e) { return fail(e, my, false); }
  if (my !== token) return;

  const list = $('#list');
  if (!rows.length) {
    list.innerHTML = `<div class="panel empty"><h2>No links yet</h2>
      <p class="muted">Create a tracked link, get a QR code for it, and watch the scans come in.</p>
      <a class="btn primary" href="#/new">Create your first link</a></div>`;
    return;
  }
  list.innerHTML = rows.map(r => `
    <article class="link">
      <div class="link-main">
        <a class="link-title" href="#/link/${esc(r.$id)}">${esc(r.title || hostOf(r.url))}</a>
        <div class="link-short"><code>${esc(shortLabel(r.code))}</code><button type="button" class="chip" data-copy="${esc(shortUrl(r.code))}">Copy</button></div>
        <div class="link-dest" title="${esc(r.url)}">to ${esc(hostOf(r.url))}</div>
      </div>
      <div class="link-stat"><b data-count="${esc(r.$id)}">–</b><span>scans</span></div>
      <label class="switch"><input type="checkbox" data-toggle="${esc(r.$id)}" ${r.active === false ? '' : 'checked'}><span>Active</span></label>
      <a class="btn small" href="#/link/${esc(r.$id)}">Stats and QR</a>
    </article>`).join('');

  $$('[data-copy]', list).forEach(b => b.onclick = () => copy(b.dataset.copy, 'Short link copied'));
  $$('[data-toggle]', list).forEach(cb => cb.onchange = async () => {
    try { await tablesDB.updateRow({ databaseId: DB, tableId: LINKS, rowId: cb.dataset.toggle, data: { active: cb.checked } }); toast(cb.checked ? 'Link is on' : 'Link is off'); }
    catch (e) { cb.checked = !cb.checked; toast(errMessage(e), true); }
  });
  rows.forEach(r => {
    tablesDB.listRows({ databaseId: DB, tableId: CLICKS, queries: [Query.equal('linkId', [r.$id]), Query.limit(1)] })
      .then(res => { const el = list.querySelector(`[data-count="${CSS.escape(r.$id)}"]`); if (el) el.textContent = fmt(res.total); })
      .catch(() => {});
  });
}

/* ------------------------------------------------------------------ new link */

function newView(my) {
  let code = randomCode();
  view.innerHTML = `
    <div class="head"><div><a class="back" href="#/">Back to links</a><h1>New link</h1></div></div>
    <div class="two">
      <form class="panel stack" id="f" novalidate>
        <div><label class="label" for="title">Name (only you see this)</label>
          <input id="title" maxlength="120" placeholder="Spring menu poster" autocomplete="off"></div>
        <div><label class="label" for="url">Where should it go?</label>
          <input id="url" inputmode="url" placeholder="https://yourbrand.com/spring-menu" autocomplete="off" required>
          <p class="hint" id="hint"></p></div>
        <div class="short-preview"><span class="label">Your short link</span><code id="shortline"></code></div>
        <p class="muted small-text">The QR code contains the short link, not the destination. You can change the destination later without reprinting the QR code.</p>
        <button class="btn primary" id="create" type="submit">Create link and QR</button>
      </form>
      <div class="panel stack" id="designer"></div>
    </div>`;

  const designer = mountDesigner($('#designer'), { getText: () => shortUrl(code, true) });
  const showShort = () => { $('#shortline').textContent = shortLabel(code); };
  showShort();

  $('#f').addEventListener('submit', async e => {
    e.preventDefault();
    const url = normalizeUrl($('#url').value);
    const hint = $('#hint');
    if (!url) { hint.textContent = 'Enter a full web address, like https://example.com/page'; hint.className = 'hint bad'; $('#url').focus(); return; }
    hint.textContent = ''; hint.className = 'hint';
    const btn = $('#create'); btn.disabled = true; btn.textContent = 'Creating…';
    for (let i = 0; i < 5; i++) {
      try {
        const row = await tablesDB.createRow({
          databaseId: DB, tableId: LINKS, rowId: ID.unique(),
          data: { code, url, title: $('#title').value.trim() || hostOf(url), userId: user.$id, active: true, design: JSON.stringify(designer.design) },
          permissions: ownerPerms(user.$id),
        });
        toast('Link created');
        location.hash = '#/link/' + row.$id;
        return;
      } catch (ex) {
        if (ex.code === 409) { code = randomCode(); showShort(); designer.redraw(); continue; } // code already taken, try another
        hint.textContent = errMessage(ex); hint.className = 'hint bad';
        break;
      }
    }
    btn.disabled = false; btn.textContent = 'Create link and QR';
  });
}

/* -------------------------------------------------------------- link detail */

const MAX_CLICKS = 1000;

async function loadClicks(linkId) {
  const base = [Query.equal('linkId', [linkId]), Query.orderDesc('$createdAt')];
  const first = await tablesDB.listRows({ databaseId: DB, tableId: CLICKS, queries: [...base, Query.limit(100)] });
  let rows = first.rows;
  const want = Math.min(first.total, MAX_CLICKS);
  const pages = [];
  for (let off = 100; off < want; off += 100) {
    pages.push(tablesDB.listRows({ databaseId: DB, tableId: CLICKS, queries: [...base, Query.limit(100), Query.offset(off)] }));
  }
  for (const p of await Promise.all(pages)) rows = rows.concat(p.rows);
  return { rows, total: first.total };
}

async function detailView(id, my) {
  view.innerHTML = '<div class="panel muted">Loading…</div>';
  let link, clicks;
  try {
    link = await tablesDB.getRow({ databaseId: DB, tableId: LINKS, rowId: id });
    clicks = await loadClicks(id);
  } catch (e) { return fail(e, my); }
  if (my !== token) return;

  let range = 30;
  view.innerHTML = `
    <div class="head">
      <div><a class="back" href="#/">Back to links</a><h1>${esc(link.title || hostOf(link.url))}</h1></div>
      <span class="pill ${link.active === false ? 'off' : 'on'}" id="pill">${link.active === false ? 'Off' : 'Active'}</span>
    </div>
    <div class="shortrow">
      <code>${esc(shortUrl(link.code))}</code>
      <button type="button" class="chip" id="copy-link">Copy link</button>
      <span class="muted dest" title="${esc(link.url)}">to ${esc(hostOf(link.url))}</span>
    </div>
    <div class="two wide-left">
      <div class="stack">
        <div id="stats" class="stack"></div>
      </div>
      <div class="stack">
        <section class="panel stack"><h2>QR code</h2><div id="designer" class="stack"></div></section>
        <form class="panel stack" id="edit" novalidate>
          <h2>Settings</h2>
          <div><label class="label" for="e-title">Name</label><input id="e-title" maxlength="120" value="${esc(link.title || '')}"></div>
          <div><label class="label" for="e-url">Destination</label><input id="e-url" inputmode="url" value="${esc(link.url)}"><p class="hint" id="e-hint"></p></div>
          <label class="switch"><input type="checkbox" id="e-active" ${link.active === false ? '' : 'checked'}><span>Link is active</span></label>
          <div class="actions"><button class="btn primary" type="submit" id="e-save">Save changes</button>
            <button class="btn danger" type="button" id="e-del">Delete</button></div>
        </form>
      </div>
    </div>`;

  $('#copy-link').onclick = () => copy(shortUrl(link.code), 'Short link copied');

  const designer = mountDesigner($('#designer'), {
    getText: () => shortUrl(link.code, true),
    initial: parseDesign(link.design),
    downloads: true,
    fileName: 'qrora-' + link.code,
  });
  const saveStyle = document.createElement('button');
  saveStyle.type = 'button'; saveStyle.className = 'btn small'; saveStyle.textContent = 'Save QR style';
  saveStyle.onclick = async () => {
    try { await tablesDB.updateRow({ databaseId: DB, tableId: LINKS, rowId: id, data: { design: JSON.stringify(designer.design) } }); toast('QR style saved'); }
    catch (e) { toast(errMessage(e), true); }
  };
  $('#designer').appendChild(saveStyle);

  $('#edit').addEventListener('submit', async e => {
    e.preventDefault();
    const url = normalizeUrl($('#e-url').value), hint = $('#e-hint');
    if (!url) { hint.textContent = 'Enter a full web address, like https://example.com/page'; hint.className = 'hint bad'; return; }
    hint.textContent = ''; hint.className = 'hint';
    const btn = $('#e-save'); btn.disabled = true;
    try {
      const upd = await tablesDB.updateRow({ databaseId: DB, tableId: LINKS, rowId: id, data: { title: $('#e-title').value.trim() || hostOf(url), url, active: $('#e-active').checked } });
      link = upd;
      $('h1').textContent = upd.title; $('.dest').textContent = 'to ' + hostOf(upd.url);
      $('#pill').className = 'pill ' + (upd.active === false ? 'off' : 'on'); $('#pill').textContent = upd.active === false ? 'Off' : 'Active';
      toast('Saved. Changes can take up to 30 seconds to reach scans.');
    } catch (ex) { toast(errMessage(ex), true); }
    btn.disabled = false;
  });

  let armed = false;
  $('#e-del').onclick = async () => {
    const b = $('#e-del');
    if (!armed) { armed = true; b.textContent = 'Click again to delete'; setTimeout(() => { armed = false; b.textContent = 'Delete'; }, 4000); return; }
    try { await tablesDB.deleteRow({ databaseId: DB, tableId: LINKS, rowId: id }); toast('Link deleted'); location.hash = '#/'; }
    catch (ex) { toast(errMessage(ex), true); }
  };

  function renderStats() {
    if (my !== token) return;
    const s = summarize(clicks.rows, range);
    const loadedNote = clicks.total > clicks.rows.length ? `<p class="muted small-text">Showing the latest ${fmt(clicks.rows.length)} of ${fmt(clicks.total)} scans.</p>` : '';
    $('#stats').innerHTML = `
      <section class="tiles">
        <div class="tile"><b>${fmt(clicks.total)}</b><span>Total scans</span></div>
        <div class="tile"><b>${fmt(s.inRange)}</b><span>Last ${range} days</span></div>
        <div class="tile"><b>${fmt(s.uniques)}</b><span>Daily uniques</span></div>
        <div class="tile"><b>${s.inRange ? Math.round(s.qr / s.inRange * 100) : 0}%</b><span>From the QR code</span></div>
      </section>
      <section class="panel stack">
        <div class="panel-head"><h2>Scans per day</h2>
          <div class="seg small" role="group" aria-label="Range">${[7, 30, 90].map(d => `<button type="button" data-range="${d}" aria-pressed="${d === range}">${d}d</button>`).join('')}</div></div>
        ${s.inRange || clicks.total ? barChart(s.series) : '<p class="muted">No scans yet. Scan the QR code or open the short link to see it appear here.</p>'}
        ${loadedNote}
      </section>
      <div class="grid2">
        ${breakdown('Countries', s.countries.map(([k, v]) => [regionName(k), v]), s.inRange)}
        ${breakdown('Devices', s.devices.map(([k, v]) => [cap(k), v]), s.inRange)}
        ${breakdown('Browsers', s.browsers, s.inRange)}
        ${breakdown('Where from', s.referrers.map(([k, v]) => [cap(k), v]), s.inRange)}
      </div>
      <section class="panel stack"><h2>Recent scans</h2>${recentTable(clicks.rows.slice(0, 10))}</section>`;
    $$('[data-range]').forEach(b => b.onclick = () => { range = +b.dataset.range; renderStats(); });
  }
  renderStats();
}

/* ---------------------------------------------------------------- analytics */

const cap = t => (t === 'direct' || ['mobile', 'tablet', 'desktop'].includes(t)) ? t[0].toUpperCase() + t.slice(1) : t;

function localDay(d) { return d.toLocaleDateString('en-CA'); } // YYYY-MM-DD in the viewer's timezone

function summarize(rows, days) {
  const since = new Date(); since.setHours(0, 0, 0, 0); since.setDate(since.getDate() - (days - 1));
  const inRange = rows.filter(r => new Date(r.$createdAt) >= since);
  const tally = key => {
    const m = new Map();
    inRange.forEach(r => { const k = r[key] || 'Unknown'; m.set(k, (m.get(k) || 0) + 1); });
    return [...m].sort((a, b) => b[1] - a[1]).slice(0, 6);
  };
  const perDay = new Map();
  inRange.forEach(r => { const k = localDay(new Date(r.$createdAt)); perDay.set(k, (perDay.get(k) || 0) + 1); });
  const series = [];
  for (let i = 0; i < days; i++) {
    const d = new Date(since); d.setDate(since.getDate() + i);
    series.push({ day: d, value: perDay.get(localDay(d)) || 0 });
  }
  return {
    inRange: inRange.length,
    uniques: new Set(inRange.map(r => r.visitor)).size, // visitor ids rotate daily, so this counts unique people per day
    qr: inRange.filter(r => r.source === 'qr').length,
    series,
    countries: tally('country'), devices: tally('device'), browsers: tally('browser'), referrers: tally('referrer'),
  };
}

function niceScale(max) {
  const raw = Math.max(max, 1) / 4;
  const pow = 10 ** Math.floor(Math.log10(raw));
  let step = [1, 2, 5, 10].map(m => m * pow).find(s => s >= raw);
  if (step < 1) step = 1;
  return { step, top: Math.ceil(Math.max(max, 1) / step) * step };
}

function barChart(series) {
  const W = 640, H = 200, pl = 34, pr = 6, pt = 10, pb = 24;
  const max = Math.max(...series.map(p => p.value), 0);
  const { step, top } = niceScale(max);
  const iw = W - pl - pr, ih = H - pt - pb;
  const bw = iw / series.length, bar = Math.max(2, bw * 0.68);
  const y = v => pt + ih - (v / top) * ih;
  let g = '';
  for (let v = 0; v <= top; v += step) g += `<line x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}" class="grid"/><text x="${pl - 6}" y="${y(v) + 4}" text-anchor="end" class="axis">${fmt(v)}</text>`;
  const bars = series.map((p, i) => {
    const h = (p.value / top) * ih, x = pl + i * bw + (bw - bar) / 2;
    const label = p.day.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
    return `<rect x="${x.toFixed(1)}" y="${(pt + ih - h).toFixed(1)}" width="${bar.toFixed(1)}" height="${Math.max(h, p.value ? 1 : 0).toFixed(1)}" rx="2" class="bar"><title>${label}: ${p.value} scan${p.value === 1 ? '' : 's'}</title></rect>`;
  }).join('');
  const lab = i => `<text x="${(pl + i * bw + bw / 2).toFixed(1)}" y="${H - 6}" text-anchor="${i === 0 ? 'start' : i === series.length - 1 ? 'end' : 'middle'}" class="axis">${series[i].day.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</text>`;
  const labels = lab(0) + (series.length > 2 ? lab(Math.floor((series.length - 1) / 2)) : '') + lab(series.length - 1);
  return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="Scans per day">${g}${bars}${labels}</svg>`;
}

function breakdown(title, items, total) {
  const rows = items.length
    ? items.map(([k, v]) => {
      const pct = total ? Math.round(v / total * 100) : 0;
      return `<li><div class="bk-row"><span class="bk-name">${esc(k)}</span><span class="bk-val">${fmt(v)} <i>${pct}%</i></span></div><div class="bk-bar"><span style="width:${pct}%"></span></div></li>`;
    }).join('')
    : '<li class="muted">No data yet</li>';
  return `<section class="panel stack"><h2>${esc(title)}</h2><ul class="bk">${rows}</ul></section>`;
}

function recentTable(rows) {
  if (!rows.length) return '<p class="muted">Nothing yet.</p>';
  return `<div class="tablewrap"><table><thead><tr><th>When</th><th>From</th><th>Country</th><th>Device</th><th>Referrer</th></tr></thead><tbody>
    ${rows.map(r => `<tr><td>${esc(ago(r.$createdAt))}</td><td>${r.source === 'qr' ? 'QR code' : 'Link'}</td><td>${esc(regionName(r.country))}</td><td>${esc([r.device, r.browser].filter(Boolean).join(' · '))}</td><td>${esc(r.referrer || 'direct')}</td></tr>`).join('')}
  </tbody></table></div>`;
}
