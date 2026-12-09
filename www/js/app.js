/* ==========================================================
   مذاكرتي — الإصدار 4
   منطقة الكتابة مع راحة الإيد على الشاشة:
   - أي لمس بره المستطيل (راحة الإيد) بيتجاهل تماماً ومبيأثرش على اللي جوه
   - جوه المستطيل: صباع واحد/قلم = كتابة، صباعين = تحريك الصفحة
   ========================================================== */
import * as pdfjsLib from '../lib/pdf.min.js';
pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('../lib/pdf.worker.min.js', import.meta.url).href;

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const now = () => performance.now();
const raf = requestAnimationFrame;

/* ---------------- Capacitor ---------------- */
const Cap = window.Capacitor;
const isNative = !!(Cap && Cap.isNativePlatform && Cap.isNativePlatform());
function plugin(name) {
  if (!isNative) return null;
  try {
    if (Cap.Plugins && Cap.Plugins[name]) return Cap.Plugins[name];
    if (Cap.registerPlugin) { const p = Cap.registerPlugin(name); Cap.Plugins[name] = p; return p; }
  } catch (e) { console.warn(e); }
  return null;
}

/* ---------------- قاعدة البيانات ---------------- */
const DB = (() => {
  let dbp;
  const open = () => dbp || (dbp = new Promise((res, rej) => {
    const r = indexedDB.open('studypad', 1);
    r.onupgradeneeded = () => {
      const d = r.result;
      d.createObjectStore('docs', { keyPath: 'id' });
      d.createObjectStore('pages');
      d.createObjectStore('files');
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  }));
  async function run(store, mode, fn) {
    const d = await open();
    return new Promise((res, rej) => {
      const t = d.transaction(store, mode);
      let out; const req = fn(t.objectStore(store));
      if (req) req.onsuccess = () => { out = req.result; };
      t.oncomplete = () => res(out);
      t.onerror = () => rej(t.error);
      t.onabort = () => rej(t.error);
    });
  }
  return {
    allDocs: () => run('docs', 'readonly', s => s.getAll()),
    getDoc: id => run('docs', 'readonly', s => s.get(id)),
    putDoc: d => run('docs', 'readwrite', s => s.put(d)),
    delDoc: id => run('docs', 'readwrite', s => s.delete(id)),
    getPages: id => run('pages', 'readonly', s => s.get(id)),
    putPages: (id, p) => run('pages', 'readwrite', s => s.put(p, id)),
    delPages: id => run('pages', 'readwrite', s => s.delete(id)),
    getFile: k => run('files', 'readonly', s => s.get(k)),
    putFile: (k, v) => run('files', 'readwrite', s => s.put(v, k)),
    delFile: k => run('files', 'readwrite', s => s.delete(k)),
  };
})();
try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) {}

/* ---------------- الإعدادات ---------------- */
const DEF = {
  theme: (window.matchMedia && matchMedia('(prefers-color-scheme: light)').matches) ? 'light' : 'dark',
  penOnly: false, penAutoDone: false, pressure: true, tool: 'pen',
  pen: { c: '#111111', s: 2.6 }, hl: { c: '#ffd400', s: 20 }, er: { s: 28 },
  fullscreen: false, zoomLock: false, uiHidden: false,
  fab: null,
  focus: false, fr: { x: .08, y: .30, w: .84, h: .30 },
};
let ST;
try { ST = Object.assign(structuredClone(DEF), JSON.parse(localStorage.getItem('sp.settings') || '{}')); } catch (e) { ST = structuredClone(DEF); }
const saveSettings = () => localStorage.setItem('sp.settings', JSON.stringify(ST));

const PEN_COLORS = ['#111111', '#1e4fd8', '#d62828', '#138a36', '#7b2cbf', '#e76f00', '#ffffff'];
const HL_COLORS = ['#ffd400', '#7bf542', '#ff6ec7', '#4cc9f0', '#ff9f1c', '#b388ff'];
const PAPER = {
  white: { bg: '#ffffff', line: 'rgba(70,110,190,.28)', dot: 'rgba(70,100,160,.55)' },
  cream: { bg: '#fbf6e9', line: 'rgba(150,120,70,.30)', dot: 'rgba(140,110,60,.55)' },
  dark:  { bg: '#1c1c1f', line: 'rgba(255,255,255,.13)', dot: 'rgba(255,255,255,.30)' },
};
const A4 = 1414;
const PALM = 70;   // لمسة أعرض من كده (بكسل) = كف الإيد

const IC = {
  sun: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  moon: '<svg viewBox="0 0 24 24"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>',
  fsOn: '<svg viewBox="0 0 24 24"><path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3"/></svg>',
  fsOff: '<svg viewBox="0 0 24 24"><path d="M8 3v3a2 2 0 0 1-2 2H3M21 8h-3a2 2 0 0 1-2-2V3M3 16h3a2 2 0 0 1 2 2v3M16 21v-3a2 2 0 0 1 2-2h3"/></svg>',
  lock: '<svg viewBox="0 0 24 24"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
  unlock: '<svg viewBox="0 0 24 24"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.9-1"/></svg>',
  pen: '<svg viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
  hl: '<svg viewBox="0 0 24 24"><path d="m9 11-6 6v3h9l3-3"/><path d="m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4"/></svg>',
  er: '<svg viewBox="0 0 24 24"><path d="m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21"/><path d="M22 21H7"/><path d="m5 11 9 9"/></svg>',
  hand: '<svg viewBox="0 0 24 24"><path d="M18 11V6a2 2 0 0 0-4 0"/><path d="M14 10V4a2 2 0 0 0-4 0v2"/><path d="M10 10.5V6a2 2 0 0 0-4 0v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-6-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15"/></svg>',
  doc: '<svg viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/></svg>',
};

/* ---------------- أدوات الواجهة ---------------- */
let toastT;
function toast(msg, ms = 2200) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), ms);
}
function loading(msg) {
  const l = $('#loading');
  if (msg === false) return l.classList.add('hidden');
  $('#loadingText').textContent = msg; l.classList.remove('hidden');
}
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let modalStack = [];
function modal({ title = '', text = '', html = '', input = null, buttons = [{ label: 'تمام', value: 'ok', primary: true }], onMount }) {
  return new Promise(resolve => {
    const back = document.createElement('div');
    back.className = 'modal-back';
    back.innerHTML = `<div class="modal">
      ${title ? `<h3>${esc(title)}</h3>` : ''}
      ${text ? `<p>${esc(text)}</p>` : ''}
      ${html}
      ${input ? `<input class="field" id="mInput" value="${esc(input.value || '')}" placeholder="${esc(input.placeholder || '')}" ${input.type ? `type="${input.type}"` : ''}>` : ''}
      <div class="btns">${buttons.map((b, i) => `<button class="btn ${b.primary ? 'primary' : ''} ${b.danger ? 'danger' : ''}" data-i="${i}">${esc(b.label)}</button>`).join('')}</div>
    </div>`;
    const close = v => {
      back.remove(); modalStack = modalStack.filter(m => m !== entry);
      if (typeof scheduleZones === 'function') scheduleZones();
      resolve({ btn: v, root: back, value: input ? back.querySelector('#mInput').value.trim() : null });
    };
    const entry = { close: () => close(null) };
    back.addEventListener('pointerdown', e => { if (e.target === back) close(null); });
    back.querySelectorAll('.btns .btn').forEach(b => b.onclick = () => close(buttons[+b.dataset.i].value));
    $('#modalRoot').appendChild(back);
    modalStack.push(entry);
    if (typeof scheduleZones === 'function') scheduleZones();
    if (onMount) onMount(back);
    const inp = back.querySelector('#mInput');
    if (inp) {
      setTimeout(() => { inp.focus(); inp.select(); }, 60);
      inp.addEventListener('keydown', e => { if (e.key === 'Enter') { const p = buttons.find(b => b.primary); close(p ? p.value : 'ok'); } });
    }
  });
}

/* ---------------- الثيم ---------------- */
function applyTheme() {
  document.documentElement.dataset.theme = ST.theme;
  $('#themeBtn').innerHTML = ST.theme === 'dark' ? IC.sun : IC.moon;
  const col = ST.theme === 'dark' ? '#111113' : '#ffffff';
  $('meta[name=theme-color]').content = col;
  const SB = plugin('StatusBar');
  if (SB && !ST.fullscreen) {
    try {
      SB.setBackgroundColor({ color: col }).catch(() => {});
      SB.setStyle({ style: ST.theme === 'dark' ? 'DARK' : 'LIGHT' }).catch(() => {});
    } catch (e) {}
  }
}
function toggleTheme() { ST.theme = ST.theme === 'dark' ? 'light' : 'dark'; saveSettings(); applyTheme(); }

/* ---------------- ملء الشاشة ---------------- */
async function applyFullscreen() {
  $$('.fs-btn').forEach(b => { b.innerHTML = ST.fullscreen ? IC.fsOff : IC.fsOn; b.classList.toggle('on', ST.fullscreen); });
  if (isNative) {
    const IM = plugin('Immersive'), SB = plugin('StatusBar');
    try { if (IM) await (ST.fullscreen ? IM.enter() : IM.exit()); } catch (e) { console.warn('Immersive', e); }
    try { if (SB) await (ST.fullscreen ? SB.hide() : SB.show()); } catch (e) {}
    setTimeout(scheduleZones, 400);
    if (!ST.fullscreen) applyTheme();
  } else {
    try {
      if (ST.fullscreen && !document.fullscreenElement && document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen();
      if (!ST.fullscreen && document.fullscreenElement) await document.exitFullscreen();
    } catch (e) {}
  }
}
function toggleFullscreen() {
  ST.fullscreen = !ST.fullscreen; saveSettings(); applyFullscreen();
  toast(ST.fullscreen ? '⛶ ملء الشاشة' : 'خرجت من ملء الشاشة');
}
$$('.fs-btn').forEach(b => b.addEventListener('click', toggleFullscreen));
document.addEventListener('fullscreenchange', () => {
  if (!isNative && !document.fullscreenElement && ST.fullscreen) { ST.fullscreen = false; saveSettings(); applyFullscreen(); }
});

/* ==========================================================
   المكتبة
   ========================================================== */
let DOCS = [];
const KIND_LABEL = { notebook: 'دفتر', pdf: 'PDF', image: 'صور' };
async function loadLibrary() {
  DOCS = (await DB.allDocs()) || [];
  DOCS.sort((a, b) => b.updated - a.updated);
  renderLibrary();
}
function fmtDate(t) {
  try { return new Date(t).toLocaleDateString('ar-EG', { day: 'numeric', month: 'short' }); } catch (e) { return ''; }
}
function renderLibrary() {
  const q = $('#searchInput').value.trim().toLowerCase();
  const list = DOCS.filter(d => !q || d.title.toLowerCase().includes(q));
  $('#docGrid').innerHTML = list.map(d => `
    <div class="doc" data-id="${d.id}" role="button">
      <div class="thumb">${d.thumb ? `<img src="${d.thumb}" alt="">` : IC.doc}</div>
      <div class="info">
        <div class="name">${esc(d.title)}</div>
        <div class="meta"><span class="tag">${KIND_LABEL[d.kind] || ''}</span><span>${d.count || 0} صفحة</span><span>· ${fmtDate(d.updated)}</span></div>
      </div>
      <button class="dots" data-menu="${d.id}" title="خيارات"><svg viewBox="0 0 24 24"><circle cx="12" cy="5" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="12" cy="19" r="1.2"/></svg></button>
    </div>`).join('');
  $('#emptyState').classList.toggle('hidden', DOCS.length > 0);
}
$('#docGrid').addEventListener('click', e => {
  const m = e.target.closest('[data-menu]');
  if (m) { e.stopPropagation(); docMenu(m.dataset.menu); return; }
  const d = e.target.closest('.doc');
  if (d) openEditor(d.dataset.id);
});
$('#searchInput').addEventListener('input', renderLibrary);

async function docMenu(id) {
  const d = DOCS.find(x => x.id === id); if (!d) return;
  const r = await modal({
    title: d.title,
    buttons: [{ label: 'فتح', value: 'open', primary: true }, { label: 'إعادة تسمية', value: 'rename' }, { label: 'حذف', value: 'del', danger: true }, { label: 'إلغاء', value: null }],
  });
  if (r.btn === 'open') openEditor(id);
  if (r.btn === 'rename') {
    const n = await modal({ title: 'إعادة تسمية', input: { value: d.title }, buttons: [{ label: 'حفظ', value: 'ok', primary: true }, { label: 'إلغاء', value: null }] });
    if (n.btn === 'ok' && n.value) { d.title = n.value; await DB.putDoc(d); renderLibrary(); }
  }
  if (r.btn === 'del') {
    const c = await modal({ title: 'حذف الملف؟', text: `هيتحذف "${d.title}" بكل الكتابة اللي فيه ومش هينفع يرجع.`, buttons: [{ label: 'احذف', value: 'yes', danger: true }, { label: 'إلغاء', value: null }] });
    if (c.btn === 'yes') {
      const pages = await DB.getPages(id) || [];
      for (const p of pages) if (p.fileKey) await DB.delFile(p.fileKey).catch(() => {});
      if (d.pdfKey) await DB.delFile(d.pdfKey).catch(() => {});
      await DB.delPages(id); await DB.delDoc(id);
      DOCS = DOCS.filter(x => x.id !== id); renderLibrary(); toast('اتحذف');
    }
  }
}

$('#newNoteBtn').onclick = async () => {
  const pick = { bg: 'lined', paper: ST.theme === 'dark' ? 'dark' : 'white', orient: 'p' };
  const r = await modal({
    title: 'دفتر جديد',
    input: { value: 'مذاكرة ' + fmtDate(Date.now()), placeholder: 'اسم الدفتر' },
    html: `
      <div class="label">شكل الورقة</div>
      <div class="choice-row" data-k="bg">
        <button data-v="plain"><i class="pv plain"></i>سادة</button>
        <button data-v="lined"><i class="pv lined"></i>مسطّر</button>
        <button data-v="grid"><i class="pv grid"></i>مربعات</button>
        <button data-v="dots"><i class="pv dots"></i>نقط</button>
      </div>
      <div class="label">لون الورق</div>
      <div class="choice-row" data-k="paper">
        <button data-v="white"><i class="pc white"></i>أبيض</button>
        <button data-v="cream"><i class="pc cream"></i>كريمي</button>
        <button data-v="dark"><i class="pc dark"></i>غامق</button>
      </div>
      <div class="label">اتجاه الصفحة</div>
      <div class="choice-row" data-k="orient">
        <button data-v="p"><i class="or-icon"></i>طولي</button>
        <button data-v="l"><i class="or-icon land"></i>عرضي</button>
      </div>`,
    buttons: [{ label: 'إنشاء', value: 'ok', primary: true }, { label: 'إلغاء', value: null }],
    onMount: root => {
      root.querySelectorAll('.choice-row').forEach(row => {
        const k = row.dataset.k;
        const sync = () => row.querySelectorAll('button').forEach(b => b.classList.toggle('sel', b.dataset.v === pick[k]));
        row.onclick = e => { const b = e.target.closest('button'); if (b) { pick[k] = b.dataset.v; sync(); } };
        sync();
      });
      $('.modal', root).insertBefore($('#mInput', root), $('.label', root));
    },
  });
  if (r.btn !== 'ok') return;
  const h = pick.orient === 'l' ? Math.round(1000 / 1.414) : A4;
  const id = uid();
  const pages = [{ id: uid(), kind: 'blank', bg: pick.bg, h, strokes: [] }];
  const meta = { id, title: r.value || 'دفتر جديد', kind: 'notebook', created: Date.now(), updated: Date.now(), paper: pick.paper, bg: pick.bg, orient: pick.orient, count: 1, thumb: null };
  meta.thumb = await makeThumb(meta, pages, null);
  await DB.putPages(id, pages); await DB.putDoc(meta);
  await loadLibrary();
  openEditor(id);
};

$('#openFileBtn').onclick = () => { $('#fileInput').value = ''; $('#fileInput').click(); };
$('#fileInput').addEventListener('change', async e => {
  const files = [...e.target.files]; if (!files.length) return;
  const pdfs = files.filter(f => f.type === 'application/pdf' || /\.pdf$/i.test(f.name));
  const imgs = files.filter(f => !pdfs.includes(f) && (f.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp|heic)$/i.test(f.name)));
  let lastId = null;
  try {
    for (const f of pdfs) lastId = await importPdf(f);
    if (imgs.length) lastId = await importImages(imgs);
  } catch (err) {
    console.error(err); loading(false);
    modal({ title: 'مقدرتش أفتح الملف', text: 'ممكن يكون الملف تالف أو محمي بباسورد. جرّب ملف تاني.' });
    return;
  }
  loading(false);
  await loadLibrary();
  if (lastId) openEditor(lastId);
});
async function importPdf(file) {
  loading('جارِ فتح ' + file.name + ' ...');
  const buf = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(buf.slice(0)) }).promise;
  const pages = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const pg = await pdf.getPage(i);
    const v = pg.getViewport({ scale: 1 });
    pages.push({ id: uid(), kind: 'pdf', pi: i, h: Math.round(1000 * v.height / v.width * 10) / 10, strokes: [] });
    if (i % 10 === 0) loading(`جارِ تجهيز الصفحات ${i} / ${pdf.numPages}`);
  }
  const id = uid(), pdfKey = id + ':pdf';
  const meta = { id, title: file.name.replace(/\.pdf$/i, ''), kind: 'pdf', pdfKey, created: Date.now(), updated: Date.now(), paper: 'white', bg: 'plain', count: pages.length, thumb: null };
  meta.thumb = await makeThumb(meta, pages, pdf).catch(() => null);
  await DB.putFile(pdfKey, buf);
  await DB.putPages(id, pages); await DB.putDoc(meta);
  pdf.destroy();
  return id;
}
async function readImage(file) {
  const bm = await createImageBitmap(file);
  const r = { w: bm.width, h: bm.height }; bm.close && bm.close();
  return r;
}
async function importImages(files) {
  loading('جارِ فتح الصور...');
  const id = uid(), pages = [];
  for (const f of files) {
    const { w, h } = await readImage(f);
    const fileKey = id + ':img:' + uid();
    await DB.putFile(fileKey, f);
    pages.push({ id: uid(), kind: 'image', fileKey, h: Math.round(1000 * h / w * 10) / 10, strokes: [] });
  }
  const title = files.length === 1 ? files[0].name.replace(/\.[^.]+$/, '') : `صور (${files.length})`;
  const meta = { id, title, kind: 'image', created: Date.now(), updated: Date.now(), paper: 'white', bg: 'plain', count: pages.length, thumb: null };
  meta.thumb = await makeThumb(meta, pages, null).catch(() => null);
  await DB.putPages(id, pages); await DB.putDoc(meta);
  return id;
}

/* ==========================================================
   الرسم
   ========================================================== */
function drawPaper(ctx, page, W, H, paperName) {
  const P = PAPER[paperName] || PAPER.white, sc = W / 1000;
  ctx.fillStyle = P.bg; ctx.fillRect(0, 0, W, H);
  const bg = page.bg || 'plain';
  if (bg === 'plain') return;
  ctx.save();
  if (bg === 'lined' || bg === 'grid') {
    ctx.strokeStyle = P.line; ctx.lineWidth = Math.max(1, 1.3 * sc);
    ctx.beginPath();
    if (bg === 'lined') {
      for (let y = 110; y < page.h - 30; y += 34) { ctx.moveTo(0, y * sc); ctx.lineTo(W, y * sc); }
    } else {
      const st = 26;
      for (let y = st; y < page.h; y += st) { ctx.moveTo(0, y * sc); ctx.lineTo(W, y * sc); }
      for (let x = st; x < 1000; x += st) { ctx.moveTo(x * sc, 0); ctx.lineTo(x * sc, H); }
    }
    ctx.stroke();
  } else if (bg === 'dots') {
    ctx.fillStyle = P.dot; const r = Math.max(0.8, 1.6 * sc), st = 26;
    ctx.beginPath();
    for (let y = st; y < page.h; y += st) for (let x = st; x < 1000; x += st) { ctx.moveTo(x * sc + r, y * sc); ctx.arc(x * sc, y * sc, r, 0, 6.2832); }
    ctx.fill();
  }
  ctx.restore();
}
const wf = (st, pr) => st.v ? (0.3 + 1.25 * pr) : 1;
function tracePath(ctx, p, n, X, Y) {
  ctx.moveTo(X(0), Y(0));
  if (n === 2) { ctx.lineTo(X(1), Y(1)); return; }
  for (let i = 1; i < n - 1; i++) ctx.quadraticCurveTo(X(i), Y(i), (X(i) + X(i + 1)) / 2, (Y(i) + Y(i + 1)) / 2);
  ctx.lineTo(X(n - 1), Y(n - 1));
}
function drawStroke(ctx, st, sc, ox = 0, oy = 0) {
  const p = st.p, n = p.length / 3; if (!n) return;
  const X = i => ox + p[i * 3] * sc, Y = i => oy + p[i * 3 + 1] * sc;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = st.c; ctx.fillStyle = st.c;
  if (st.t === 'hl') {
    ctx.globalAlpha = 0.35; ctx.lineWidth = st.s * sc;
    ctx.beginPath();
    if (n === 1) { ctx.moveTo(X(0), Y(0)); ctx.lineTo(X(0) + 0.01, Y(0)); } else tracePath(ctx, p, n, X, Y);
    ctx.stroke(); ctx.globalAlpha = 1; return;
  }
  if (n === 1) { ctx.beginPath(); ctx.arc(X(0), Y(0), Math.max(0.5, st.s * sc * wf(st, p[2]) / 2), 0, 6.2832); ctx.fill(); return; }
  if (!st.v) { ctx.lineWidth = st.s * sc; ctx.beginPath(); tracePath(ctx, p, n, X, Y); ctx.stroke(); return; }
  let px = X(0), py = Y(0);
  for (let i = 1; i < n; i++) {
    ctx.lineWidth = Math.max(0.6, st.s * sc * wf(st, (p[i * 3 - 1] + p[i * 3 + 2]) / 2));
    ctx.beginPath(); ctx.moveTo(px, py);
    if (i < n - 1) {
      const mx = (X(i) + X(i + 1)) / 2, my = (Y(i) + Y(i + 1)) / 2;
      ctx.quadraticCurveTo(X(i), Y(i), mx, my); px = mx; py = my;
    } else ctx.lineTo(X(i), Y(i));
    ctx.stroke();
  }
}
function drawStrokes(ctx, strokes, sc) {
  for (const s of strokes) if (s.t === 'hl') drawStroke(ctx, s, sc);
  for (const s of strokes) if (s.t !== 'hl') drawStroke(ctx, s, sc);
}
const bitmapCache = new Map();
async function getBitmap(key) {
  if (bitmapCache.has(key)) return bitmapCache.get(key);
  const blob = await DB.getFile(key);
  const bm = await createImageBitmap(blob);
  bitmapCache.set(key, bm);
  if (bitmapCache.size > 8) { const k = bitmapCache.keys().next().value; const b = bitmapCache.get(k); bitmapCache.delete(k); b.close && b.close(); }
  return bm;
}
async function renderBackground(canvas, page, meta, pdf, onTask) {
  const W = canvas.width, H = canvas.height, ctx = canvas.getContext('2d');
  if (page.kind === 'pdf' && pdf) {
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
    const pg = await pdf.getPage(page.pi);
    const v1 = pg.getViewport({ scale: 1 });
    const vpt = pg.getViewport({ scale: W / v1.width });
    const task = pg.render({ canvasContext: ctx, viewport: vpt });
    onTask && onTask(task);
    await task.promise;
  } else if (page.kind === 'image') {
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
    ctx.drawImage(await getBitmap(page.fileKey), 0, 0, W, H);
  } else drawPaper(ctx, page, W, H, meta.paper);
}
async function makeThumb(meta, pages, pdf) {
  const p = pages[0]; if (!p) return null;
  const c = document.createElement('canvas');
  c.width = 300; c.height = Math.round(300 * p.h / 1000);
  try { await renderBackground(c, p, meta, pdf); } catch (e) { }
  drawStrokes(c.getContext('2d'), p.strokes, c.width / 1000);
  return c.toDataURL('image/jpeg', 0.72);
}

/* ==========================================================
   المحرر
   ========================================================== */
const PADU = 20, GAPU = 24, ZMIN = 0.5, ZMAX = 4;
const edEl = $('#ed'), vp = $('#viewport'), world = $('#world'), overlay = $('#overlay');
const octx = overlay.getContext('2d', { desynchronized: true }) || overlay.getContext('2d');

const ED = {
  open: false, doc: null, pages: [], pdf: null, els: [], yU: [], totalU: 0,
  z: 1, k1: 1, k: 1, tx: 0, ty: 0, vw: 0, vh: 0, vx: 0, vy: 0, dpr: 1,
  undo: [], redo: [], cur: 0, dirty: false, changed: false,
  queue: new Set(), pumping: false, live: null, eraser: null, draw: null,
};

async function openEditor(id) {
  loading('جارِ الفتح...');
  try {
    const meta = await DB.getDoc(id);
    const pages = await DB.getPages(id) || [];
    if (!meta) throw new Error('missing');
    pages.forEach(p => { p.strokes = p.strokes || []; });
    Object.assign(ED, { doc: meta, pages, pdf: null, undo: [], redo: [], z: 1, tx: 0, ty: 0, cur: 0, dirty: false, changed: false, live: null, eraser: null, draw: null });
    if (meta.pdfKey) {
      const buf = await DB.getFile(meta.pdfKey);
      ED.pdf = await pdfjsLib.getDocument({ data: new Uint8Array(buf) }).promise;
    }
    $('#lib').classList.remove('active'); edEl.classList.add('active');
    ED.open = true;
    $('#edTitle').textContent = meta.title;
    applyEditorUi();
    measure(); buildPages(); layout();
    const last = meta.lastPage || 0;
    ED.ty = -ED.k * (ED.yU[clamp(last, 0, pages.length - 1)] - PADU);
    clampView(); applyTransform(); updateVisible();
    setTool(ST.tool); updateUndoBtns();
    placeFab(); layoutFocusRect();
  } catch (e) {
    console.error(e);
    modal({ title: 'حصلت مشكلة', text: 'مقدرتش أفتح الملف ده.' });
    closeEditor(true);
  } finally { loading(false); }
}
async function closeEditor(silent) {
  if (!ED.open && !silent) return;
  closePopovers();
  if (ED.doc) {
    ED.doc.lastPage = ED.cur;
    if (ED.changed) { try { ED.doc.thumb = await makeThumb(ED.doc, ED.pages, ED.pdf); } catch (e) {} }
    await saveNow(true);
  }
  ED.open = false;
  ED.els.forEach((e, i) => release(i));
  world.innerHTML = ''; ED.els = [];
  if (ED.pdf) { ED.pdf.destroy(); ED.pdf = null; }
  bitmapCache.forEach(b => b.close && b.close()); bitmapCache.clear();
  edEl.classList.remove('active'); $('#lib').classList.add('active');
  scheduleZones();
  loadLibrary();
}

let saveT;
function markDirty() { ED.dirty = true; ED.changed = true; clearTimeout(saveT); saveT = setTimeout(saveNow, 700); }
async function saveNow(force) {
  clearTimeout(saveT);
  if (!ED.doc || (!ED.dirty && !force)) return;
  ED.dirty = false;
  ED.doc.updated = Date.now(); ED.doc.count = ED.pages.length;
  try { await DB.putPages(ED.doc.id, ED.pages); await DB.putDoc(ED.doc); }
  catch (e) { console.error(e); toast('⚠️ مشكلة في الحفظ'); }
}

function measure() {
  const r = vp.getBoundingClientRect();
  ED.vw = r.width; ED.vh = r.height; ED.vx = r.left; ED.vy = r.top;
  ED.dpr = Math.min(window.devicePixelRatio || 1, 3);
  ED.k1 = Math.min(ED.vw, 1040) / (1000 + 2 * PADU);
  ED.k = ED.k1 * ED.z;
  overlay.width = Math.round(ED.vw * ED.dpr); overlay.height = Math.round(ED.vh * ED.dpr);
  octx.setTransform(ED.dpr, 0, 0, ED.dpr, 0, 0);
}
function computeY() {
  let y = PADU; ED.yU = [];
  for (const p of ED.pages) { ED.yU.push(y); y += p.h + GAPU; }
  ED.totalU = y - GAPU + PADU;
}
function buildPages() {
  ED.els.forEach((e, i) => release(i));
  world.innerHTML = '';
  ED.els = ED.pages.map(() => {
    const el = document.createElement('div'); el.className = 'page';
    world.appendChild(el);
    return { el, bg: null, ink: null, pw: 0, ph: 0, gen: 0, task: null };
  });
  computeY();
}
function layout() {
  const k = ED.k = ED.k1 * ED.z;
  ED.pages.forEach((p, i) => {
    const s = ED.els[i].el.style;
    s.left = (k * PADU) + 'px'; s.top = (k * ED.yU[i]) + 'px';
    s.width = (k * 1000) + 'px'; s.height = (k * p.h) + 'px';
    if (p.kind === 'blank') s.background = (PAPER[ED.doc.paper] || PAPER.white).bg;
  });
  world.style.width = (k * (1000 + 2 * PADU)) + 'px';
  world.style.height = (k * ED.totalU) + 'px';
  updateZoomInd();
}
function updateZoomInd() { $('#zoomInd').innerHTML = (ST.zoomLock ? IC.lock : '') + Math.round(ED.z * 100) + '%'; }
function clampView() {
  const k = ED.k, CW = k * (1000 + 2 * PADU), CH = k * ED.totalU;
  ED.tx = CW <= ED.vw ? (ED.vw - CW) / 2 : clamp(ED.tx, ED.vw - CW, 0);
  ED.ty = CH <= ED.vh ? 0 : clamp(ED.ty, ED.vh - CH, 0);
}
function applyTransform() { world.style.transform = `translate3d(${ED.tx}px,${ED.ty}px,0)`; scheduleVisible(); }
let visRAF = 0;
function scheduleVisible() { if (!visRAF) visRAF = raf(() => { visRAF = 0; updateVisible(); }); }

function targetSize(i) {
  const cssW = ED.k * 1000, cssH = ED.k * ED.pages[i].h;
  const r = Math.min(ED.dpr, 4096 / cssW, 4096 / cssH, Math.sqrt(5e6 / (cssW * cssH)));
  return [Math.max(1, Math.round(cssW * r)), Math.max(1, Math.round(cssH * r))];
}
function visRange() {
  const top = -ED.ty / ED.k, bot = (ED.vh - ED.ty) / ED.k;
  const buf = (bot - top) * 0.6;
  return [top - buf, bot + buf, (top + bot) / 2];
}
function isVisible(i) { const [a, b] = visRange(); const y = ED.yU[i]; return y + ED.pages[i].h > a && y < b; }
function updateVisible() {
  if (!ED.open) return;
  const [a, b, mid] = visRange();
  let cur = 0;
  for (let i = 0; i < ED.pages.length; i++) {
    const y = ED.yU[i], h = ED.pages[i].h;
    if (y <= mid) cur = i;
    if (y + h > a && y < b) {
      const e = ED.els[i]; const [w] = targetSize(i);
      if (!e.bg || Math.abs(e.pw - w) / w > 0.18) requestRender(i);
    } else if (ED.els[i].bg || ED.els[i].task) release(i);
  }
  ED.cur = cur;
  $('#pageInd').textContent = `${ED.cur + 1} / ${ED.pages.length}`;
}
function release(i) {
  const e = ED.els[i]; if (!e) return;
  e.gen++;
  if (e.task) { try { e.task.cancel(); } catch (x) {} e.task = null; }
  if (e.bg) { e.bg.width = e.bg.height = 0; e.bg.remove(); e.bg = null; }
  if (e.ink) { e.ink.width = e.ink.height = 0; e.ink.remove(); e.ink = null; }
  e.pw = e.ph = 0;
  ED.queue.delete(i);
}
function requestRender(i) { ED.queue.add(i); pump(); }
async function pump() {
  if (ED.pumping) return; ED.pumping = true;
  try {
    while (ED.queue.size && ED.open) {
      let best = -1, bd = 1e9;
      for (const i of ED.queue) { const d = Math.abs(i - ED.cur); if (d < bd) { bd = d; best = i; } }
      ED.queue.delete(best);
      if (best < 0 || best >= ED.pages.length || !isVisible(best)) continue;
      await renderPage(best).catch(err => { if (err && err.name !== 'RenderingCancelledException') console.warn(err); });
    }
  } finally { ED.pumping = false; }
}
async function renderPage(i) {
  const e = ED.els[i], p = ED.pages[i];
  const [W, H] = targetSize(i);
  if (e.bg && e.pw === W) return;
  const gen = ++e.gen;
  const bg = document.createElement('canvas'); bg.width = W; bg.height = H;
  await renderBackground(bg, p, ED.doc, ED.pdf, t => { e.task = t; });
  e.task = null;
  if (gen !== e.gen || !ED.open) { bg.width = bg.height = 0; return; }
  const ink = document.createElement('canvas'); ink.width = W; ink.height = H;
  drawStrokes(ink.getContext('2d'), p.strokes, W / 1000);
  if (e.bg) { e.bg.width = e.bg.height = 0; e.bg.remove(); }
  if (e.ink) { e.ink.width = e.ink.height = 0; e.ink.remove(); }
  e.el.append(bg, ink); e.bg = bg; e.ink = ink; e.pw = W; e.ph = H;
}
function redrawInk(i) {
  const e = ED.els[i]; if (!e || !e.ink) return;
  const c = e.ink.getContext('2d');
  c.clearRect(0, 0, e.ink.width, e.ink.height);
  drawStrokes(c, ED.pages[i].strokes, e.ink.width / 1000);
}
function rerenderAll() { ED.els.forEach((e, i) => { if (e.bg) { e.pw = -1; requestRender(i); } }); }

function pageAt(cx, cy) {
  const uy = (cy - ED.vy - ED.ty) / ED.k, ux = (cx - ED.vx - ED.tx) / ED.k - PADU;
  let lo = 0, hi = ED.pages.length - 1, f = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (ED.yU[m] <= uy) { f = m; lo = m + 1; } else hi = m - 1; }
  if (f < 0) return null;
  const y = uy - ED.yU[f];
  if (y > ED.pages[f].h || ux < 0 || ux > 1000) return null;
  return { i: f, x: ux, y };
}
function toPage(cx, cy, i) { return { x: (cx - ED.vx - ED.tx) / ED.k - PADU, y: (cy - ED.vy - ED.ty) / ED.k - ED.yU[i] }; }

/* ==========================================================
   منطقة الكتابة
   ========================================================== */
const frEl = $('#focusRect');
const FR_MIN_W = 120, FR_MIN_H = 60;
function frPx() { const f = ST.fr; return { x: f.x * ED.vw, y: f.y * ED.vh, w: f.w * ED.vw, h: f.h * ED.vh }; }
function setFrEdges(L, T, R, B) {
  L = clamp(L, 0, ED.vw); R = clamp(R, 0, ED.vw); T = clamp(T, 0, ED.vh); B = clamp(B, 0, ED.vh);
  ST.fr = { x: L / ED.vw, y: T / ED.vh, w: (R - L) / ED.vw, h: (B - T) / ED.vh };
  layoutFocusRect();
}
function layoutFocusRect() {
  scheduleZones();
  frEl.classList.toggle('hidden', !ST.focus);
  edEl.classList.toggle('focus-on', ST.focus);
  $('#focusBtn').classList.toggle('on', ST.focus);
  if (!ST.focus || !ED.vw) return;
  const r = frPx();
  Object.assign(frEl.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' });
  scheduleZones();
}
/* ---- إرسال المناطق لفلتر راحة الإيد في أندرويد ---- */
let zonesRAF = 0, nativeFilter = false;
function scheduleZones() { if (!zonesRAF) zonesRAF = raf(sendZones); }
function sendZones() {
  zonesRAF = 0;
  const IM = plugin('Immersive'); if (!IM || !IM.setZones) return;
  const dpr = window.devicePixelRatio || 1;
  const R = (r, pad = 0) => [(r.left - pad) * dpr, (r.top - pad) * dpr, (r.right + pad) * dpr, (r.bottom + pad) * dpr];
  const vis = el => el && !el.classList.contains('hidden') && getComputedStyle(el).display !== 'none' && el.getClientRects().length > 0;
  const active = !!(ED.open && ST.focus && !modalStack.length);
  const allow = [];
  if (active) {
    [fab, panel, $('#moreMenu'), $('#showUiBtn'), $('.ed-status')].forEach(el => { if (vis(el)) allow.push(R(el.getBoundingClientRect(), 6)); });
  }
  const args = active
    ? { active, vp: R(vp.getBoundingClientRect()), focus: R(frEl.getBoundingClientRect(), 46), allow }
    : { active: false, vp: [0, 0, 0, 0], focus: [0, 0, 0, 0], allow: [] };
  IM.setZones(args).then(r => { nativeFilter = !!(r && r.active); diagUpdate(); }).catch(e => { nativeFilter = false; console.warn('zones', e); });
}
function inFocus(cx, cy) {
  if (!ST.focus) return true;
  const r = frPx(), x = cx - ED.vx, y = cy - ED.vy;
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}
function toggleFocus() {
  ST.focus = !ST.focus; saveSettings();
  if (ST.focus) {
    if (ST.tool === 'hand') setTool('pen');
    toast('✍️ اكتب جوه المستطيل وحط إيدك بره براحتك — صباعين جوه = تحريك', 3500);
  } else toast('اتقفل وضع منطقة الكتابة');
  layoutFocusRect(); syncPanel();
}
$('#focusBtn').onclick = toggleFocus;

(() => {
  let d = null;
  frEl.addEventListener('pointerdown', e => {
    const h = e.target.closest('.fh'); if (!h) return;
    e.stopPropagation(); e.preventDefault();
    if (d) return;
    try { h.setPointerCapture(e.pointerId); } catch (x) {}
    const r = frPx();
    d = { id: e.pointerId, h: h.dataset.h, sx: e.clientX, sy: e.clientY, L: r.x, T: r.y, R: r.x + r.w, B: r.y + r.h };
  });
  frEl.addEventListener('pointermove', e => {
    if (!d || d.id !== e.pointerId) return;
    e.stopPropagation();
    const dx = e.clientX - d.sx, dy = e.clientY - d.sy;
    let { L, T, R, B } = d;
    if (d.h === 'move') {
      const w = R - L, h = B - T;
      L = clamp(L + dx, 0, ED.vw - w); T = clamp(T + dy, 0, ED.vh - h);
      return setFrEdges(L, T, L + w, T + h);
    }
    if (d.h.includes('w')) L = Math.min(L + dx, R - FR_MIN_W);
    if (d.h.includes('e')) R = Math.max(R + dx, L + FR_MIN_W);
    if (d.h.includes('n')) T = Math.min(T + dy, B - FR_MIN_H);
    if (d.h.includes('s')) B = Math.max(B + dy, T + FR_MIN_H);
    setFrEdges(L, T, R, B);
  });
  const up = e => { if (d && d.id === e.pointerId) { e.stopPropagation(); d = null; saveSettings(); } };
  frEl.addEventListener('pointerup', up);
  frEl.addEventListener('pointercancel', up);
})();

/* ==========================================================
   تشخيص اللمس — بيعرض كل لمسة بيشوفها التطبيق
   ========================================================== */
let diagOn = false, diagEl = null;
const diagPts = new Map();
const diagLog = [];
function diagUpdate() {
  if (!diagOn || !diagEl) return;
  const rows = [...diagPts.values()].map(p => `#${p.id} ${p.type} ${p.inside ? 'جوه' : 'بره'} عرض=${p.w} ${p.state}`);
  diagEl.innerHTML = `<b>تشخيص اللمس</b> — فلتر أندرويد: ${isNative ? (nativeFilter ? '✅ شغال' : (ST.focus ? '⚠️ مش شغال' : 'مقفول')) : 'مش تطبيق'}<br>`
    + `لمسات شغالة: ${diagPts.size}<br>${rows.join('<br>')}<hr>${diagLog.slice(-6).join('<br>')}`;
}
function diagEvt(e, state) {
  if (!diagOn) return;
  if (state === 'up' || state === 'cancel') {
    diagPts.delete(e.pointerId);
    diagLog.push(`${state === 'cancel' ? '❌ اتلغت' : 'اترفعت'} #${e.pointerId}`);
  } else {
    const old = diagPts.get(e.pointerId);
    diagPts.set(e.pointerId, { id: e.pointerId, type: e.pointerType, inside: inFocus(e.clientX, e.clientY), w: Math.round(e.width || 0), state: state === 'down' ? 'نزلت' : (old ? old.state : 'بتتحرك') });
    if (state === 'down') diagLog.push(`نزلت #${e.pointerId} ${inFocus(e.clientX, e.clientY) ? 'جوه' : 'بره'} (mode=${mode})`);
  }
  if (diagLog.length > 30) diagLog.splice(0, diagLog.length - 30);
  diagUpdate();
}
document.addEventListener('pointerdown', e => diagEvt(e, 'down'), true);
document.addEventListener('pointerup', e => diagEvt(e, 'up'), true);
document.addEventListener('pointercancel', e => diagEvt(e, 'cancel'), true);
function toggleDiag() {
  diagOn = !diagOn;
  if (diagOn && !diagEl) {
    diagEl = document.createElement('div');
    diagEl.style.cssText = 'position:fixed;top:70px;left:8px;z-index:40;max-width:300px;background:rgba(0,0,0,.8);color:#0f0;font:12px/1.5 monospace;padding:8px 10px;border-radius:10px;pointer-events:none;direction:rtl';
    document.body.appendChild(diagEl);
  }
  if (diagEl) diagEl.style.display = diagOn ? '' : 'none';
  diagPts.clear(); diagLog.length = 0; diagUpdate();
  toast(diagOn ? '🔍 تشخيص اللمس شغال' : 'تشخيص اللمس اتقفل');
}

/* ==========================================================
   الإدخال
   ========================================================== */
const ptrs = new Map();          // اللمسات اللي على مساحة الصفحة
let mode = null;                 // draw | erase | pan | pinch | none | null
let lastPenT = -1e9;
let pan = null, pinch = null, momentum = 0;
function stopMomentum() { if (momentum) { cancelAnimationFrame(momentum); momentum = 0; } }
const touchList = () => [...ptrs.values()].filter(p => p.type === 'touch' && !p.ignored);
const insideList = () => [...ptrs.values()].filter(p => p.inside && !p.ignored);
const isPalm = e => (e.width || 0) > PALM || (e.height || 0) > PALM;

/* ---- حارس راحة الإيد على مستوى الشاشة كلها ----
   في وضع منطقة الكتابة: لو راحة الإيد نزلت على أي زرار أو حتة بره المستطيل
   (الشريط اللي فوق، الأزرار، المقابض...) بتتمنع بالكامل ومبتدوسش على أي حاجة. */
const downAll = new Set(), blocked = new Set();
let blockClickUntil = 0;
const ALLOW_WHILE_BUSY = '#fab, #toolPanel, #showUiBtn, .fh';
document.addEventListener('pointerdown', e => {
  const busy = [...downAll].some(id => !blocked.has(id));
  downAll.add(e.pointerId);
  if (!ED.open || !ST.focus || e.pointerType === 'mouse') return;
  const t = e.target;
  if (t.closest('.modal-back')) return;
  if (vp.contains(t) && !t.closest('.fh')) return;            // مساحة الصفحة ليها منطقها الخاص
  const writing = mode === 'draw' || mode === 'erase' || mode === 'pinch' || mode === 'pan';
  const allowed = t.closest(ALLOW_WHILE_BUSY);
  if (isPalm(e) || writing || (busy && !allowed)) {
    blocked.add(e.pointerId);
    e.preventDefault(); e.stopImmediatePropagation();
  }
}, true);
const releaseGuard = e => {
  downAll.delete(e.pointerId);
  if (blocked.delete(e.pointerId)) { blockClickUntil = now() + 450; e.stopImmediatePropagation(); }
};
document.addEventListener('pointerup', releaseGuard, true);
document.addEventListener('pointercancel', releaseGuard, true);
document.addEventListener('pointermove', e => { if (blocked.has(e.pointerId)) e.stopImmediatePropagation(); }, true);
document.addEventListener('click', e => {
  if (now() < blockClickUntil && !e.target.closest('.modal-back')) { e.preventDefault(); e.stopImmediatePropagation(); blockClickUntil = 0; }
}, true);
// منع أي تمرير/تكبير من المتصفح نفسه وإحنا جوه المحرر
document.addEventListener('touchmove', e => {
  if (ED.open && !e.target.closest('#moreMenu, .modal-back')) e.preventDefault();
}, { passive: false });

vp.addEventListener('pointerdown', e => {
  if (!ED.open) return;
  const type = e.pointerType || 'mouse';
  const rec = { id: e.pointerId, type, x: e.clientX, y: e.clientY };
  ptrs.set(e.pointerId, rec);

  /* ===== وضع منطقة الكتابة ===== */
  if (ST.focus) {
    if (!inFocus(e.clientX, e.clientY) || isPalm(e) || (type === 'mouse' && e.button !== 0)) {
      rec.ignored = true; return;                                  // بره المستطيل = راحة إيد → تجاهل
    }
    closePopovers();
    rec.inside = true;
    stopMomentum();
    try { vp.setPointerCapture(e.pointerId); } catch (x) {}
    const ins = insideList();
    if (ins.length === 2 && mode !== 'pinch') {
      // صباع تاني جوه المستطيل → تحريك بصباعين
      if (mode === 'draw' && ED.draw) { if (now() - ED.draw.t0 < 350) cancelDraw(); else endDraw(); }
      else if (mode === 'erase') endErase();
      else if (mode === 'pan') { pan = null; mode = null; }
      return startPinch(ins[0], ins[1]);
    }
    if (mode) { rec.ignored = true; return; }
    if (ST.tool === 'hand') return startPan(e);
    return startDrawOrErase(e, ST.tool, type === 'touch');
  }

  closePopovers();
  stopMomentum();
  try { vp.setPointerCapture(e.pointerId); } catch (x) {}

  if (type === 'pen') {
    lastPenT = now();
    if (!ST.penOnly && !ST.penAutoDone) {
      ST.penOnly = true; ST.penAutoDone = true; saveSettings(); syncPanel();
      toast('✍️ اكتشفت القلم: الإصبع بقى للتحريك والتكبير بس');
    }
    if (mode === 'pan' || mode === 'pinch') endGesture();
    if (mode === 'draw' || mode === 'erase') return;
    const eraserBtn = e.button === 5 || (e.buttons & 32) || (e.buttons & 2);
    if (ST.tool === 'hand' && !eraserBtn) return startPan(e);
    return startDrawOrErase(e, eraserBtn ? 'er' : ST.tool);
  }

  if (type === 'touch') {
    if (now() - lastPenT < 450 || mode === 'draw' && ED.draw && !ED.draw.touch || mode === 'erase' && ED.eraser && !ED.eraser.touch) {
      rec.ignored = true; return;
    }
    const t = touchList();
    if (t.length >= 2) {
      if (mode === 'draw' && ED.draw && ED.draw.touch) cancelDraw();
      if (mode === 'erase' && ED.eraser && ED.eraser.touch) endErase();
      return startPinch(t[0], t[1]);
    }
    if (mode) return;
    if (ST.tool !== 'hand' && !ST.penOnly) return startDrawOrErase(e, ST.tool, true);
    return startPan(e);
  }

  if (mode) return;
  if (e.button === 1 || e.button === 2 || ST.tool === 'hand') return startPan(e);
  if (e.button === 0) startDrawOrErase(e, ST.tool);
});

vp.addEventListener('pointermove', e => {
  const p = ptrs.get(e.pointerId);
  if (e.pointerType === 'pen') lastPenT = now();
  if (!p) return;
  p.x = e.clientX; p.y = e.clientY;
  if (p.ignored) return;
  if (mode === 'draw' && ED.draw && ED.draw.pid === e.pointerId) addDrawPoints(e);
  else if (mode === 'erase' && ED.eraser && ED.eraser.pid === e.pointerId) moveErase(e);
  else if (mode === 'pan' && pan && pan.id === e.pointerId) movePan(e);
  else if (mode === 'pinch') movePinch();
});

function onUp(e) {
  const p = ptrs.get(e.pointerId);
  ptrs.delete(e.pointerId);
  if (e.pointerType === 'pen') lastPenT = now();
  if (!p || p.ignored) { if (mode === 'none' && ![...ptrs.values()].some(q => !q.ignored)) mode = null; return; }
  if (mode === 'draw' && ED.draw && ED.draw.pid === e.pointerId) {
    if (e.type === 'pointercancel' && ED.draw.touch && !ST.focus) cancelDraw(); else endDraw();
  } else if (mode === 'erase' && ED.eraser && ED.eraser.pid === e.pointerId) endErase();
  else if (mode === 'pan' && pan && pan.id === e.pointerId) endPan();
  else if (mode === 'pinch' && pinch && (pinch.a === e.pointerId || pinch.b === e.pointerId)) endPinch();
  if (mode === 'none' && ![...ptrs.values()].some(q => !q.ignored)) mode = null;
}
vp.addEventListener('pointerup', onUp);
vp.addEventListener('pointercancel', onUp);
vp.addEventListener('contextmenu', e => e.preventDefault());

/* ---------- الكتابة ---------- */
function startDrawOrErase(e, tool, touch = false) {
  if (tool === 'er') {
    mode = 'erase';
    ED.eraser = { pid: e.pointerId, items: [], last: null, x: e.clientX, y: e.clientY, touch };
    moveErase(e); return;
  }
  const t = tool === 'hl' ? 'hl' : 'pen';
  ED.draw = { pid: e.pointerId, touch, t, t0: now(), v: (e.pointerType === 'pen' && ST.pressure && t === 'pen') ? 1 : 0 };
  ED.live = null;
  mode = 'draw';
  feedPoint(e.clientX, e.clientY, e.pressure);
  scheduleLive();
}
function beginLive(cx, cy) {
  const hit = pageAt(cx, cy); if (!hit) return false;
  const cfg = ST[ED.draw.t];
  ED.live = { i: hit.i, st: { t: ED.draw.t, c: cfg.c, s: cfg.s, v: ED.draw.v, p: [] } };
  return true;
}
function feedPoint(cx, cy, pr) {
  if (!inFocus(cx, cy)) { if (ED.live) commitLive(); return; }
  if (!ED.live && !beginLive(cx, cy)) return;
  const L = ED.live, u = toPage(cx, cy, L.i), p = L.st.p, n = p.length;
  if (u.y < -2 || u.y > ED.pages[L.i].h + 2) { commitLive(); return feedPoint(cx, cy, pr); }
  if (n) { const dx = u.x - p[n - 3], dy = u.y - p[n - 2]; if (dx * dx + dy * dy < Math.pow(0.35 / ED.z, 2)) return; }
  p.push(u.x, u.y, pr > 0 && ED.draw.v ? pr : 0.5);
}
function addDrawPoints(e) {
  const list = (e.getCoalescedEvents && e.getCoalescedEvents()) || [];
  if (list.length) for (const c of list) feedPoint(c.clientX, c.clientY, c.pressure);
  else feedPoint(e.clientX, e.clientY, e.pressure);
  scheduleLive();
}
let liveRAF = 0;
function scheduleLive() { if (!liveRAF) liveRAF = raf(drawLive); }
function drawLive() {
  liveRAF = 0;
  octx.clearRect(0, 0, ED.vw, ED.vh);
  if (ED.live) drawStroke(octx, ED.live.st, ED.k, ED.tx + ED.k * PADU, ED.ty + ED.k * ED.yU[ED.live.i]);
  if (ED.eraser && mode === 'erase') {
    octx.beginPath(); octx.arc(ED.eraser.x - ED.vx, ED.eraser.y - ED.vy, ST.er.s / 2, 0, 6.2832);
    octx.lineWidth = 1.5; octx.strokeStyle = 'rgba(128,128,128,.9)'; octx.stroke();
    octx.fillStyle = 'rgba(128,128,128,.15)'; octx.fill();
  }
}
function cancelDraw() { ED.live = null; ED.draw = null; mode = null; scheduleLive(); }
function endDraw() { commitLive(); ED.draw = null; mode = null; scheduleLive(); }
function commitLive() {
  const L = ED.live; ED.live = null;
  if (!L || !L.st.p.length) return;
  const st = L.st, p = st.p;
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (let j = 0; j < p.length; j += 3) {
    p[j] = Math.round(p[j] * 10) / 10; p[j + 1] = Math.round(p[j + 1] * 10) / 10; p[j + 2] = Math.round(p[j + 2] * 100) / 100;
    x0 = Math.min(x0, p[j]); y0 = Math.min(y0, p[j + 1]); x1 = Math.max(x1, p[j]); y1 = Math.max(y1, p[j + 1]);
  }
  st.b = [x0, y0, x1, y1];
  const page = ED.pages[L.i];
  page.strokes.push(st);
  const e = ED.els[L.i];
  if (e && e.ink) { if (st.t === 'hl') redrawInk(L.i); else drawStroke(e.ink.getContext('2d'), st, e.ink.width / 1000); }
  octx.clearRect(0, 0, ED.vw, ED.vh);
  pushOp({ t: 'add', pid: page.id, st });
}

/* ---------- الأستيكة ---------- */
function segDist2(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy;
  let t = l ? ((px - ax) * dx + (py - ay) * dy) / l : 0; t = clamp(t, 0, 1);
  const x = ax + t * dx - px, y = ay + t * dy - py; return x * x + y * y;
}
function strokeHit(st, x, y, r) {
  const rr = r + st.s / 2, b = st.b;
  if (b && (x < b[0] - rr || x > b[2] + rr || y < b[1] - rr || y > b[3] + rr)) return false;
  const p = st.p, n = p.length / 3, r2 = rr * rr;
  if (n === 1) { const dx = p[0] - x, dy = p[1] - y; return dx * dx + dy * dy <= r2; }
  for (let i = 0; i < n - 1; i++) if (segDist2(x, y, p[i * 3], p[i * 3 + 1], p[i * 3 + 3], p[i * 3 + 4]) <= r2) return true;
  return false;
}
function eraseAtScreen(cx, cy) {
  if (!inFocus(cx, cy)) return false;
  const hit = pageAt(cx, cy); if (!hit) return false;
  const page = ED.pages[hit.i], r = ST.er.s / 2 / ED.k;
  let any = false;
  for (let j = page.strokes.length - 1; j >= 0; j--) {
    const st = page.strokes[j];
    if (strokeHit(st, hit.x, hit.y, r)) { page.strokes.splice(j, 1); ED.eraser.items.push({ pid: page.id, st, idx: j }); any = true; }
  }
  if (any) redrawInk(hit.i);
  return any;
}
function moveErase(e) {
  const E = ED.eraser, x = e.clientX, y = e.clientY;
  if (E.last) {
    const dx = x - E.last.x, dy = y - E.last.y, d = Math.hypot(dx, dy), step = Math.max(2, ST.er.s / 4);
    const n = Math.ceil(d / step);
    for (let s = 1; s <= n; s++) eraseAtScreen(E.last.x + dx * s / n, E.last.y + dy * s / n);
  } else eraseAtScreen(x, y);
  E.last = { x, y }; E.x = x; E.y = y;
  scheduleLive();
}
function endErase() {
  const E = ED.eraser; ED.eraser = null; mode = null;
  if (E && E.items.length) pushOp({ t: 'erase', items: E.items });
  scheduleLive();
}

/* ---------- التحريك والتكبير ---------- */
function startPan(e) { mode = 'pan'; pan = { id: e.pointerId, x: e.clientX, y: e.clientY, t: now(), vx: 0, vy: 0 }; }
function movePan(e) {
  const t = now(), dt = Math.max(1, t - pan.t);
  const dx = e.clientX - pan.x, dy = e.clientY - pan.y;
  ED.tx += dx; ED.ty += dy; clampView(); applyTransform();
  pan.vx = 0.7 * pan.vx + 0.3 * (dx / dt); pan.vy = 0.7 * pan.vy + 0.3 * (dy / dt);
  pan.x = e.clientX; pan.y = e.clientY; pan.t = t;
}
function endPan() {
  mode = null;
  if (!pan) return;
  let { vx, vy } = pan; pan = null;
  if (Math.hypot(vx, vy) < 0.25) return;
  let last = now();
  const step = () => {
    const t = now(), dt = Math.min(32, t - last); last = t;
    ED.tx += vx * dt; ED.ty += vy * dt;
    const otx = ED.tx, oty = ED.ty; clampView(); applyTransform();
    if (otx !== ED.tx) vx = 0; if (oty !== ED.ty) vy = 0;
    const f = Math.pow(0.996, dt); vx *= f; vy *= f;
    momentum = Math.hypot(vx, vy) > 0.02 ? raf(step) : 0;
  };
  momentum = raf(step);
}
function startPinch(a, b) {
  pan = null; mode = 'pinch';
  const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
  pinch = { a: a.id, b: b.id, d0: Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)), cx0: cx, cy0: cy, z0: ED.z, tx0: ED.tx, ty0: ED.ty, f: 1, ntx: ED.tx, nty: ED.ty, t: now(), moved: 0 };
}
function movePinch() {
  const a = ptrs.get(pinch.a), b = ptrs.get(pinch.b); if (!a || !b) return;
  const d = Math.hypot(a.x - b.x, a.y - b.y), cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
  const f = ST.zoomLock ? 1 : clamp(pinch.z0 * d / pinch.d0, ZMIN, ZMAX) / pinch.z0;
  const px = pinch.cx0 - ED.vx - pinch.tx0, py = pinch.cy0 - ED.vy - pinch.ty0;
  pinch.ntx = (cx - ED.vx) - f * px; pinch.nty = (cy - ED.vy) - f * py; pinch.f = f;
  pinch.moved = Math.max(pinch.moved, Math.abs(d - pinch.d0), Math.hypot(cx - pinch.cx0, cy - pinch.cy0));
  if (ST.zoomLock) {
    ED.tx = pinch.ntx; ED.ty = pinch.nty; clampView(); applyTransform();
    pinch.ntx = ED.tx; pinch.nty = ED.ty;
  } else world.style.transform = `translate3d(${pinch.ntx}px,${pinch.nty}px,0) scale(${f})`;
}
let rerenderT;
function endPinch() {
  const P = pinch; pinch = null; mode = null;
  if (!P) return;
  if (now() - P.t < 280 && P.moved < 14) { ED.tx = P.tx0; ED.ty = P.ty0; applyTransform(); doUndo(); afterPinch(); return; }
  ED.z = P.z0 * P.f; ED.tx = P.ntx; ED.ty = P.nty;
  layout(); clampView(); applyTransform();
  clearTimeout(rerenderT); rerenderT = setTimeout(updateVisible, 120);
  afterPinch();
}
function afterPinch() {
  if (ST.focus) {
    // الصباع اللي فاضل ميكتبش لوحده بعد التحريك — لازم ترفع وتلمس تاني
    if (insideList().length) mode = 'none';
    return;
  }
  const rest = touchList();
  if (rest.length === 1) { mode = 'pan'; pan = { id: rest[0].id, x: rest[0].x, y: rest[0].y, t: now(), vx: 0, vy: 0 }; }
}
function endGesture() {
  if (mode === 'pinch' && pinch) { pinch.t = 0; endPinch(); }
  pan = null; mode = null;
}
function zoomAt(nz, cx, cy) {
  if (ST.zoomLock) { toast('🔒 حجم الصفحة مقفول'); return; }
  nz = clamp(nz, ZMIN, ZMAX); const f = nz / ED.z;
  const px = cx - ED.vx - ED.tx, py = cy - ED.vy - ED.ty;
  ED.tx = (cx - ED.vx) - px * f; ED.ty = (cy - ED.vy) - py * f; ED.z = nz;
  layout(); clampView(); applyTransform();
  clearTimeout(rerenderT); rerenderT = setTimeout(updateVisible, 120);
}
vp.addEventListener('wheel', e => {
  e.preventDefault(); stopMomentum();
  if (e.ctrlKey) { if (!ST.zoomLock) zoomAt(ED.z * Math.exp(-e.deltaY * 0.01), e.clientX, e.clientY); }
  else { ED.tx -= e.shiftKey ? e.deltaY : e.deltaX; ED.ty -= e.shiftKey ? 0 : e.deltaY; clampView(); applyTransform(); }
}, { passive: false });
$('#zoomInd').onclick = () => zoomAt(1, ED.vx + ED.vw / 2, ED.vy + ED.vh / 2);

function applyLock() {
  const b = $('#lockBtn');
  b.innerHTML = ST.zoomLock ? IC.lock : IC.unlock;
  b.classList.toggle('on', ST.zoomLock);
  b.title = ST.zoomLock ? 'فك قفل حجم الصفحة' : 'قفل حجم الصفحة';
  updateZoomInd();
}
$('#lockBtn').onclick = () => {
  ST.zoomLock = !ST.zoomLock; saveSettings(); applyLock();
  toast(ST.zoomLock ? '🔒 حجم الصفحة اتقفل — الصباعين بيحركوا بس' : '🔓 حجم الصفحة اتفتح');
};

function gotoPage(i) { i = clamp(i, 0, ED.pages.length - 1); ED.ty = -ED.k * (ED.yU[i] - PADU); clampView(); applyTransform(); }
async function askGoto() {
  const r = await modal({ title: 'روح لصفحة', input: { value: String(ED.cur + 1), type: 'number' }, buttons: [{ label: 'روح', value: 'ok', primary: true }, { label: 'إلغاء', value: null }] });
  if (r.btn === 'ok' && +r.value) gotoPage(+r.value - 1);
}
$('#pageInd').onclick = askGoto;

let lastVW = 0, lastVH = 0;
function onViewportResize() {
  if (!ED.open) { placeFab(); return; }
  const r = vp.getBoundingClientRect();
  if (Math.abs(r.width - lastVW) < 1 && Math.abs(r.height - lastVH) < 1 && Math.abs(r.top - ED.vy) < 1) { placeFab(); return; }
  lastVW = r.width; lastVH = r.height;
  const mid = (ED.vh / 2 - ED.ty) / ED.k;
  measure(); layout();
  ED.ty = ED.vh / 2 - mid * ED.k; clampView(); applyTransform();
  layoutFocusRect(); placeFab(); scheduleZones();
  clearTimeout(rerenderT); rerenderT = setTimeout(updateVisible, 150);
}
if (window.ResizeObserver) new ResizeObserver(onViewportResize).observe(vp);
window.addEventListener('resize', onViewportResize);

/* ==========================================================
   التراجع والإعادة
   ========================================================== */
const pIndex = pid => ED.pages.findIndex(p => p.id === pid);
function pushOp(op) { ED.undo.push(op); if (ED.undo.length > 300) ED.undo.shift(); ED.redo = []; updateUndoBtns(); markDirty(); }
function updateUndoBtns() { $('#undoBtn').disabled = !ED.undo.length; $('#redoBtn').disabled = !ED.redo.length; }
function applyOp(op, inverse) {
  if (op.t === 'add') {
    const i = pIndex(op.pid); if (i < 0) return;
    const s = ED.pages[i].strokes;
    if (inverse) { const j = s.lastIndexOf(op.st); if (j >= 0) s.splice(j, 1); } else s.push(op.st);
    redrawInk(i);
  } else if (op.t === 'erase') {
    const touched = new Set();
    if (inverse) {
      for (let k = op.items.length - 1; k >= 0; k--) {
        const it = op.items[k], i = pIndex(it.pid); if (i < 0) continue;
        ED.pages[i].strokes.splice(Math.min(it.idx, ED.pages[i].strokes.length), 0, it.st); touched.add(i);
      }
    } else {
      for (const it of op.items) {
        const i = pIndex(it.pid); if (i < 0) continue;
        const s = ED.pages[i].strokes, j = s.indexOf(it.st); if (j >= 0) s.splice(j, 1); touched.add(i);
      }
    }
    touched.forEach(redrawInk);
  } else if (op.t === 'clear') {
    const i = pIndex(op.pid); if (i < 0) return;
    ED.pages[i].strokes = inverse ? op.strokes.slice() : [];
    redrawInk(i);
  } else if (op.t === 'addPage' || op.t === 'delPage') {
    const insert = (op.t === 'addPage') !== !!inverse;
    if (insert) ED.pages.splice(op.idx, 0, op.page); else ED.pages.splice(op.idx, 1);
    buildPages(); layout(); clampView(); applyTransform(); updateVisible();
  }
}
function doUndo() { const op = ED.undo.pop(); if (!op) return; applyOp(op, true); ED.redo.push(op); updateUndoBtns(); markDirty(); }
function doRedo() { const op = ED.redo.pop(); if (!op) return; applyOp(op, false); ED.undo.push(op); updateUndoBtns(); markDirty(); }
$('#undoBtn').onclick = doUndo;
$('#redoBtn').onclick = doRedo;
window.addEventListener('keydown', e => {
  if (!ED.open || modalStack.length) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? doRedo() : doUndo(); }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); doRedo(); }
});

/* ==========================================================
   زر الأدوات العائم + اللوحة
   ========================================================== */
const fab = $('#fab'), panel = $('#toolPanel');
const FAB = 58;
function fabPos() {
  const W = innerWidth, H = innerHeight;
  let x, y;
  if (ST.fab) { x = ST.fab.fx * W; y = ST.fab.fy * H; } else { x = W - FAB - 18; y = H - FAB - 24; }
  return { x: clamp(x, 6, W - FAB - 6), y: clamp(y, 6, H - FAB - 6) };
}
function placeFab() {
  const p = fabPos();
  fab.style.left = p.x + 'px'; fab.style.top = p.y + 'px';
  if (!panel.classList.contains('hidden')) placePanel();
  scheduleZones();
}
function updateFabIcon() {
  $('#fabIcon').innerHTML = IC[ST.tool] || IC.pen;
  const dot = $('#fabDot');
  if (ST.tool === 'pen' || ST.tool === 'hl') { dot.style.display = ''; dot.style.background = ST[ST.tool].c; }
  else dot.style.display = 'none';
}
(() => {
  let d = null;
  fab.addEventListener('pointerdown', e => {
    e.stopPropagation(); e.preventDefault();
    try { fab.setPointerCapture(e.pointerId); } catch (x) {}
    const p = fabPos();
    d = { id: e.pointerId, sx: e.clientX, sy: e.clientY, x0: p.x, y0: p.y, moved: false };
  });
  fab.addEventListener('pointermove', e => {
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.sx, dy = e.clientY - d.sy;
    if (!d.moved && Math.hypot(dx, dy) < 8) return;
    if (!d.moved) { d.moved = true; fab.classList.add('dragging'); }
    fab.style.left = clamp(d.x0 + dx, 6, innerWidth - FAB - 6) + 'px';
    fab.style.top = clamp(d.y0 + dy, 6, innerHeight - FAB - 6) + 'px';
    if (!panel.classList.contains('hidden')) placePanel();
  });
  const up = e => {
    if (!d || d.id !== e.pointerId) return;
    fab.classList.remove('dragging');
    if (d.moved) { const r = fab.getBoundingClientRect(); ST.fab = { fx: r.left / innerWidth, fy: r.top / innerHeight }; saveSettings(); scheduleZones(); }
    else if (e.type === 'pointerup') togglePanel();
    d = null;
  };
  fab.addEventListener('pointerup', up); fab.addEventListener('pointercancel', up);
})();
function togglePanel() {
  if (!panel.classList.contains('hidden')) { closePopovers(); return; }
  $('#moreMenu').classList.add('hidden');
  syncPanel();
  panel.classList.remove('hidden');
  fab.classList.add('open');
  placePanel();
}
function placePanel() {
  const f = fab.getBoundingClientRect(), pw = panel.offsetWidth, ph = panel.offsetHeight;
  const W = innerWidth, H = innerHeight, gap = 10;
  let y = f.top - ph - gap;
  if (y < 6) y = f.bottom + gap;
  if (y + ph > H - 6) y = Math.max(6, H - ph - 6);
  const x = clamp(f.left + f.width / 2 - pw / 2, 6, W - pw - 6);
  panel.style.left = x + 'px'; panel.style.top = y + 'px';
  scheduleZones();
}
function setTool(t) {
  ST.tool = t; saveSettings();
  updateFabIcon();
  if (!panel.classList.contains('hidden')) { syncPanel(); placePanel(); }
}
function syncPanel() {
  const t = ST.tool;
  $$('.tool[data-tool]', panel).forEach(b => b.classList.toggle('active', b.dataset.tool === t));
  const colors = t === 'pen' ? PEN_COLORS : t === 'hl' ? HL_COLORS : [];
  const pc = $('#popColors');
  pc.style.display = colors.length ? '' : 'none';
  const list = colors.slice(); if (colors.length && !list.includes(ST[t].c)) list.push(ST[t].c);
  pc.innerHTML = list.map(c => `<button class="sw ${c === ST[t].c ? 'sel' : ''}" data-c="${c}" style="background:${c}"></button>`).join('')
    + (colors.length ? `<button class="sw custom" data-custom="1" title="لون مخصص"></button>` : '');
  $('#sizeRow').style.display = t === 'hand' ? 'none' : '';
  if (t !== 'hand') {
    const r = $('#sizeRange');
    const ranges = { pen: [0.8, 12, 0.2], hl: [8, 44, 1], er: [10, 90, 2] };
    [r.min, r.max, r.step] = ranges[t]; r.value = ST[t].s;
    updateSizeDot();
  }
  $('#pressureRow').style.display = t === 'pen' && !ST.focus ? '' : 'none';
  $('#pressureChk').checked = ST.pressure;
  $('#fingerChk').checked = !ST.penOnly;
  $('#fingerRow').style.display = ST.focus ? 'none' : '';
  $('#focusHint').style.display = ST.focus ? '' : 'none';
}
function updateSizeDot() {
  const t = ST.tool; if (t === 'hand') return;
  const s = ST[t].s, d = $('#sizeDot');
  const px = t === 'er' ? s / 2.2 : Math.max(2, s * ED.k * (t === 'hl' ? 0.9 : 1.2));
  d.style.width = d.style.height = Math.min(40, px) + 'px';
  d.style.background = t === 'er' ? 'var(--muted)' : ST[t].c;
  d.style.opacity = t === 'hl' ? .5 : 1;
}
$$('.tool[data-tool]', panel).forEach(b => b.onclick = () => setTool(b.dataset.tool));
$('#sizeRange').oninput = e => { if (ST.tool === 'hand') return; ST[ST.tool].s = +e.target.value; saveSettings(); updateSizeDot(); };
$('#pressureChk').onchange = e => { ST.pressure = e.target.checked; saveSettings(); };
$('#fingerChk').onchange = e => {
  ST.penOnly = !e.target.checked; ST.penAutoDone = true; saveSettings();
  toast(ST.penOnly ? '✋ الإصبع للتحريك بس' : '☝️ الإصبع بيكتب — حرّك بصباعين');
};
$('#popColors').onclick = e => {
  const b = e.target.closest('.sw'); if (!b) return;
  if (b.dataset.custom) { const ci = $('#colorInput'); ci.value = ST[ST.tool].c; ci.click(); return; }
  ST[ST.tool].c = b.dataset.c; saveSettings();
  $$('#popColors .sw').forEach(x => x.classList.toggle('sel', x === b));
  updateSizeDot(); updateFabIcon();
};
$('#colorInput').addEventListener('input', e => {
  if (ST.tool !== 'pen' && ST.tool !== 'hl') return;
  ST[ST.tool].c = e.target.value; saveSettings(); syncPanel(); updateFabIcon();
});
function closePopovers() { panel.classList.add('hidden'); fab.classList.remove('open'); $('#moreMenu').classList.add('hidden'); scheduleZones(); }
document.addEventListener('pointerdown', e => {
  if (e.target.closest('.popover, #fab, #moreBtn, .modal-back')) return;
  if (ST.focus && ED.open && vp.contains(e.target) && !inFocus(e.clientX, e.clientY)) return;   // راحة الإيد متقفلش اللوحة
  closePopovers();
}, true);

/* ---------- إخفاء الواجهة ---------- */
function applyEditorUi() { edEl.classList.toggle('ui-hidden', ST.uiHidden); applyLock(); layoutFocusRect(); updateFabIcon(); setTimeout(scheduleZones, 50); }
$('#hideUiBtn').onclick = () => { ST.uiHidden = true; saveSettings(); closePopovers(); applyEditorUi(); toast('الواجهة اتخفت — دوس على زر العين اللي فوق عشان ترجعها'); };
$('#showUiBtn').onclick = () => { ST.uiHidden = false; saveSettings(); applyEditorUi(); };

/* ---------- قائمة المزيد ---------- */
$('#moreBtn').onclick = e => {
  e.stopPropagation();
  const m = $('#moreMenu');
  if (!m.classList.contains('hidden')) return closePopovers();
  closePopovers();
  const p = ED.pages[ED.cur];
  const isBlank = p && p.kind === 'blank';
  $('#bgChoices').style.opacity = isBlank ? 1 : .35;
  $('#bgChoices').style.pointerEvents = isBlank ? '' : 'none';
  $$('#bgChoices button').forEach(b => b.classList.toggle('sel', isBlank && b.dataset.bg === (p.bg || 'plain')));
  $$('#paperChoices button').forEach(b => b.classList.toggle('sel', b.dataset.paper === ED.doc.paper));
  m.classList.remove('hidden');
  scheduleZones();
};
$('#bgChoices').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  const i = ED.cur, p = ED.pages[i]; if (!p || p.kind !== 'blank') return;
  p.bg = b.dataset.bg; ED.doc.bg = p.bg;
  $$('#bgChoices button').forEach(x => x.classList.toggle('sel', x === b));
  ED.els[i].pw = -1; requestRender(i); markDirty();
};
$('#paperChoices').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  ED.doc.paper = b.dataset.paper;
  $$('#paperChoices button').forEach(x => x.classList.toggle('sel', x === b));
  if (ED.doc.paper === 'dark' && ST.pen.c === '#111111') { ST.pen.c = '#ffffff'; saveSettings(); updateFabIcon(); }
  if (ED.doc.paper !== 'dark' && ST.pen.c === '#ffffff') { ST.pen.c = '#111111'; saveSettings(); updateFabIcon(); }
  layout(); rerenderAll(); markDirty();
};
$('#mGoto').onclick = () => { closePopovers(); askGoto(); };
$('#mTheme').onclick = () => { closePopovers(); toggleTheme(); };
$('#mDiag').onclick = () => { closePopovers(); toggleDiag(); };
$('#mExport').onclick = () => { closePopovers(); exportPdf(); };
$('#mClear').onclick = async () => {
  closePopovers();
  const p = ED.pages[ED.cur]; if (!p || !p.strokes.length) return toast('الصفحة فاضية أصلاً');
  const r = await modal({ title: 'مسح كتابة الصفحة؟', text: 'تقدر ترجعها بزرار التراجع.', buttons: [{ label: 'امسح', value: 'y', danger: true }, { label: 'إلغاء', value: null }] });
  if (r.btn !== 'y') return;
  const op = { t: 'clear', pid: p.id, strokes: p.strokes.slice() };
  applyOp(op, false); pushOp(op);
};
$('#mDelPage').onclick = async () => {
  closePopovers();
  if (ED.pages.length <= 1) return toast('لازم يفضل صفحة واحدة على الأقل');
  const r = await modal({ title: `حذف الصفحة ${ED.cur + 1}؟`, text: 'تقدر ترجعها بزرار التراجع.', buttons: [{ label: 'احذف', value: 'y', danger: true }, { label: 'إلغاء', value: null }] });
  if (r.btn !== 'y') return;
  const op = { t: 'delPage', idx: ED.cur, page: ED.pages[ED.cur] };
  applyOp(op, false); pushOp(op);
};
$('#mAddPage').onclick = () => {
  closePopovers();
  const cur = ED.pages[ED.cur];
  const page = { id: uid(), kind: 'blank', bg: ED.doc.kind === 'notebook' ? (ED.doc.bg || 'lined') : 'plain', h: cur && cur.kind === 'blank' ? cur.h : A4, strokes: [] };
  const op = { t: 'addPage', idx: ED.cur + 1, page };
  applyOp(op, false); pushOp(op);
  gotoPage(op.idx);
  toast(`اتضافت صفحة ${op.idx + 1}`);
};
$('#mInsertImg').onclick = () => { closePopovers(); $('#imgInput').value = ''; $('#imgInput').click(); };
$('#imgInput').addEventListener('change', async e => {
  const files = [...e.target.files]; if (!files.length) return;
  loading('جارِ إضافة الصور...');
  try {
    let idx = ED.cur + 1;
    for (const f of files) {
      const { w, h } = await readImage(f);
      const fileKey = ED.doc.id + ':img:' + uid();
      await DB.putFile(fileKey, f);
      const page = { id: uid(), kind: 'image', fileKey, h: Math.round(1000 * h / w * 10) / 10, strokes: [] };
      const op = { t: 'addPage', idx, page }; applyOp(op, false); pushOp(op); idx++;
    }
    gotoPage(ED.cur + 1);
  } catch (err) { console.error(err); toast('مقدرتش أضيف الصورة'); }
  loading(false);
});
$('#edTitle').onclick = async () => {
  const r = await modal({ title: 'اسم الملف', input: { value: ED.doc.title }, buttons: [{ label: 'حفظ', value: 'ok', primary: true }, { label: 'إلغاء', value: null }] });
  if (r.btn === 'ok' && r.value) { ED.doc.title = r.value; $('#edTitle').textContent = r.value; markDirty(); }
};
$('#backBtn').onclick = () => closeEditor();
$('#themeBtn').onclick = toggleTheme;

/* ==========================================================
   التصدير PDF
   ========================================================== */
function toBase64(u8) {
  let s = ''; const CH = 0x8000;
  for (let i = 0; i < u8.length; i += CH) s += String.fromCharCode.apply(null, u8.subarray(i, i + CH));
  return btoa(s);
}
const canvasBytes = (c, type, q) => new Promise(res => c.toBlob(b => b.arrayBuffer().then(x => res(new Uint8Array(x))), type, q));
async function exportPdf() {
  if (!window.PDFLib) return toast('مكتبة PDF لسه بتحمل، جرّب تاني');
  const { PDFDocument } = window.PDFLib;
  loading('جارِ تجهيز ملف PDF...');
  try {
    await saveNow(true);
    const out = await PDFDocument.create();
    let src = null;
    if (ED.doc.pdfKey) {
      const buf = await DB.getFile(ED.doc.pdfKey);
      try { src = await PDFDocument.load(buf, { ignoreEncryption: true }); } catch (e) { src = null; }
    }
    const N = ED.pages.length;
    for (let i = 0; i < N; i++) {
      const p = ED.pages[i];
      loading(`جارِ التصدير ${i + 1} / ${N}`);
      let done = false;
      if (p.kind === 'pdf' && src) {
        try {
          const [cp] = await out.copyPages(src, [p.pi - 1]);
          const rot = ((cp.getRotation().angle % 360) + 360) % 360;
          if (rot === 0) {
            out.addPage(cp);
            if (p.strokes.length) {
              const box = cp.getCropBox();
              const c = document.createElement('canvas');
              c.width = 1800; c.height = Math.round(1800 * p.h / 1000);
              drawStrokes(c.getContext('2d'), p.strokes, c.width / 1000);
              const png = await out.embedPng(await canvasBytes(c, 'image/png'));
              cp.drawImage(png, { x: box.x, y: box.y, width: box.width, height: box.height });
              c.width = c.height = 0;
            }
            done = true;
          }
        } catch (e) { console.warn('fallback raster', e); }
      }
      if (!done) {
        const c = document.createElement('canvas');
        c.width = 1600; c.height = Math.round(1600 * p.h / 1000);
        await renderBackground(c, p, ED.doc, ED.pdf);
        drawStrokes(c.getContext('2d'), p.strokes, c.width / 1000);
        const jpg = await out.embedJpg(await canvasBytes(c, 'image/jpeg', 0.88));
        const W = 595.28, H = W * p.h / 1000;
        const pg = out.addPage([W, H]);
        pg.drawImage(jpg, { x: 0, y: 0, width: W, height: H });
        c.width = c.height = 0;
      }
    }
    out.setTitle(ED.doc.title);
    const bytes = await out.save();
    const name = (ED.doc.title.replace(/[\\/:*?"<>|]+/g, '_').trim() || 'notes') + '.pdf';
    loading(false);
    await deliverFile(bytes, name);
  } catch (e) {
    console.error(e); loading(false);
    modal({ title: 'التصدير فشل', text: 'حصلت مشكلة وأنا بعمل الملف. جرّب تاني.' });
  }
}
async function deliverFile(bytes, name) {
  if (isNative) {
    const FS = plugin('Filesystem'), SH = plugin('Share');
    const data = toBase64(bytes);
    let uri = null, where = '';
    try {
      const r = await FS.writeFile({ path: 'StudyPad/' + name, data, directory: 'DOCUMENTS', recursive: true });
      uri = r.uri; where = 'Documents/StudyPad/' + name;
    } catch (e) {
      const r = await FS.writeFile({ path: name, data, directory: 'CACHE' });
      uri = r.uri;
    }
    const m = await modal({
      title: '✅ الملف جاهز',
      text: where ? `اتحفظ في: ${where}` : 'تقدر تحفظه أو تبعته من زرار المشاركة.',
      buttons: [{ label: 'مشاركة / حفظ في مكان تاني', value: 'share', primary: true }, { label: 'تمام', value: null }],
    });
    if (m.btn === 'share' && SH) { try { await SH.share({ title: name, url: uri, dialogTitle: 'مشاركة الملف' }); } catch (e) {} }
  } else {
    const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
    const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    toast('✅ اتنزّل الملف');
  }
}

/* ==========================================================
   زرار الرجوع + الحفظ
   ========================================================== */
function handleBack() {
  if (modalStack.length) { modalStack[modalStack.length - 1].close(); return; }
  if (!panel.classList.contains('hidden') || !$('#moreMenu').classList.contains('hidden')) { closePopovers(); return; }
  if (ED.open && ST.uiHidden) { ST.uiHidden = false; saveSettings(); applyEditorUi(); return; }
  if (ED.open) { closeEditor(); return; }
  const App = plugin('App'); if (App) App.exitApp();
}
const AppP = plugin('App');
if (AppP) {
  try {
    AppP.addListener('backButton', handleBack);
    AppP.addListener('pause', () => saveNow(true));
    AppP.addListener('resume', () => { if (ST.fullscreen) applyFullscreen(); scheduleZones(); });
  } catch (e) {}
}
document.addEventListener('visibilitychange', () => { if (document.hidden) saveNow(true); });
window.addEventListener('pagehide', () => saveNow(true));

applyTheme();
if (isNative) applyFullscreen(); else $$('.fs-btn').forEach(b => { b.innerHTML = IC.fsOn; });
if (!isNative && ST.fullscreen) { ST.fullscreen = false; saveSettings(); }
loadLibrary();
window.__SP = { ED, ST, DB };
