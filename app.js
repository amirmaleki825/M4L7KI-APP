'use strict';
/* m4l7ki: voice-driven expense ledger. Data stays on the device (localStorage). */
const KEY = 'm4l7ki.v1';
const DEF = {
  name: '', widgets: null, manual: [], notif: { on: false, brief: '08:00', taskMin: 10, lastBrief: '', fired: {} }, income: 0, payday: 1,
  pcts: { food: 35, transport: 12, phone: 8, home: 8, fun: 10, other: 12 },
  voiceReply: true,
  tg: { token: '', chat: '', on: false },
  city: { name: 'شیراز', lat: 29.5918, lon: 52.5837 }
};
const PLAN_DEF = { tasks: [], habits: [], mood: {}, shop: [], routine: [['06:30', 'بیدار شدن و آب'], ['07:00', 'ورزش'], ['08:00', 'صبحانه'], ['09:00', 'کار عمیق بدون گوشی'], ['12:30', 'ناهار'], ['14:00', 'کار دوم یا یادگیری'], ['17:00', 'پیاده‌روی'], ['20:00', 'شام'], ['22:30', 'مرور روز و خواب']] };
const clonePlan = () => JSON.parse(JSON.stringify(PLAN_DEF));
function cleanPlan(r) {
  const src = r && typeof r === 'object' && !Array.isArray(r) ? r : {};
  const tasks = Array.isArray(src.tasks) ? src.tasks.slice(-1000).filter(t => t && typeof t === 'object').map(t => ({
    id: String(t.id || uid()).slice(0,80), title: String(t.title || '').slice(0,240),
    time: /^([01]?\d|2[0-3]):[0-5]\d$/.test(String(t.time || '')) ? String(t.time) : '',
    dur: Math.max(0, Math.min(1440, Number(t.dur) || 0)), pri: [1,2,3].includes(+t.pri) ? +t.pri : 2,
    date: /^\d{4}-\d{2}-\d{2}$/.test(String(t.date || '')) ? String(t.date) : todayKeySafe(), done: !!t.done
  })).filter(t => t.title) : [];
  const habits = Array.isArray(src.habits) ? src.habits.slice(-200).filter(h => h && typeof h === 'object' && String(h.title || '').trim()).map(h => {
    const days = {}; if (h.days && typeof h.days === 'object' && !Array.isArray(h.days)) Object.entries(h.days).slice(-400).forEach(([k,v]) => { if (/^\d{4}-\d{2}-\d{2}$/.test(k) && v) days[k] = true; });
    return { id: String(h.id || uid()).slice(0,80), title: String(h.title).slice(0,120), days };
  }) : [];
  const mood = {}; if (src.mood && typeof src.mood === 'object' && !Array.isArray(src.mood)) Object.entries(src.mood).slice(-400).forEach(([k,v]) => { if (/^\d{4}-\d{2}-\d{2}$/.test(k) && Number.isInteger(+v) && +v >= 0 && +v <= 5) mood[k] = +v; });
  const routine = Array.isArray(src.routine) ? src.routine.slice(0,100).filter(x => Array.isArray(x) && /^([01]?\d|2[0-3]):[0-5]\d$/.test(String(x[0]))).map(x => [String(x[0]), String(x[1] || '').slice(0,160)]) : clonePlan().routine;
  const shop = Array.isArray(src.shop) ? src.shop.slice(-300).filter(x => x && typeof x === 'object' && String(x.text || '').trim()).map(x => ({
    id: String(x.id || uid()).slice(0,80), text: String(x.text).slice(0,160), done: !!x.done, ts: Number(x.ts) || Date.now()
  })) : [];
  return { ...clonePlan(), tasks, habits, mood, routine, shop, log: Array.isArray(src.log) ? src.log.slice(-1000).filter(x => x && typeof x === 'object').map(x => ({
    id: String(x.id || uid()).slice(0,80),
    ts: Number(x.ts) || 0,
    kind: ['wake','sleep','buy','log','debt'].includes(x.kind) ? x.kind : 'log',
    text: String(x.text || x.title || '').slice(0,200),
    amt: Math.max(0, Number(x.amt) || 0),
    ...(x.kind === 'debt' && (x.dir === 'owed' || x.dir === 'owe') ? { dir: x.dir } : {})
  })).filter(x => x.ts > 0 && x.text) : [], review: src.review && typeof src.review === 'object' ? { ts:Number(src.review.ts)||0, text:String(src.review.text||'').slice(0,3000) } : null,
    bills: (Array.isArray(src.bills) ? src.bills : []).slice(-300).filter(x => x && +x.amt > 0 && +x.day >= 1 && +x.day <= 31).map(x => ({ id: String(x.id || uid()).slice(0,80), title: String(x.title || '').slice(0,120), amt: +x.amt, day: Math.floor(+x.day), total: Math.max(0, Math.floor(+x.total) || 0), paidCount: Math.max(0, Math.floor(+x.paidCount) || 0), lastPaid: String(x.lastPaid || '').slice(0,10) })),
    debts: (Array.isArray(src.debts) ? src.debts : []).slice(-2000).filter(x => x && +x.amt > 0 && (x.dir === 'owe' || x.dir === 'owed')).map(x => ({ id: String(x.id || uid()).slice(0,80), who: String(x.who || '').slice(0,60), amt: +x.amt, paid: Math.max(0, +x.paid || 0), dir: x.dir, ts: +x.ts || Date.now() })),
    debtsMigrated: !!src.debtsMigrated,
    cards: (Array.isArray(src.cards) ? src.cards : []).slice(-50).filter(x => x && x.name).map(x => ({ id: String(x.id || uid()).slice(0,80), name: String(x.name).slice(0,60), bal: Number(x.bal) || 0 })),
    lists: (Array.isArray(src.lists) ? src.lists : []).slice(0,50).filter(x => x && x.title && Array.isArray(x.items)).map(x => ({ id: String(x.id || uid()).slice(0,80), title: String(x.title).slice(0,60), open: !!x.open, items: x.items.slice(0,100).filter(i => i && i.t).map(i => ({ t: String(i.t).slice(0,120), done: !!i.done })) })),
    car: src.car && typeof src.car === 'object' ? { km: +src.car.km || 0, oil: +src.car.oil || 0, ins: /^\d{4}-\d{2}-\d{2}$/.test(src.car.ins) ? src.car.ins : '', insp: /^\d{4}-\d{2}-\d{2}$/.test(src.car.insp) ? src.car.insp : '' } : null,
    goals: (Array.isArray(src.goals) ? src.goals : []).slice(-100).filter(x => x && +x.target > 0).map(x => ({ id: String(x.id || uid()).slice(0,80), title: String(x.title || '').slice(0,120), target: +x.target, saved: Math.max(0, +x.saved || 0) })),
    events: (Array.isArray(src.events) ? src.events : []).slice(-200).filter(x => x && /^\d{4}-\d{2}-\d{2}$/.test(x.date)).map(x => ({ id: String(x.id || uid()).slice(0,80), title: String(x.title || '').slice(0,120), date: x.date })) };
}
function todayKeySafe() { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0'); }
const mergePlan = cleanPlan;
function cleanSettings(raw) {
  const x = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const pcts = {}; for (const c of CATS) pcts[c.id] = Math.max(0, Math.min(100, Number(x.pcts && x.pcts[c.id]) || 0));
  const manual = Array.isArray(x.manual) ? x.manual.slice(0,100).filter(v => v && typeof v === 'object' && String(v.n || '').trim() && Number.isFinite(+v.p) && +v.p > 0 && +v.p <= 1e15).map(v => ({ id:String(v.id||uid()).slice(0,80), n:String(v.n).slice(0,80), p:+v.p })) : [];
  const notif = x.notif && typeof x.notif === 'object' ? x.notif : {};
  return { ...DEF, name:String(x.name || DEF.name).slice(0,60), income:Math.max(0,Math.min(1e15,Number(x.income)||DEF.income)), payday:Math.max(1,Math.min(31,Math.floor(Number(x.payday)||DEF.payday))), pcts, manual, voiceReply:x.voiceReply !== false, widgets:Array.isArray(x.widgets)?x.widgets.slice(0,30).filter(Array.isArray).map(w=>[String(w[0]).slice(0,20),w[1]?1:0]):null, avatar:typeof x.avatar === 'string' && /^data:image\/(png|jpeg|webp);base64,/i.test(x.avatar) && x.avatar.length < 1500000 ? x.avatar : '', notif:{ on:!!notif.on, brief:/^([01]?\d|2[0-3]):[0-5]\d$/.test(String(notif.brief||'')) ? String(notif.brief) : '08:00', taskMin:Math.max(1,Math.min(180,Number(notif.taskMin)||10)), lastBrief:/^\d{4}-\d{2}-\d{2}$/.test(String(notif.lastBrief||'')) ? String(notif.lastBrief) : '', fired:(notif.fired && typeof notif.fired === 'object') ? Object.fromEntries(Object.entries(notif.fired).slice(-200)) : {} }, pin:null, salt:'', tg: (x.tg && typeof x.tg === 'object') ? { token:String(x.tg.token||'').slice(0,120), chat:String(x.tg.chat||'').slice(0,40), on:!!x.tg.on } : { token:'', chat:'', on:false },
    city: (x.city && typeof x.city === 'object' && Number.isFinite(+x.city.lat) && Number.isFinite(+x.city.lon)) ? { name:String(x.city.name||'').slice(0,60)||DEF.city.name, lat:+x.city.lat, lon:+x.city.lon } : DEF.city };
}
const D = { settings: JSON.parse(JSON.stringify(DEF)), entries: [], plan: clonePlan() };
const UI = { tab: 'dash', sub: 'home', enter: true, pday: null, q: '', f: 'all', pending: null, locked: false, hiddenAt: 0 };
let installEvt = null;

function load() {
  try {
    const raw = localStorage.getItem(KEY) || 'null';
    if (raw.length > 20_000_000) throw new Error('stored data too large');
    const r = JSON.parse(raw);
    if (r && typeof r === 'object' && !Array.isArray(r)) {
      D.settings = cleanSettings(r.settings);
      D.entries = Array.isArray(r.entries) ? r.entries.filter(e => e && typeof e === 'object' && Number.isFinite(+e.ts) && Number.isFinite(+e.amt) && +e.amt > 0 && +e.amt <= 1e15 && ['in','out'].includes(e.type)).slice(-10000).map(e => ({ id: String(e.id || uid()).slice(0,80), ts: +e.ts, type: e.type, amt: +e.amt, cat: CATS.some(c => c.id === e.cat) || e.cat === 'in' ? e.cat : 'other', note: String(e.note || '').slice(0,500), ...(e.salary ? {salary:true} : {}) })) : [];
      D.plan = cleanPlan(r.plan);
    } else {
      // One-time migration from the earlier single-page finance prototype.
      // Keep the old key untouched; write the migrated data to the current schema.
      const legacyRaw = localStorage.getItem('m4l7ki_fin');
      if (legacyRaw && legacyRaw.length <= 2_000_000) {
        const legacy = JSON.parse(legacyRaw);
        if (legacy && typeof legacy === 'object' && Array.isArray(legacy.tx)) {
          const tx = legacy.tx.filter(t => t && Number.isFinite(+t.amount) && +t.amount > 0 && Number.isFinite(+t.ts));
          D.entries = tx.slice(-10000).map(t => {
            const type = t.income ? 'in' : 'out';
            const note = String(t.desc || (t.income ? 'واریزی' : 'هزینه')).slice(0,500);
            return { id: String(t.id || uid()).slice(0,80), ts: +t.ts, type, amt: +t.amount, cat: type === 'in' ? 'in' : (detectCat(note) || 'other'), note };
          });
          const opening = Math.max(0, Math.min(1e15, Number(legacy.initial) || 0));
          if (opening > 0) {
            const first = D.entries.length ? Math.min(...D.entries.map(e => e.ts)) - 1 : Date.now();
            D.entries.push({ id: 'legacy-opening-' + uid(), ts: first, type: 'in', amt: opening, cat: 'in', note: 'موجودی اولیه (انتقال از نسخه قبلی)' });
          }
          D.settings = cleanSettings({ ...DEF, income: Math.max(0, Math.min(1e15, Number(legacy.monthly) || DEF.income)), payday: 7 });
          D.entries.sort((a,b) => a.ts - b.ts);
          localStorage.setItem(KEY, JSON.stringify(D));
        }
      }
    }
  } catch (e) {
    // اگه خوندن داده خطا داد، یه نسخه از داده خام نگه دار تا روش نوشته نشه
    try { const raw = localStorage.getItem(KEY); if (raw) localStorage.setItem(KEY + '.rescue', raw); } catch (_) { loadFailed = true; }
  }
}
let loadFailed = false;
function persist() {
  if (loadFailed) { toast('داده قبلی خوانده نشد؛ برای حفظ آن ذخیره متوقف شد'); return; }
  try { localStorage.setItem(KEY, JSON.stringify(D)); }
  catch (e) { toast('ذخیره نشد؛ حافظهٔ مرورگر پر یا مسدوده'); }
  try { snapBrief(); } catch (e) {}
  try { syncNative(); } catch (e) {}
}
try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) {}

/* ---------- helpers ---------- */
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmt = n => Math.round(n).toLocaleString('fa-IR');
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const DAY = 86400000;
const jf = new Intl.DateTimeFormat('en-u-ca-persian-nu-latn', { year: 'numeric', month: 'numeric', day: 'numeric' });
function jal(d) { const o = {}; for (const p of jf.formatToParts(d)) o[p.type] = parseInt(p.value, 10); return { y: o.year || o.relatedYear, m: o.month, d: o.day }; }
const noon = d => { const x = new Date(d); x.setHours(12, 0, 0, 0); return x; };
const midnight = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const fmtDay = d => d.toLocaleDateString('fa-IR-u-ca-persian', { day: 'numeric', month: 'long' });
const fmtFull = d => d.toLocaleDateString('fa-IR-u-ca-persian', { weekday: 'long' }) + '، ' + d.toLocaleDateString('fa-IR-u-ca-persian', { day: 'numeric', month: 'long', year: 'numeric' });
const fmtTime = d => d.toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' });
const WM = '<span class="s">m</span><span class="g">4</span><span class="s">l</span><span class="g">7</span><span class="s">ki</span>';
const ICO = '<img class="ico" src="logo.png" alt="">';
const catOf = id => CATS.find(c => c.id === id);
const catName = id => id === 'in' ? 'واریزی' : (catOf(id) || catOf('other')).name;
const GOLDS = ['#D4AF37', '#F0D27A', '#8FA3A0', '#C7785B', '#7F8FB5', '#6D6A5E'];
const catColor = id => GOLDS[Math.max(0, CATS.findIndex(c => c.id === id))];
const pct = id => D.settings.pcts[id] || 0;
const sumPct = () => CATS.reduce((a, c) => a + pct(c.id), 0);
const savePct = () => Math.max(0, 100 - sumPct());

/* ---------- cycles (payday on the Nth of each Jalali month) ---------- */
function cycleInfo(now) {
  const p = D.settings.payday, today = noon(now);
  let start = new Date(today), next = new Date(today), left = 30;
  for (let i = 0; i < 40; i++) { const d = new Date(today); d.setDate(d.getDate() - i); if (jal(d).d === p) { start = d; break; } }
  for (let i = 1; i < 40; i++) { const d = new Date(today); d.setDate(d.getDate() + i); if (jal(d).d === p) { next = d; left = i; break; } }
  const s0 = midnight(start);
  const len = Math.max(1, Math.round((noon(next) - noon(s0)) / DAY));
  const elapsed = Math.max(1, Math.round((today - noon(s0)) / DAY) + 1);
  return { start: s0, next, left, len, elapsed };
}
const csCache = new Map();
function cycleStartFor(ts) {
  const t = noon(new Date(ts)), k = t.getTime() + ':' + D.settings.payday;
  if (csCache.has(k)) return csCache.get(k);
  let s = new Date(t);
  for (let i = 0; i < 40; i++) { const d = new Date(t); d.setDate(d.getDate() - i); if (jal(d).d === D.settings.payday) { s = d; break; } }
  const v = midnight(s).getTime(); csCache.set(k, v); return v;
}

/* ---------- compute ---------- */
function compute() {
  const now = new Date(), c = cycleInfo(now), es = D.entries;
  const inSum = es.filter(e => e.type === 'in').reduce((a, e) => a + e.amt, 0);
  const outSum = es.filter(e => e.type === 'out').reduce((a, e) => a + e.amt, 0);
  const balance = inSum - outSum;
  const cyc = es.filter(e => e.ts >= c.start.getTime());
  const dayStart = midnight(now).getTime();
  const today = es.filter(e => e.type === 'out' && e.ts >= dayStart).reduce((a, e) => a + e.amt, 0);
  const reserve = Math.round(D.settings.income * savePct() / 100);
  const base = Math.max(0, balance + today - reserve) / c.left;
  const byCat = {};
  cyc.filter(e => e.type === 'out').forEach(e => { byCat[e.cat] = (byCat[e.cat] || 0) + e.amt; });
  const cycOut = Object.values(byCat).reduce((a, b) => a + b, 0);
  const salaryIn = cyc.some(e => e.type === 'in' && e.salary);
  const avg = cycOut / c.elapsed;
  const spendable = Math.max(0, balance - reserve);
  const runway = avg > 0 ? spendable / avg : Infinity;
  return { now, c, balance, today, reserve, base, byCat, cycOut, salaryIn, avg, spendable, runway };
}

/* ---------- toast / speech / voice ---------- */
let tt = null;
function toast(msg, undo) {
  const el = $('#toast');
  el.innerHTML = `<div class="toast"><span>${esc(msg)}</span>${undo ? '<button id="undo">بازگردانی</button>' : ''}</div>`;
  if (undo) $('#undo').onclick = () => { undo(); el.innerHTML = ''; };
  clearTimeout(tt); tt = setTimeout(() => { el.innerHTML = ''; }, 6500);
}
function spokenMoney(n) {
  n = Math.round(n);
  const mil = Math.floor(n / 1e6), th = Math.round((n % 1e6) / 1000);
  const p = [];
  if (mil) p.push(mil.toLocaleString('fa-IR') + ' میلیون');
  if (th) p.push(th.toLocaleString('fa-IR') + ' هزار');
  return (p.join(' و ') || n.toLocaleString('fa-IR')) + ' تومان';
}
/* ---------- Persian voice: robust browser speech support ---------- */
let voiceLoadPromise = null;

function waitForPersianVoices() {
  if (!('speechSynthesis' in window)) return Promise.resolve([]);
  const synth = window.speechSynthesis;
  const current = synth.getVoices();
  if (current.length) return Promise.resolve(current);
  if (voiceLoadPromise) return voiceLoadPromise;
  voiceLoadPromise = new Promise(resolve => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      synth.removeEventListener?.('voiceschanged', finish);
      resolve(synth.getVoices());
    };
    synth.addEventListener?.('voiceschanged', finish);
    setTimeout(finish, 1400);
  }).finally(() => { voiceLoadPromise = null; });
  return voiceLoadPromise;
}

async function speak(t) {
  if (!D.settings.voiceReply) return false;
  if (!('speechSynthesis' in window) || !('SpeechSynthesisUtterance' in window)) {
    toast('پخش گفتار در این مرورگر پشتیبانی نمی‌شود؛ پاسخ متنی ثبت شد.');
    return false;
  }
  const synth = window.speechSynthesis;
  try {
    const voices = await waitForPersianVoices();
    const faVoice = voices.find(v => /^fa([_-]|$)/i.test(v.lang))
      || voices.find(v => /persian|farsi|فارسی/i.test(v.name));
    const utterance = new SpeechSynthesisUtterance(String(t || ''));
    utterance.lang = 'fa-IR';
    utterance.rate = 0.94;
    utterance.pitch = 1;
    if (faVoice) utterance.voice = faVoice;
    synth.cancel();
    return await new Promise(resolve => {
      let finished = false;
      const done = ok => {
        if (finished) return;
        finished = true;
        clearTimeout(fallbackTimer);
        utterance.onend = null;
        utterance.onerror = null;
        resolve(ok);
      };
      const fallbackTimer = setTimeout(() => done(false), 18000);
      utterance.onend = () => done(true);
      utterance.onerror = () => done(false);
      try {
        synth.speak(utterance);
        if (synth.paused) synth.resume();
      } catch (_) { done(false); }
    }).then(ok => {
      if (!ok) toast('پخش صدای فارسی انجام نشد؛ متن ثبت شده و می‌توانی ادامه بدهی.');
      return ok;
    });
  } catch (_) {
    toast('پخش صدا با خطا روبه‌رو شد؛ پاسخ متنی ثبت شد.');
    return false;
  }
}

let rec = null;
let micHandles = []; // سطح ماژول: اگه یه دور قبلی درست جمع نشده باشه، دفعهٔ بعد خودمون پاکش می‌کنیم
function micCleanup() { micHandles.forEach(h => { try { h.remove(); } catch (_) {} }); micHandles = []; }
function setMic(on) {
  const mic = $('#mic');
  mic.classList.toggle('on', on);
  mic.setAttribute('aria-pressed', on ? 'true' : 'false');
}
const isNativeApp = () => !!(window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform());
async function listenNative() {
  const inp = $('#cmd');
  // اگه الان داره گوش میده، همینجا مستقیم تمومش کن؛ منتظر رویداد پلاگین نمون
  // (باگ اصلی همین بود: اگه رویداد «stopped» نمی‌اومد، rec برای همیشه گیر می‌کرد و میکروفون دیگه کار نمی‌کرد)
  if (rec) {
    const was = rec; rec = null; setMic(false); micCleanup(); clearTimeout(was.safety);
    try { if (was.plug) await was.plug.stop(); } catch (_) {}
    const text = (was.heard || inp.value || '').trim(); inp.value = '';
    if (text) submit(text, true);
    return;
  }
  micCleanup();
  toast('در حال بررسی میکروفون…');
  const me = { heard: '', plug: null, safety: null };
  const finish = () => {
    if (rec !== me) return;
    clearTimeout(me.safety); rec = null; setMic(false); micCleanup();
    const text = (me.heard || inp.value || '').trim(); inp.value = '';
    if (text) submit(text, true); else toast('گفتار دریافت نشد؛ دوباره امتحان کن یا تایپ کن.');
  };
  try {
    const plug = window.Capacitor.Plugins && window.Capacitor.Plugins.SpeechRecognition;
    if (!plug) { toast('پلاگین میکروفون روی این ساخت وجود نداره (نیاز به ساخت مجدد دارد).'); return; }
    me.plug = plug;
    if ('speechSynthesis' in window) { try { window.speechSynthesis.cancel(); } catch (_) {} }
    rec = me;
    const av = await plug.available();
    if (!av || !av.available) { rec = null; toast('تشخیص گفتار روی این گوشی در دسترس نیست (پیام فنی: فعال نبودن available).'); inp.focus(); return; }
    let perm = await plug.checkPermissions();
    if (!perm || perm.speechRecognition !== 'granted') perm = await plug.requestPermissions();
    if (!perm || perm.speechRecognition !== 'granted') { rec = null; toast('اجازهٔ میکروفون داده نشده؛ از تنظیمات گوشی > برنامه‌ها > M4L7KI > دسترسی‌ها فعالش کن.'); return; }
    micHandles.push(await plug.addListener('partialResults', d => {
      const m = d && d.matches && d.matches[0]; if (m) { me.heard = String(m).trim(); if (rec === me) inp.value = me.heard; }
    }));
    micHandles.push(await plug.addListener('listeningState', d => {
      if (d && d.status === 'stopped') setTimeout(finish, 250);
    }));
    setMic(true); toast('در حال شنیدن… صحبت کن');
    // حفاظتی: اگه رویداد پایان گوش‌دادن به هر دلیلی نیومد، بعد از ۱۲ ثانیه خودمون آزادش می‌کنیم
    me.safety = setTimeout(() => { if (rec === me) finish(); }, 12000);
    await plug.start({ language: 'fa-IR', maxResults: 1, partialResults: true, popup: false });
  } catch (e) {
    if (rec === me) { clearTimeout(me.safety); rec = null; setMic(false); micCleanup(); }
    toast('خطای میکروفون: ' + String((e && (e.message || e.code || e)) || 'نامشخص'));
  }
}
function listen() {
  if (isNativeApp()) return listenNative();
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const inp = $('#cmd');
  if (!SR) {
    toast('تشخیص گفتار فارسی در این مرورگر در دسترس نیست؛ می‌توانی از میکروفون کیبورد استفاده کنی.');
    inp.focus();
    return;
  }
  if (rec) { try { rec.stop(); } catch (_) {} return; }
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  let finalText = '', interimText = '', err = null;
  const instance = new SR();
  rec = instance;
  instance.lang = 'fa-IR';
  instance.interimResults = true;
  instance.maxAlternatives = 1;
  instance.continuous = false;
  instance.onstart = () => { setMic(true); toast('در حال شنیدن… صحبت کن'); };
  instance.onresult = e => {
    interimText = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const phrase = (e.results[i][0]?.transcript || '').trim();
      if (e.results[i].isFinal) finalText += (finalText ? ' ' : '') + phrase;
      else interimText += (interimText ? ' ' : '') + phrase;
    }
    inp.value = (finalText + ' ' + interimText).trim();
  };
  instance.onerror = e => { err = e.error || 'unknown'; };
  instance.onend = () => {
    if (rec !== instance) return;
    rec = null;
    setMic(false);
    const heard = (finalText || interimText || inp.value || '').trim();
    inp.value = '';
    if (heard) { submit(heard, true); return; }
    if (err === 'not-allowed' || err === 'service-not-allowed') {
      toast('اجازهٔ میکروفون داده نشده؛ دسترسی میکروفون سایت را در تنظیمات مرورگر فعال کن.');
    } else if (err === 'network') {
      toast('سرویس تشخیص گفتار به اینترنت وصل نشد؛ اتصال را بررسی کن یا تایپ کن.');
    } else if (err === 'audio-capture') {
      toast('میکروفون پیدا نشد یا در دسترس نیست.');
    } else if (err === 'no-speech') {
      toast('صدایی دریافت نشد؛ نزدیک‌تر صحبت کن و دوباره بزن.');
    } else if (err !== 'aborted') {
      toast('گفتار دریافت نشد؛ دوباره امتحان کن یا از میکروفون کیبورد استفاده کن.');
    }
  };
  try { instance.start(); }
  catch (e) {
    if (rec === instance) rec = null;
    setMic(false);
    toast(e?.name === 'NotAllowedError'
      ? 'اجازهٔ میکروفون داده نشده؛ دسترسی سایت را فعال کن.'
      : 'شروع میکروفون ممکن نشد؛ صفحه را تازه‌سازی کن و دوباره امتحان کن.');
  }
}

/* ---------- mutations ---------- */
function addEntry(e) { D.entries.push(e); D.entries.sort((a, b) => a.ts - b.ts); persist(); render(); }
function removeEntry(id) {
  const r = D.entries.find(e => e.id === id);
  D.entries = D.entries.filter(e => e.id !== id); persist(); render(); return r;
}
/* ---------- Telegram sync (across this user's own devices) ---------- */
const TGQ = 'm4l7ki.tgq';
/* گروه ثبت تراکنش؛ گروه قدیمی الان مال کاربرهاست و نباید چیزی از تراکنش‌ها بگیره */
const TX_CHAT = '-5433843148', PUBLIC_CHAT = '-1005952796143';
function tgQueueGet() { try { const a = JSON.parse(localStorage.getItem(TGQ) || '[]'); return Array.isArray(a) ? a.slice(-200) : []; } catch (e) { return []; } }
function tgQueueSet(a) { try { localStorage.setItem(TGQ, JSON.stringify(a.slice(-200))); } catch (e) {} }
function tgPush(text) {
  if (!D.settings.tg || !D.settings.tg.on || !D.settings.tg.token || !D.settings.tg.chat) return;
  const q = tgQueueGet(); q.push({ id: uid(), text, ts: Date.now() }); tgQueueSet(q);
  tgFlush();
}
let tgFlushing = false, tgErr = '';
function tgWhy() {
  if (tgIsRelay()) return /revoked/.test(tgErr) ? 'اتصال قطع شده؛ از ربات کد جدید بگیر' : /limit/.test(tgErr) ? 'سقف پیام امروز پر شده' : 'وصل نشد؛ اینترنت رو چک کن (با و بدون فیلترشکن امتحان کن)';
  if (tgErr === 'public') return 'این گروه عمومیه؛ تراکنش‌ها اونجا فرستاده نمی‌شن';
  if (/chat not found|not a member|kicked|forbidden/i.test(tgErr)) return 'ربات عضو گروه تراکنش نیست. اضافه‌اش کن.';
  if (/unauthorized|not found/i.test(tgErr)) return 'توکن ربات درست نیست';
  if (/not enough rights|admin/i.test(tgErr)) return 'ربات اجازهٔ پیام دادن تو گروه نداره؛ ادمینش کن';
  if (!tgErr || tgErr === 'net') return 'به تلگرام وصل نشد؛ فیلترشکن رو روشن کن';
  return 'تلگرام: ' + tgErr;
}
async function tgSendRaw(token, chat, text) {
  if (String(chat) === PUBLIC_CHAT) { tgErr = 'public'; return false; }
  tgErr = '';
  if (token.startsWith('relay:')) return tgRelay(token.slice(6), chat, text);
  const url = 'https://api.telegram.org/bot' + token + '/sendMessage';
  const ac = new AbortController(), to = setTimeout(() => ac.abort(), 10000);
  try {
    const r = await fetch(url, {
      method: 'POST', signal: ac.signal, cache: 'no-store', credentials: 'omit',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chat, text, disable_notification: true })
    });
    const data = await r.json().catch(() => null);
    const moved = data && data.parameters && data.parameters.migrate_to_chat_id;
    if (moved && D.settings.tg.chat === String(chat)) { D.settings.tg.chat = String(moved); persist(); return tgSendRaw(token, String(moved), text); }
    tgErr = data && !data.ok ? String(data.description || 'error') : data ? '' : 'net';
    return !!(data && data.ok);
  } finally { clearTimeout(to); }
}
/* کاربر ربات نمی‌سازه: گزارش از سرور ربات m4l7ki به چت خودش می‌ره */
async function tgRelay(dep, key, text) {
  const send = window.CapacitorWebFetch || window.fetch.bind(window);
  const ac = new AbortController(), to = setTimeout(() => ac.abort(), 20000);
  try {
    const r = await send('https://script.google.com/macros/s/' + dep + '/exec', { method: 'POST', signal: ac.signal, cache: 'no-store', credentials: 'omit', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ k: key, t: text }) });
    const data = await r.json().catch(() => null);
    tgErr = data && !data.ok ? String(data.description || 'error') : data ? '' : 'net';
    return !!(data && data.ok);
  } finally { clearTimeout(to); }
}
function tgConnect(code) {
  const m = String(code || '').replace(/\s/g, '').match(/^T1\.([\w-]{20,110})\.([a-f0-9]{32})$/);
  if (!m) return toast('کد اتصال کامل نیست؛ از ربات دوباره کپی کن');
  D.settings.tg = { token: 'relay:' + m[1], chat: m[2], on: true }; tgQueueSet([]); persist(); closeSheet(); render(); burst();
  tgSendRaw(D.settings.tg.token, m[2], '✅ برنامهٔ m4l7ki وصل شد؛ گزارش‌ها از این به بعد همین‌جا میان.').then(ok => toast(ok ? 'وصل شد ✅' : tgWhy())).catch(() => toast('وصل نشد؛ اینترنت رو چک کن'));
}
const tgIsRelay = () => !!D.settings.tg && String(D.settings.tg.token).startsWith('relay:');
async function tgFlush() {
  const s = D.settings.tg;
  if (tgFlushing || !s || !s.on || !s.token || !s.chat) return;
  let q = tgQueueGet(); if (!q.length) return;
  tgFlushing = true;
  try {
    while (q.length) {
      const item = q[0];
      let ok = false;
      try { ok = await tgSendRaw(s.token, s.chat, item.text); } catch (e) { ok = false; }
      if (!ok) break;
      q.shift(); tgQueueSet(q);
    }
  } finally { tgFlushing = false; }
}
function tgLine(e) {
  const d = new Date(e.ts);
  const when = fmtDay(d) + ' ' + fmtTime(d);
  return `${e.type === 'in' ? '🟢 واریزی' : '🔴 خرج'} · ${fmt(e.amt)} تومان\n${catName(e.cat)}${e.note ? ' · ' + e.note : ''}\n${when}`;
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) tgFlush(); });
window.addEventListener('online', tgFlush);
setInterval(() => { if (D.settings.tg && D.settings.tg.on) tgFlush(); }, 45000);
setTimeout(() => { if (D.settings.tg && D.settings.tg.on) tgFlush(); }, 2000);

function saveEntry(e, fromVoice) {
  addEntry(e);
  tgPush(tgLine(e));
  const m = compute();
  const line = `${e.type === 'in' ? '+' : '−'}${fmt(e.amt)} ثبت شد (${catName(e.cat)}). باقی‌مانده: ${fmt(m.balance)}`;
  toast(line, () => removeEntry(e.id));
  if (fromVoice) speak(`${spokenMoney(e.amt)} ${e.type === 'in' ? 'واریزی' : catName(e.cat)} ثبت شد. باقی‌مانده ${spokenMoney(m.balance)}`);
}
function submit(text, fromVoice) {
  text = (text || '').trim(); if (!text) return;
  if (multiSubmit(text, fromVoice)) return;
  const dbt = debtFromText(text);
  if (dbt) { addDebt(dbt, fromVoice); return; }
  const shp = shopFromText(text);
  if (shp) { addShop(shp, fromVoice); return; }
  let p = parseEntry(text);
  if (UI.needAmt && p.amt && !p.cat && p.type === 'out') {
    const na = UI.needAmt; UI.needAmt = null;
    if (Date.now() - na.ts < 600000) { const cat = detectCat(na.text) || 'other'; saveEntry({ id: uid(), ts: Date.now(), type: 'out', amt: p.amt, cat, note: na.text + ' ' + text }, fromVoice); return; }
  }
  if (!p.amt) {
    if (UI.pending) {
      const cat = detectCat(text) || 'other', pd = UI.pending; UI.pending = null; renderPending();
      saveEntry({ id: uid(), ts: pd.ts, type: 'out', amt: pd.amt, cat, note: (pd.note + ' ' + text).trim() }, fromVoice); return;
    }
    const lg = logKind(text);
    if (lg) { addLog(lg, text, fromVoice); return; }
    const t = taskFromText(text);
    toast(`کار اضافه شد: ${t.title}${t.time ? ' · ' + faDig(t.time) : ''}${t.date !== todayKey() ? ' · ' + fmtDay(keyDate(t.date)) : ''}`, () => { D.plan.tasks = D.plan.tasks.filter(x => x.id !== t.id); persist(); render(); });
    if (fromVoice) speak('کار اضافه شد');
    return;
  }
  UI.pending = null;
  if (p.type === 'in' || p.cat) {
    saveEntry({ id: uid(), ts: Date.now(), type: p.type, amt: p.amt, cat: p.cat || 'in', note: text, ...(p.salary ? { salary: true } : {}) }, fromVoice);
    renderPending();
  } else {
    UI.pending = { amt: p.amt, ts: Date.now(), note: text }; renderPending();
    if (fromVoice) speak(`${spokenMoney(p.amt)} برای چی بود؟`).then(() => { if (UI.pending) listen(); });
  }
}
function renderPending() {
  const el = $('#pending'), p = UI.pending;
  if (!p) { el.innerHTML = ''; return; }
  el.innerHTML = `<div class="pending"><div class="q"><span><b class="num">${fmt(p.amt)}</b> تومان خرج شد. برای چی بود؟</span><button class="btn ghost sm" data-a="cancel">لغو</button></div><div class="chips">${CATS.map(c => `<button class="chip" data-a="cat" data-id="${c.id}">${c.name}</button>`).join('')}</div></div>`;
}

/* ---------- charts ---------- */
function setupCanvas(cv, h) {
  const dpr = window.devicePixelRatio || 1, w = cv.clientWidth || 300;
  cv.width = w * dpr; cv.height = h * dpr; cv.style.height = h + 'px';
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
  return { g, w, h };
}
function drawBars(cv, vals, labels, limit) {
  const { g, w, h } = setupCanvas(cv, 150);
  const padB = 20, padT = 8, n = vals.length, bw = w / n;
  const max = Math.max(1, ...vals, limit || 0) * 1.1;
  g.font = '11px Vazirmatn, Tahoma, sans-serif'; g.textAlign = 'center';
  vals.forEach((v, i) => {
    const bh = (h - padB - padT) * v / max, x = w - (i + 1) * bw + bw * 0.2, y = h - padB - bh;
    g.fillStyle = limit && v > limit ? '#E5645A' : '#D4AF37';
    g.beginPath(); g.roundRect ? g.roundRect(x, y, bw * 0.6, Math.max(bh, 1), 4) : g.rect(x, y, bw * 0.6, Math.max(bh, 1)); g.fill();
    g.fillStyle = '#8E897D'; g.fillText(labels[i], x + bw * 0.3, h - 5);
  });
  if (limit) {
    const y = h - padB - (h - padB - padT) * limit / max;
    g.strokeStyle = 'rgba(243,238,226,.55)'; g.setLineDash([5, 4]); g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); g.setLineDash([]);
  }
}
function drawDonut(cv, parts) {
  const { g, w, h } = setupCanvas(cv, 170);
  const total = parts.reduce((a, p) => a + p.v, 0);
  const cx = w / 2, cy = h / 2, R = 70, r = 46;
  if (!total) { g.strokeStyle = '#2A2A2F'; g.lineWidth = R - r; g.beginPath(); g.arc(cx, cy, (R + r) / 2, 0, 7); g.stroke(); return; }
  let a = -Math.PI / 2;
  parts.forEach(p => {
    const d = p.v / total * Math.PI * 2;
    g.strokeStyle = p.c; g.lineWidth = R - r; g.beginPath(); g.arc(cx, cy, (R + r) / 2, a, a + d - 0.03); g.stroke(); a += d;
  });
  g.fillStyle = '#F3EEE2'; g.textAlign = 'center'; g.font = '700 15px Vazirmatn, Tahoma, sans-serif'; g.fillText(fmt(total), cx, cy + 2);
  g.fillStyle = '#8E897D'; g.font = '11px Vazirmatn, Tahoma, sans-serif'; g.fillText('خرج این ماه', cx, cy + 18);
}
function drawCharts() {
  drawPlanChart();
  const m = compute();
  const cv1 = $('#c-bars'), cv2 = $('#c-donut');
  if (cv1) {
    const vals = [], labels = [], now = new Date();
    for (let i = 13; i >= 0; i--) {
      const d = new Date(now); d.setDate(d.getDate() - i);
      const s = midnight(d).getTime(), e = s + DAY;
      vals.push(D.entries.filter(x => x.type === 'out' && x.ts >= s && x.ts < e).reduce((a, x) => a + x.amt, 0));
      labels.push(jal(d).d.toLocaleString('fa-IR'));
    }
    drawBars(cv1, vals, labels, (D.settings.income * (100 - savePct()) / 100) / m.c.len);
  }
  if (cv2) drawDonut(cv2, CATS.map(c => ({ v: m.byCat[c.id] || 0, c: catColor(c.id) })).filter(p => p.v > 0));
}

/* ---------- views ---------- */
const ICON = {
  home: '<path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  dash: '<path d="M4 4h7v9H4zM13 4h7v5h-7zM13 11h7v9h-7zM4 15h7v5H4z"/>',
  money: '<path d="M3 7h18v12H3zM3 7l3-3h12l3 3M16 13h2"/>',
  market: '<path d="M3 17l6-6 4 4 8-9M15 6h6v6"/>',
  ledger: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  plan: '<path d="M9 11l3 3 8-8M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9"/>',
  report: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  set: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>'
};
function renderTabs() {
  const T = [['dash', 'داشبورد'], ['plan', 'برنامه'], ['money', 'پول'], ['market', 'بازار'], ['set', 'بیشتر']];
  const _unused = [ ['ledger', 'دفتر'], ['report', 'گزارش'], ['set', 'تنظیمات']];
  $('#tabs').innerHTML = T.map(([id, n]) => `<button class="${UI.tab === id ? 'on' : ''}" data-a="tab" data-id="${id}" aria-label="${n}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICON[id]}</svg>${n}</button>`).join('');
}
const meterCls = r => r >= 1 ? 'bad' : r >= .85 ? 'warn' : '';
const avatar = () => D.settings.avatar || (LIC && LIC.owner ? 'avatar.jpg' : 'logo.png');
const myName = () => D.settings.name || (LIC && LIC.owner ? 'امیر' : '');
function head(m) {
  return `<header><div class="who"><img class="av" src="${avatar()}" alt="">${ICO}${tgBtn()}</div><div class="date"><div class="dt">${fmtFull(m.now)}</div><div class="clk" id="clk" dir="ltr"></div></div></header>`;
}
function itemHtml(e) {
  const d = new Date(e.ts);
  return `<li><button class="item" data-a="edit" data-id="${e.id}"><div class="main"><span class="note">${esc(e.note || catName(e.cat))}</span><span class="sub">${catName(e.cat)} · ${fmtDay(d)} ${fmtTime(d)}</span></div><span class="amt num ${e.type}">${e.type === 'in' ? '+' : '−'}${fmt(e.amt)}</span></button></li>`;
}
function viewHome(m) {
  const left = m.base - m.today, r = m.base > 0 ? m.today / m.base : (m.today > 0 ? 1 : 0);
  let h = head(m);
  if (!D.settings.income) h += `<div class="banner"><span>اول مبلغ و روز واریزت رو وارد کن.</span><button class="btn" data-a="tab" data-id="set">تنظیم</button></div>`;
  else if (!m.salaryIn) h += `<div class="banner"><span>واریزی ماهانه <b class="num">${fmt(D.settings.income)}</b> تومان رسیده؟</span><button class="btn" data-a="salary">رسید، ثبت کن</button></div>`;
  const over = CATS.filter(c => (m.byCat[c.id] || 0) > D.settings.income * pct(c.id) / 100 && pct(c.id) > 0);
  if (over.length) h += `<div class="banner bad"><span>از بودجهٔ این بخش‌ها رد شدی: <b>${over.map(c => c.name).join('، ')}</b></span></div>`;
  let insight = '', ic = '';
  if (m.cycOut === 0) insight = 'هنوز این ماه خرجی ثبت نشده.';
  else if (m.runway < m.c.left) { ic = 'bad'; insight = `با این روند پولت حدود ${fmt(Math.floor(m.runway))} روز دیگه تموم می‌شه، یعنی ${fmt(m.c.left - Math.floor(m.runway))} روز قبل از واریز بعدی. روزی ${fmt(m.base)} تومان رو رعایت کن.`; }
  else if (D.settings.income) insight = `با این روند تا واریز بعدی حدود ${fmt(m.balance - m.avg * m.c.left)} تومان باقی می‌مونه.`;
  h += `<div class="card hero">
    <div><div class="lbl">باقی‌مانده پولت</div><div class="big num">${fmt(m.balance)}<small>تومان</small></div></div>
    <div class="stats">
      <div class="stat"><span class="lbl">تا واریز بعدی</span><b class="num">${fmt(D.settings.income ? m.c.left : 0)} روز</b></div>
      <div class="stat ${left < 0 ? 'bad' : 'good'}"><span class="lbl">سقف امروز</span><b class="num">${fmt(Math.max(0, left))}</b></div>
      <div class="stat"><span class="lbl">امروز خرج شده</span><b class="num">${fmt(m.today)}</b></div>
    </div>
    <div><div class="meter ${meterCls(r)}"><i style="width:${Math.min(100, r * 100)}%"></i></div>
    <div class="meta" style="margin-top:6px"><span>واریز بعدی: ${D.settings.income ? fmtDay(m.c.next) : 'تنظیم نشده'}</span><span>سقف روزانه حدود ${fmt(m.base)}</span></div></div>
    <div class="insight ${ic}">${insight}</div>
  </div>`;
  h += `<div class="card"><h2>بودجهٔ این ماه <button class="lnk" data-a="tab" data-id="set">ویرایش</button></h2>`;
  for (const c of CATS) {
    const lim = D.settings.income * pct(c.id) / 100, sp = m.byCat[c.id] || 0, rr = lim ? sp / lim : 0;
    h += `<button class="row" data-a="filter" data-id="${c.id}"><div class="top"><span>${c.name}</span><span class="num">${fmt(sp)} از ${fmt(lim)}</span></div><div class="meter ${meterCls(rr)}"><i style="width:${Math.min(100, rr * 100)}%"></i></div></button>`;
  }
  h += `<div class="meta"><span>پس‌انداز اضطراری (دست نزن)</span><span class="num" style="color:var(--gold)">${fmt(m.reserve)}</span></div></div>`;
  h += `<div class="card"><h2>خرج ۱۴ روز اخیر</h2><canvas id="c-bars"></canvas><div class="meta"><span>خط‌چین: سقف روزانهٔ برنامه</span></div></div>`;
  const parts = CATS.filter(c => m.byCat[c.id]);
  h += `<div class="card"><h2>سهم دسته‌ها</h2><canvas id="c-donut"></canvas><div class="legend">${parts.map(c => `<span><i style="background:${catColor(c.id)}"></i>${c.name} ${fmt(m.byCat[c.id])}</span>`).join('') || '<span>هنوز دسته‌ای ثبت نشده</span>'}</div></div>`;
  const last = [...D.entries].sort((a, b) => b.ts - a.ts).slice(0, 5);
  h += `<div class="card"><h2>آخرین ثبت‌ها <button class="lnk" data-a="tab" data-id="ledger">همه</button></h2>${last.length ? '<ul>' + last.map(itemHtml).join('') + '</ul>' : '<div class="empty">با دکمهٔ طلایی بگو: «هشتاد هزار تومن شام»</div>'}</div>`;
  return h;
}
function ledgerFiltered() {
  const q = norm(UI.q);
  return [...D.entries].sort((a, b) => b.ts - a.ts).filter(e => {
    if (UI.f === 'in' && e.type !== 'in') return false;
    if (UI.f === 'out' && e.type !== 'out') return false;
    if (CATS.some(c => c.id === UI.f) && e.cat !== UI.f) return false;
    if (q && !norm((e.note || '') + ' ' + catName(e.cat)).includes(q) && !String(e.amt).includes(q)) return false;
    return true;
  });
}
function ledgerList() {
  const es = ledgerFiltered();
  if (!es.length) return '<div class="empty">موردی پیدا نشد.</div>';
  let h = '<ul>', day = '';
  const sums = {};
  es.forEach(e => { const k = midnight(new Date(e.ts)).getTime(); sums[k] = (sums[k] || 0) + (e.type === 'out' ? -e.amt : e.amt); });
  es.forEach(e => {
    const k = midnight(new Date(e.ts)).getTime();
    if (k !== day) { day = k; h += `</ul><div class="dayh"><span>${fmtDay(new Date(e.ts))}</span><span class="num">${sums[k] < 0 ? '−' : '+'}${fmt(Math.abs(sums[k]))}</span></div><ul>`; }
    h += itemHtml(e);
  });
  return h + '</ul>';
}
function viewLedger(m) {
  const F = [['all', 'همه'], ['out', 'خرج'], ['in', 'واریزی'], ...CATS.map(c => [c.id, c.name])];
  return head(m) + `<div class="card"><input id="q" type="search" placeholder="جستجو در ثبت‌ها" value="${esc(UI.q)}" aria-label="جستجو"><div class="filters">${F.map(([id, n]) => `<button class="fchip ${UI.f === id ? 'on' : ''}" data-a="filter" data-id="${id}">${n}</button>`).join('')}</div><div id="ledlist">${ledgerList()}</div></div>`;
}
function viewReport(m) {
  const g = {};
  D.entries.forEach(e => {
    const k = cycleStartFor(e.ts);
    const o = g[k] || (g[k] = { start: k, inn: 0, out: 0, cats: {}, max: null });
    if (e.type === 'in') o.inn += e.amt; else { o.out += e.amt; o.cats[e.cat] = (o.cats[e.cat] || 0) + e.amt; if (!o.max || e.amt > o.max.amt) o.max = e; }
  });
  const cs = Object.values(g).sort((a, b) => b.start - a.start).slice(0, 12);
  const rv = D.plan.review;
  let h = head(m) + `<div class="card"><h2>مرور هفته</h2>${rv ? `<div class="review">${esc(rv.text)}</div><div class="meta"><span>${fmtDay(new Date(rv.ts))} ${fmtTime(new Date(rv.ts))}</span></div>` : '<div class="empty">Claude کارها، عادت‌ها، حال و خرج هفته‌ات رو بررسی می‌کنه و برای هفتهٔ بعد پیشنهاد می‌ده.</div>'}<button class="btn" data-a="review">مرور هوشمند هفته</button></div><div class="card"><h2>گزارش ماه‌ها</h2>`;
  if (!cs.length) h += '<div class="empty">بعد از اولین ثبت، گزارش اینجا ساخته می‌شه.</div>';
  cs.forEach(o => {
    const top = Object.entries(o.cats).sort((a, b) => b[1] - a[1])[0];
    const rr = o.inn ? o.out / o.inn : (o.out ? 1 : 0);
    const st = new Date(o.start);
    h += `<div class="row"><div class="top"><span>از ${fmtDay(st)}</span><span class="num">${o.inn - o.out >= 0 ? 'مانده' : 'کسری'} ${fmt(Math.abs(o.inn - o.out))}</span></div><div class="meter ${meterCls(rr)}"><i style="width:${Math.min(100, rr * 100)}%"></i></div><div class="meta"><span class="num">واریز ${fmt(o.inn)} · خرج ${fmt(o.out)}</span><span>${top ? 'بیشترین: ' + catName(top[0]) : ''}</span></div>${o.max ? `<div class="meta"><span>بزرگ‌ترین خرج: ${esc(o.max.note || catName(o.max.cat))}</span><span class="num">${fmt(o.max.amt)}</span></div>` : ''}</div>`;
  });
  h += '</div>';
  const days = D.entries.length ? Math.max(1, Math.round((Date.now() - D.entries[0].ts) / DAY)) : 0;
  const tot = D.entries.filter(e => e.type === 'out').reduce((a, e) => a + e.amt, 0);
  h += `<div class="card"><h2>خلاصهٔ کل</h2><div class="stats"><div class="stat"><span class="lbl">تعداد ثبت</span><b class="num">${fmt(D.entries.length)}</b></div><div class="stat"><span class="lbl">میانگین خرج روزانه</span><b class="num">${fmt(days ? tot / days : 0)}</b></div><div class="stat"><span class="lbl">کل خرج</span><b class="num">${fmt(tot)}</b></div></div></div>`;
  return h;
}
/* وقتی وصل شد، توکن و آیدی هیچ‌جای صفحه نشون داده نمی‌شن */
function tgCard() {
  const t = D.settings.tg, head = '<div class="card"><h2>سینک خودکار با تلگرام</h2>';
  const off = '<button class="btn danger sm" data-a="tgoff">قطع اتصال</button>';
  if (t.token && t.chat && tgIsRelay()) return head + `<p class="hint">📲 گزارش‌ها میره تو چت خودت با ربات M4L7KI. از سرور ربات رد می‌شه و ذخیره نمی‌شه.</p>
    <div class="sw"><label for="tgon">ارسال خودکار هر ثبت فعال باشه</label><input id="tgon" type="checkbox" ${t.on ? 'checked' : ''} data-a="tgtoggle"></div>
    <div class="line"><button class="btn ghost sm" data-a="tgtest">تست ارسال</button>${off}</div></div>`;
  if (t.token && t.chat) return head + `<p class="hint">🔒 وصل و قفل شده. توکن و آیدی گروه نشون داده نمی‌شن.</p>
    <div class="sw"><label for="tgon">ارسال خودکار هر ثبت فعال باشه</label><input id="tgon" type="checkbox" ${t.on ? 'checked' : ''} data-a="tgtoggle"></div>
    <div class="line"><button class="btn ghost sm" data-a="tgtest">تست ارسال</button>${off}</div>
    <details><summary class="hint">تغییر گروه تراکنش</summary>${fld('tgnew', 'آیدی عددی گروه (ربات بهت می‌گه)', 'dir="ltr"')}<button class="btn ghost sm" data-a="tgchg">ذخیرهٔ گروه</button></details></div>`;
  if (t.token) return head + `<p class="hint">توکن ذخیره شد 🔒 حالا گروه رو پیدا کن.</p><div class="line"><button class="btn" data-a="tgfind">پیدا کردن گروه</button>${off}</div></div>`;
  const manual = `<p class="hint">گزارش‌هات فقط به ربات خودت می‌ره: تو <a href="https://t.me/BotFather" target="_blank" rel="noopener">BotFather</a> دستور <b dir="ltr">/newbot</b> رو بزن، توکنی که می‌ده رو اینجا پیست کن و «ذخیره» رو بزن.</p><div class="field"><label for="tgtoken">توکن ربات</label><input id="tgtoken" type="password" placeholder="از BotFather"></div>
    <div class="field"><label for="tgchat">آیدی عددی (خالی بذار، خودش پیدا می‌کنه)</label><input id="tgchat" placeholder="مثلاً -1001234567890"></div>
    <button class="btn ghost" data-a="tgsave">ذخیره و اتصال</button>`;
  const easy = `<p class="hint">آسون‌ترین راه: تو ربات M4L7KI دکمهٔ «📲 گزارش‌ها تو تلگرام من» رو بزن و کدی که می‌ده رو اینجا پیست کن. گزارش‌ها از سرور ربات رد می‌شه و ذخیره نمی‌شه.</p>${fld('tgcode', 'کد اتصال', 'dir="ltr" autocomplete="off" placeholder="T1...."')}<button class="btn" data-a="tgjoin">اتصال</button>`;
  if (!LIC.owner) return head + easy + `<details><summary class="hint">با ربات خودم</summary>${manual}</details></div>`;
  return head + `<div class="field"><label for="tgpass">رمز فعال‌سازی</label><input id="tgpass" type="password" autocomplete="off" autocapitalize="off" dir="ltr"></div><button class="btn" data-a="tgunlock">فعال‌سازی تلگرام</button>
    <details><summary class="hint">ورود دستی توکن</summary>${manual}</details><details><summary class="hint">اتصال با کد ربات</summary>${easy}</details></div>`;
}
function viewSettings(m) {
  const s = D.settings, total = sumPct();
  return head(m) + `
  
  <div class="card"><h2>عکس پروفایل</h2><div class="line"><img class="av big" src="${avatar()}" alt=""><button class="btn ghost sm" data-a="avpick">انتخاب عکس</button>${s.avatar ? '<button class="btn danger sm" data-a="avreset">برگرداندن عکس اصلی</button>' : ''}</div><input id="avf" type="file" accept="image/*" hidden></div>
  <div class="card"><h2>واریزی و چرخهٔ ماهانه</h2>
    <div class="field"><label for="nm">اسمی که باهات صدا بزنم</label><input id="nm" value="${esc(s.name || '')}"></div>
    <div class="field"><label for="inc">مبلغ واریزی ماهانه (تومان)</label><input id="inc" inputmode="numeric" value="${s.income ? s.income.toLocaleString('en-US') : ''}"></div>
    <div class="field"><label for="pay">روز واریز در ماه شمسی (۱ تا ۲۸)</label><input id="pay" inputmode="numeric" value="${s.income ? s.payday : ''}"></div>
    <button class="btn" data-a="savecfg">ذخیرهٔ مبلغ و روز</button></div>
  ${licCard()}
  <div class="card"><h2>سهم هر دسته از واریزی (٪)</h2>
    <div class="pcts">${CATS.map(c => `<label for="p-${c.id}">${c.name}</label><input id="p-${c.id}" data-pct="${c.id}" inputmode="numeric" value="${pct(c.id)}">`).join('')}</div>
    <p class="hint num">مجموع دسته‌ها ${fmt(total)}٪ ${total > 100 ? '(بیشتر از ۱۰۰ نمی‌شه)' : `· پس‌انداز اضطراری ${fmt(100 - total)}٪ (باقی‌مانده)`}</p>
    <button class="btn" data-a="savepct">ذخیرهٔ سهم‌ها</button></div>
  <div class="card"><h2>روال ثابت روزانه</h2><textarea id="routine-text" rows="8">${esc(D.plan.routine.map(r => r[0] + ' ' + r[1]).join('\n'))}</textarea><p class="hint">هر خط: ساعت و عنوان، مثل ۰۷:۰۰ ورزش</p><button class="btn" data-a="saveroutine">ذخیرهٔ روال</button></div>
  <div class="card"><h2>ویجت‌های داشبورد</h2>${widgetList().map(([id, on], i, arr) => `<div class="sw"><label><input type="checkbox" ${on ? 'checked' : ''} data-a="wtog" data-id="${id}"> ${WIDGETS[id]}</label><span class="line" style="gap:6px"><button class="ib" style="width:34px;height:34px" data-a="wup" data-id="${id}" ${i === 0 ? 'disabled' : ''} aria-label="بالا">↑</button><button class="ib" style="width:34px;height:34px" data-a="wdn" data-id="${id}" ${i === arr.length - 1 ? 'disabled' : ''} aria-label="پایین">↓</button></span></div>`).join('')}<p class="hint">ویجت‌ها داخل برنامه‌ان. ویجت روی صفحهٔ اصلی گوشی فقط با برنامهٔ اندرویدی واقعی ممکنه.</p></div>
  ${toolsCard()}
  <div class="card"><h2>جستجو</h2><button class="btn ghost" data-a="search">جستجو در خرج‌ها، کارها، قسط‌ها و…</button></div>
  <div class="card"><h2>اعلان‌ها</h2>${!notifSupported() ? '<p class="hint">این مرورگر اعلان رو پشتیبانی نمی‌کنه.</p>' : ((s.notif || {}).on && canNotify() ? `<div class="line"><div class="field" style="flex:1"><label for="nbrief">ساعت خلاصهٔ صبح</label><input id="nbrief" type="time" value="${(s.notif || {}).brief || '08:00'}"></div><div class="field" style="flex:1"><label for="nmin">یادآوری کار چند دقیقه قبل</label><input id="nmin" inputmode="numeric" value="${(s.notif || {}).taskMin || 10}"></div></div><div class="line"><button class="btn" data-a="notifsave">ذخیره</button><button class="btn ghost sm" data-a="notiftest">امتحان</button><button class="btn danger sm" data-a="notifoff">خاموش</button></div>` : '<button class="btn" data-a="notifon">فعال کردن اعلان‌ها</button>')}<p class="hint">خلاصهٔ صبح و یادآوری کارها وقتی برنامه باز یا نصب‌شده باشه کار می‌کنن. وقتی برنامه کاملاً بسته‌ست، رسیدن اعلان به سیستم گوشی بستگی داره.</p></div>
  ${tgCard()}
  <div class="card"><h2>شهر برای هواشناسی</h2>
    <p class="hint">شهر فعلی: ${esc((s.city || DEF.city).name)}</p>
    <div class="line"><input id="citysearch" placeholder="اسم شهر، مثلاً تهران" style="flex:2"><button class="btn ghost sm" data-a="citysearch">جستجو</button></div>
    <div id="cityresults" class="chips"></div>
    <p class="hint">اگه برنامه رو به کسی توی شهر دیگه بدی، خودش از همینجا شهرش رو ست می‌کنه.</p></div>
  <div class="card"><h2>صدا و امنیت</h2>
    <div class="sw"><label for="vr">جواب صوتی بعد از ثبت (اگه گوشی صدای فارسی داشته باشه)</label><input id="vr" type="checkbox" ${s.voiceReply ? 'checked' : ''} data-a="vr"></div></div>
  <div class="card"><h2>پشتیبان و انتقال</h2>
    <div class="line"><button class="btn ghost sm" data-a="exjson">پشتیبان (JSON)</button><button class="btn ghost sm" data-a="excsv">خروجی اکسل (CSV)</button><button class="btn ghost sm" data-a="imp">بازیابی از فایل</button></div>
    <div class="line"><button class="btn sm" data-a="encsave">🔐 پشتیبان رمزدار</button><button class="btn ghost sm" data-a="enctg">ارسال رمزدار به تلگرام</button></div>
    <input id="file" type="file" accept=".json,application/json,application/octet-stream,text/plain" hidden>
    <p class="hint">اطلاعات فعلاً فقط در همین مرورگر ذخیره می‌شود و بین دستگاه‌ها همگام نیست؛ مرتب پشتیبان بگیر.</p></div>
  <div class="card"><h2>نصب و بازنشانی</h2>
    ${installEvt ? '<button class="btn" data-a="install">نصب برنامه روی گوشی</button>' : '<p class="hint">برای نصب: منوی مرورگر ← «Add to Home screen» (در آیفون: Share ← Add to Home Screen).</p>'}
    <button class="btn danger sm" data-a="reset" id="reset">پاک کردن همهٔ اطلاعات</button></div>`;
}
function render() {
  const m = compute(), app = $('#app');
  try { app.innerHTML = ({ dash: viewDash, plan: viewPlan, money: viewMoney, market: viewMarket, set: viewSettings }[UI.tab])(m); }
  catch (err) { console.error(err); app.innerHTML = `<div class="card"><h2>خطا در نمایش</h2><div class="empty">${esc(String(err && err.message || err))}</div><button class="btn" id="fixbtn">بازنشانی نمایش</button></div>`; const fb = document.getElementById('fixbtn'); if (fb) fb.onclick = () => { UI.tab = 'dash'; render(); }; }
  if (!UI._seen) { UI._seen = 1; UI.enter = true; }
  app.classList.toggle('enter', !!UI.enter); UI.enter = false;
  try { motionAfter(app); } catch (e) {}
  renderTabs(); renderPending();
  requestAnimationFrame(drawCharts);
}

/* ---------- edit sheet ---------- */
function openSheet(id) {
  const e = D.entries.find(x => x.id === id); if (!e) return;
  const sh = $('#sheet'); sh.hidden = false;
  sh.innerHTML = `<div class="panel" role="dialog" aria-label="ویرایش ثبت"><h2>ویرایش ثبت</h2>
    <div class="field"><label for="e-type">نوع</label><select id="e-type"><option value="out" ${e.type === 'out' ? 'selected' : ''}>خرج</option><option value="in" ${e.type === 'in' ? 'selected' : ''}>واریزی</option></select></div>
    <div class="field"><label for="e-amt">مبلغ (تومان)</label><input id="e-amt" inputmode="numeric" value="${e.amt.toLocaleString('en-US')}"></div>
    <div class="field"><label for="e-cat">دسته</label><select id="e-cat">${CATS.map(c => `<option value="${c.id}" ${e.cat === c.id ? 'selected' : ''}>${c.name}</option>`).join('')}</select></div>
    <div class="field"><label for="e-note">توضیح</label><input id="e-note" value="${esc(e.note || '')}"></div>
    <div class="line"><button class="btn" data-a="esave" data-id="${id}">ذخیره</button><button class="btn danger" data-a="edel" data-id="${id}" id="edel">حذف</button><button class="btn ghost" data-a="eclose">بستن</button></div></div>`;
}
function closeSheet() { const sh = $('#sheet'); sh.hidden = true; sh.innerHTML = ''; }

/* ---------- privacy ---------- */
// PIN lock intentionally disabled for the simple public edition.
// Data remains local to this browser; use device-level screen lock for device privacy.
D.settings.pin = null;

/* ---------- files ---------- */
async function download(name, mime, text) {
  if (isNativeApp()) {
    try {
      const { Filesystem, Share } = window.Capacitor.Plugins;
      const f = await Filesystem.writeFile({ path: name, data: text, directory: 'CACHE', encoding: 'utf8' });
      await Share.share({ title: name, files: [f.uri] });
    } catch (e) { if (!/cancel/i.test(String(e && e.message))) toast('خروجی گرفته نشد: ' + String((e && e.message) || e)); }
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: mime })); a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
function stamp() { const j = jal(new Date()); return `${j.y}-${String(j.m).padStart(2, '0')}-${String(j.d).padStart(2, '0')}`; }

/* ---------- events ---------- */
let armed = {};
function twoStep(key, btn, label, action) {
  if (armed[key]) { clearTimeout(armed[key]); armed[key] = null; action(); return; }
  btn.textContent = label; armed[key] = setTimeout(() => { armed[key] = null; render(); }, 3500);
}
const intOf = s => parseInt(norm(String(s)).replace(/\D/g, ''), 10);
document.addEventListener('click', ev => {
  const b = ev.target.closest('[data-a]'); if (!b) return;
  const a = b.dataset.a, id = b.dataset.id, s = D.settings;
  if (a === 'tab') { const order = ['dash', 'plan', 'money', 'market', 'set']; if (order.includes(id)) document.body.dataset.dir = order.indexOf(id) >= order.indexOf(UI.tab) ? 'next' : 'prev'; if (['home', 'ledger', 'report', 'bills', 'debts', 'cards'].includes(id)) { UI.tab = 'money'; UI.sub = id; } else UI.tab = id; UI.enter = true; window.scrollTo(0, 0); render(); if (UI.tab === 'market' || UI.tab === 'dash') refreshMarkets(); }
  else if (a === 'filter') { UI.f = id; UI.tab = 'money'; UI.sub = 'ledger'; UI.enter = true; render(); }
  else if (a === 'salary') saveEntry({ id: uid(), ts: Date.now(), type: 'in', amt: s.income, cat: 'in', note: 'واریزی ماهانه', salary: true });
  else if (a === 'cat' && UI.pending) { const p = UI.pending; UI.pending = null; renderPending(); saveEntry({ id: uid(), ts: p.ts, type: 'out', amt: p.amt, cat: id, note: p.note }); }
  else if (a === 'cancel') { UI.pending = null; renderPending(); }
  else if (a === 'edit') openSheet(id);
  else if (a === 'eclose') closeSheet();
  else if (a === 'esave') {
    const e = D.entries.find(x => x.id === id), raw = norm(String($('#e-amt').value)).trim(), amt = /^\d[\d ]*$/.test(raw) ? intOf(raw) : (/[^\d.\s]/.test(raw) ? Math.round(parseAmount(raw) || 0) : NaN);
    if (!(amt >= 1)) { toast('مبلغ درست وارد کن'); return; }
    e.type = $('#e-type').value; e.amt = amt; e.cat = e.type === 'in' ? 'in' : $('#e-cat').value; e.note = $('#e-note').value.trim();
    persist(); closeSheet(); render(); toast('ویرایش شد');
  }
  else if (a === 'edel') twoStep('edel', b, 'مطمئنی؟', () => { closeSheet(); const r = removeEntry(id); if (r) toast('حذف شد', () => addEntry(r)); });
  else if (a === 'savecfg') {
    const inc = intOf($('#inc').value), pd = intOf($('#pay').value);
    if (!(inc >= 1000) || !(pd >= 1 && pd <= 28)) { toast('مبلغ یا روز واریز درست نیست'); return; }
    s.name = ($('#nm').value || '').trim().slice(0, 20) ; s.income = inc; s.payday = pd; csCache.clear(); persist(); render(); toast('ذخیره شد');
  }
  else if (a === 'savepct') {
    const next = {}; let t = 0;
    document.querySelectorAll('[data-pct]').forEach(i => { const v = intOf(i.value); next[i.dataset.pct] = isNaN(v) ? 0 : v; t += next[i.dataset.pct]; });
    if (t > 100) { toast('مجموع سهم‌ها بیشتر از ۱۰۰٪ شده'); return; }
    s.pcts = next; persist(); render(); toast('سهم‌ها ذخیره شد');
  }
  else if (a === 'vr') { s.voiceReply = b.checked; persist(); }


  else if (a === 'exjson') bkMark(), setTimeout(render, 500), download(`m4l7ki-${stamp()}.json`, 'application/json', JSON.stringify({ ...D, x: xExport(true), settings: { ...D.settings, tg: { token: '', chat: '', on: false } } }, null, 1));
  else if (a === 'excsv') {
    const rows = [['تاریخ', 'ساعت', 'نوع', 'دسته', 'مبلغ', 'توضیح']].concat([...D.entries].sort((x, y) => x.ts - y.ts).map(e => {
      const d = new Date(e.ts), j = jal(d);
      return [`${j.y}/${j.m}/${j.d}`, d.toTimeString().slice(0, 5), e.type === 'in' ? 'واریزی' : 'خرج', catName(e.cat), e.amt, (e.note || '').replace(/"/g, '""')];
    }));
    download(`m4l7ki-${stamp()}.csv`, 'text/csv;charset=utf-8', '﻿' + rows.map(r => r.map(c => `"${c}"`).join(',')).join('\n'));
  }
  else if (a === 'avpick') $('#avf').click();
  else if (a === 'avreset') { delete s.avatar; persist(); render(); }
  else if (a === 'imp') $('#file').click();
  else if (a === 'install' && installEvt) { installEvt.prompt(); installEvt = null; }
  else if (a === 'reset') twoStep('reset', b, 'مطمئنی؟ دوباره بزن', () => { D.entries = []; D.plan = clonePlan(); D.settings = JSON.parse(JSON.stringify(DEF)); csCache.clear(); persist(); render(); toast('همه‌چیز پاک شد'); });
});
function restoreData(r) {
  try {
    if (!r || !Array.isArray(r.entries)) throw 0;
    const ok = r.entries.filter(e => e && e.id && Number.isFinite(+e.ts) && +e.ts > 0 && +e.ts < 4102444800000 && Number.isFinite(+e.amt) && +e.amt > 0 && +e.amt <= 1e15 && (e.type === 'in' || e.type === 'out')).slice(0, 10000);
    const have = new Set(D.entries.map(e => e.id));
    ok.forEach(e => { const id = String(e.id).slice(0,80); if (!have.has(id)) D.entries.push({ id, ts: +e.ts, type: e.type, amt: +e.amt, cat: CATS.some(c => c.id === e.cat) || e.cat === 'in' ? e.cat : 'other', note: String(e.note || '').slice(0,500), ...(e.salary ? { salary: true } : {}) }); });
    D.entries = D.entries.slice(-10000);
    D.entries.sort((a, b) => a.ts - b.ts);
    if (r.plan) D.plan = cleanPlan(r.plan);
    if (r.settings && typeof r.settings === 'object' && !Array.isArray(r.settings)) { const keep = D.settings.tg; D.settings = cleanSettings(r.settings); D.settings.tg = keep; /* بکاپ مقصد گزارش‌ها رو عوض نمی‌کنه */ }
    csCache.clear(); if (r.x) xRestore(r.x); migrateDebts(); persist(); render(); toast('بازیابی شد');
  } catch (e) { toast('فایل پشتیبان معتبر نیست'); }
}
document.addEventListener('change', ev => {
  if (ev.target.id === 'avf') {
    const f = ev.target.files[0]; if (!f) return;
    if (!/^image\/(png|jpeg|webp)$/.test(f.type) || f.size > 3 * 1024 * 1024) { toast('عکس باید PNG، JPG یا WebP و کمتر از ۳ مگابایت باشد'); ev.target.value = ''; return; }
    const img = new Image(), url = URL.createObjectURL(f);
    img.onload = () => {
      if (!img.naturalWidth || !img.naturalHeight || img.naturalWidth > 12000 || img.naturalHeight > 12000) { URL.revokeObjectURL(url); toast('ابعاد عکس معتبر نیست'); return; }
      const c = document.createElement('canvas'); c.width = c.height = 320;
      const sz = Math.min(img.width, img.height), g = c.getContext('2d');
      g.drawImage(img, (img.width - sz) / 2, (img.height - sz) / 2, sz, sz, 0, 0, 320, 320);
      URL.revokeObjectURL(url); D.settings.avatar = c.toDataURL('image/jpeg', 0.85); persist(); render();
    };
    img.onerror = () => { URL.revokeObjectURL(url); toast('عکس باز نشد'); }; img.src = url; ev.target.value = ''; return;
  }
  if (ev.target.id !== 'file') return;
  const f = ev.target.files[0]; if (!f) return;
  if (f.size > 20 * 1024 * 1024) { toast('حجم فایل پشتیبان باید کمتر از ۲۰ مگابایت باشد'); ev.target.value = ''; return; }
  const rd = new FileReader();
  rd.onload = () => {
    try {
      const r = JSON.parse(rd.result);
      if (r && r.m4l7ki === 'enc') { encFile = r; passSheet('open'); return; }
      restoreData(r);
    } catch (e) { toast('فایل پشتیبان معتبر نیست'); }
  };
  rd.readAsText(f); ev.target.value = '';
});
document.addEventListener('input', ev => {
  if (ev.target.id === 'q') { UI.q = ev.target.value; const l = $('#ledlist'); if (l) l.innerHTML = ledgerList(); }
});
$('#form').addEventListener('submit', ev => { ev.preventDefault(); const i = $('#cmd'), v = i.value; i.value = ''; submit(v, false); });
$('#mic').addEventListener('click', listen);
let rz; window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(drawCharts, 150); });
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; if (UI.tab === 'set') render(); });
if ('speechSynthesis' in window) speechSynthesis.getVoices();

/* ---------- daily planner ---------- */
const dkey = d => { const x = new Date(d); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const todayKey = () => dkey(new Date());
const keyDate = k => new Date(k + 'T12:00:00');
const faDig = s => String(s).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]);
const P = { run: false, left: 1500, mode: 'work', t: null };
const MOODS = ['بد', 'کسل', 'معمولی', 'خوب', 'عالی'];

function parseTime(text) {
  const n = norm(text), t0 = String(text).replace(/[۰-۹]/g, c => c.charCodeAt(0) - 1776).replace(/[٠-٩]/g, c => c.charCodeAt(0) - 1632); let h = null, m = 0, viaWord = false;
  let x = n.match(/(\d{1,2})[:.](\d{2})/);
  if (x) { h = +x[1]; m = +x[2]; }
  else {
    x = n.match(/ساعت (\d{1,2})( و نیم)?/);
    if (x) { h = +x[1]; if (x[2]) m = 30; viaWord = true; }
    else {
      const t = n.split(' '), i = t.indexOf('ساعت');
      if (i >= 0 && Object.prototype.hasOwnProperty.call(NUM, t[i + 1]) && NUM[t[i + 1]] <= 24) { h = NUM[t[i + 1]]; if (t[i + 2] === 'و' && t[i + 3] === 'نیم') m = 30; viaWord = true; }
    }
  }
  if (h === null || h > 24 || m > 59) return { time: '', title: text.trim() };
  if (/عصر|شب|بعد از ظهر|بعدازظهر/.test(n) && h < 12) h += 12;
  if (h === 24) h = 0;
  let title = t0.replace(/\d{1,2}[:.]\d{2}/, '').replace(/ساعت (\d{1,2}|[^\s]+)( و نیم)?/, viaWord ? '' : '$&').replace(/(^| )(صبح|عصر|شب|ظهر|بعد از ظهر)( |$)/g, ' ').replace(/\s+/g, ' ').trim();
  return { time: String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0'), title: title || text.trim() };
}
function addTask(t) {
  D.plan.tasks.push({ id: uid(), title: t.title, time: t.time || '', dur: t.dur || 0, pri: t.pri || 2, date: t.date || (UI.pday || todayKey()), done: false });
}
function savePlan() { persist(); render(); }
const taskSort = (a, b) => (a.time || '99:99').localeCompare(b.time || '99:99');
function streakOf(h) {
  let s = 0; const d = new Date();
  if (!h.days[dkey(d)]) d.setDate(d.getDate() - 1);
  while (h.days[dkey(d)]) { s++; d.setDate(d.getDate() - 1); }
  return s;
}
function viewPlan(m) {
  const dk = UI.pday || todayKey(), isToday = dk === todayKey(), dobj = keyDate(dk);
  const tasks = D.plan.tasks.filter(t => t.date === dk).sort(taskSort);
  const done = tasks.filter(t => t.done).length, r = tasks.length ? done / tasks.length : 0;
  const over = isToday ? D.plan.tasks.filter(t => t.date < dk && !t.done) : [];
  const mood = D.plan.mood[dk];
  let h = head(m);
  if (isToday) h += heroToday(m, tasks);
  h += calCard();
  h += `<div class="card ${isToday ? '' : 'hero'}"><div class="line" style="justify-content:space-between"><button class="ib" data-a="pday" data-id="1" aria-label="روز بعد">›</button><div style="text-align:center"><div class="lbl">${isToday ? 'امروز' : 'روز انتخاب‌شده'}</div><b style="font-size:19px">${fmtFull(dobj)}</b></div><button class="ib" data-a="pday" data-id="-1" aria-label="روز قبل">‹</button></div>
    <div><div class="meter"><i style="width:${r * 100}%"></i></div><div class="meta" style="margin-top:6px"><span class="num">${fmt(done)} از ${fmt(tasks.length)} کار انجام شد</span>${!isToday ? '<button class="lnk" data-a="pday" data-id="0" style="background:none;border:0;color:var(--gold)">برو به امروز</button>' : ''}</div></div></div>`;
  if (over.length) h += `<div class="banner bad"><span><b class="num">${fmt(over.length)}</b> کار از روزهای قبل مونده</span><button class="btn sm" data-a="movover">انتقال به امروز</button></div>`;
  h += `<div class="card"><h2>برنامه‌ریزی هوشمند</h2><textarea id="ai-text" rows="3" placeholder="امروز چه کارهایی داری؟ مثلاً: جلسه ساعت ۱۰، تحویل پروژه، باشگاه، خرید"></textarea>
    <div class="line"><button class="btn" data-a="aiplan">برنامه‌ریزی هوشمند</button><button class="btn ghost" data-a="routine">از روال ثابت</button></div>
    <p class="hint">برنامه‌ریزی هوشمند اول از تو اجازه می‌گیره. روال ثابت رو توی تنظیمات عوض کن.</p></div>`;
  h += `<div class="card"><h2>کارهای روز</h2><form class="line" id="taskform" autocomplete="off"><input id="tin" placeholder="کار جدید، مثلاً: ساعت ۱۴ جلسه با علی"><button class="btn" type="submit">افزودن</button></form>`;
  if (!tasks.length) h += '<div class="empty">هنوز کاری برای این روز نیست.</div>';
  else h += '<ul>' + tasks.map(t => `<li class="task ${t.done ? 'done' : ''}"><button class="chk ${t.done ? 'on' : ''}" data-a="ptoggle" data-id="${t.id}" aria-label="انجام شد"></button><button class="item" data-a="pedit" data-id="${t.id}"><div class="main"><span class="note">${esc(t.title)}</span><span class="sub num">${t.time ? faDig(t.time) + (t.dur ? ' · ' + fmt(t.dur) + ' دقیقه' : '') : 'بدون ساعت'}</span></div><i class="pri p${t.pri || 2}"></i></button></li>`).join('') + '</ul>';
  h += '</div>';
  h += `<div class="card"><h2>تمرکز (پومودورو)</h2><div class="line" style="justify-content:space-between"><div><div class="lbl" id="pomo-l">تمرکز</div><div class="big num" id="pomo-t" style="font-size:38px">${mmss(P.left)}</div></div><div class="line"><button class="btn" data-a="pstart">${P.run ? 'توقف' : 'شروع'}</button><button class="btn ghost" data-a="preset">ریست</button></div></div></div>`;
  const days = []; for (let i = 6; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); days.push(d); }
  h += `<div class="card"><h2>عادت‌ها</h2>`;
  if (!D.plan.habits.length) h += '<div class="empty">یه عادت اضافه کن، مثلاً «آب خوردن» یا «مطالعه».</div>';
  D.plan.habits.forEach(hb => {
    h += `<div class="row"><div class="top"><span>${esc(hb.title)}</span><span class="num">رکورد ${fmt(streakOf(hb))} روز <button class="del" data-a="hdel" data-id="${hb.id}" aria-label="حذف عادت">×</button></span></div><div class="dots7">${days.map(d => `<button class="hd ${hb.days[dkey(d)] ? 'on' : ''}" data-a="hdot" data-id="${hb.id}" data-d="${dkey(d)}" aria-label="${fmtDay(d)}"></button>`).join('')}</div></div>`;
  });
  h += `<form class="line" id="habitform" autocomplete="off"><input id="hin" placeholder="عادت جدید"><button class="btn ghost" type="submit">افزودن</button></form></div>`;
  h += `<div class="card"><h2>حال امروز</h2><div class="chips">${MOODS.map((n, i) => `<button class="fchip ${mood === i + 1 ? 'on' : ''}" data-a="mood" data-id="${i + 1}">${n}</button>`).join('')}</div></div>`;
  h += listsCard() + carCard();
  h += `<div class="card"><h2>کارهای انجام‌شده در ۷ روز اخیر</h2><canvas id="c-plan"></canvas></div>`;
  return h;
}
const mmss = s => faDig(String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'));
function updPomo() {
  const t = $('#pomo-t'); if (t) t.textContent = mmss(P.left);
  const l = $('#pomo-l'); if (l) l.textContent = P.mode === 'work' ? 'تمرکز' : 'استراحت';
  const b = $('[data-a=pstart]'); if (b) b.textContent = P.run ? 'توقف' : 'شروع';
}
function beep() {
  try { const c = new (window.AudioContext || window.webkitAudioContext)(), o = c.createOscillator(), g = c.createGain(); o.frequency.value = 880; o.connect(g); g.connect(c.destination); g.gain.setValueAtTime(.2, c.currentTime); o.start(); o.stop(c.currentTime + .5); } catch (e) {}
  try { navigator.vibrate && navigator.vibrate([200, 100, 200]); } catch (e) {}
}
function pomoTick() {
  P.left = Math.max(0, Math.round((P.end - Date.now()) / 1000));
  if (P.left <= 0) {
    clearInterval(P.t); P.run = false; beep();
    P.mode = P.mode === 'work' ? 'rest' : 'work'; P.left = P.mode === 'work' ? 1500 : 300;
    toast(P.mode === 'rest' ? 'تمرکزت تموم شد. ۵ دقیقه استراحت.' : 'استراحت تموم شد.');
  }
  updPomo();
}
function drawPlanChart() {
  const cv = $('#c-plan'); if (!cv) return;
  const vals = [], labels = [], now = new Date();
  for (let i = 6; i >= 0; i--) { const d = new Date(now); d.setDate(d.getDate() - i); const k = dkey(d); vals.push(D.plan.tasks.filter(t => t.date === k && t.done).length); labels.push(jal(d).d.toLocaleString('fa-IR')); }
  drawBars(cv, vals, labels, 0);
}
async function aiPlan() {
  const txt = ($('#ai-text') || {}).value || '';
  if (!txt.trim()) { toast('اول بنویس امروز چه کارهایی داری'); return; }
  const btn = $('[data-a=aiplan]'); btn.disabled = true; btn.textContent = 'در حال برنامه‌ریزی…';
  try {
    const dk = UI.pday || todayKey();
    const have = D.plan.tasks.filter(t => t.date === dk).map(t => (t.time || '--') + ' ' + t.title).join('؛ ');
    const prompt = `تو برنامه‌ریز روزانهٔ فارسی‌زبان هستی. تاریخ: ${fmtFull(keyDate(dk))}.
خواسته‌ها و کارهای کاربر: ${txt}
کارهای ثبت‌شدهٔ همین روز: ${have || 'ندارد'}
یه برنامهٔ واقع‌بینانهٔ ساعت‌دار بساز: بین ۶ صبح و ۲۳، بدون هم‌پوشانی، با استراحت، غذا و ورزش اگه جا داشت، کارهای سخت‌تر صبح.
فقط یه آرایهٔ JSON برگردون و هیچ متن دیگه‌ای ننویس. هر عضو: {"title":"عنوان کوتاه فارسی","time":"HH:MM","dur":عدد دقیقه,"pri":1 یا 2 یا 3}. بین ۴ تا ۱۴ مورد.`;
    const ai = await requestM4AI(prompt, 'plan');
    let arr = [];
    if (ai) {
      const raw = ai.text || '', a = raw.indexOf('['), b = raw.lastIndexOf(']');
      if (a >= 0 && b > a) arr = JSON.parse(raw.slice(a, b + 1));
    } else arr = localPlanFallback(txt, dk);
    let n = 0;
    arr.slice(0,14).forEach(x => {
      if (x && typeof x.title === 'string' && /^([01]?\d|2[0-3]):[0-5]\d$/.test(x.time || '')) { addTask({ title: x.title.slice(0, 80), time: x.time.padStart(5, '0'), dur: Math.min(600, Math.max(0, +x.dur || 0)), pri: [1, 2, 3].includes(+x.pri) ? +x.pri : 2, date: dk }); n++; }
    });
    savePlan(); toast(n ? `${fmt(n)} کار ${ai ? 'با هوش مصنوعی' : 'با برنامه‌ریز داخلی'} اضافه شد` : 'برنامه‌ای ساخته نشد؛ کارها را با ویرگول جدا کن');
  } catch (e) {
    toast(e && e.code === 'not_granted' ? 'اجازه داده نشد' : 'برنامه‌ریزی انجام نشد، دوباره امتحان کن');
  } finally { const b = $('[data-a=aiplan]'); if (b) { b.disabled = false; b.textContent = 'برنامه‌ریزی هوشمند'; } }
}
function openTask(id) {
  const t = D.plan.tasks.find(x => x.id === id); if (!t) return;
  const sh = $('#sheet'); sh.hidden = false;
  sh.innerHTML = `<div class="panel" role="dialog" aria-label="ویرایش کار"><h2>ویرایش کار</h2>
    <div class="field"><label for="t-title">عنوان</label><input id="t-title" value="${esc(t.title)}"></div>
    <div class="line"><div class="field" style="flex:1"><label for="t-time">ساعت</label><input id="t-time" type="time" value="${t.time}"></div><div class="field" style="flex:1"><label for="t-dur">مدت (دقیقه)</label><input id="t-dur" inputmode="numeric" value="${t.dur || ''}"></div></div>
    <div class="line"><div class="field" style="flex:1"><label for="t-pri">اهمیت</label><select id="t-pri"><option value="1" ${t.pri === 1 ? 'selected' : ''}>کم</option><option value="2" ${(t.pri || 2) === 2 ? 'selected' : ''}>معمولی</option><option value="3" ${t.pri === 3 ? 'selected' : ''}>زیاد</option></select></div><div class="field" style="flex:1"><label for="t-date">روز</label><input id="t-date" type="date" value="${t.date}"></div></div>
    <div class="line"><button class="btn" data-a="tsave" data-id="${id}">ذخیره</button><button class="btn danger" data-a="tdel" data-id="${id}" id="tdel">حذف</button><button class="btn ghost" data-a="eclose">بستن</button></div></div>`;
}
document.addEventListener('click', ev => {
  const b = ev.target.closest('[data-a]'); if (!b) return;
  const a = b.dataset.a, id = b.dataset.id, pl = D.plan;
  if (a === 'pday') { const cur = keyDate(UI.pday || todayKey()); if (id === '0') UI.pday = null; else { cur.setDate(cur.getDate() + (+id)); UI.pday = dkey(cur) === todayKey() ? null : dkey(cur); } render(); }
  else if (a === 'ptoggle') { const t = pl.tasks.find(x => x.id === id); if (t) { t.done = !t.done; savePlan(); } }
  else if (a === 'pedit') openTask(id);
  else if (a === 'tsave') {
    const t = pl.tasks.find(x => x.id === id), title = $('#t-title').value.trim(); if (!t || !title) { toast('عنوان لازمه'); return; }
    t.title = title; t.time = $('#t-time').value || ''; t.dur = intOf($('#t-dur').value) || 0; t.pri = +$('#t-pri').value; t.date = $('#t-date').value || t.date;
    closeSheet(); savePlan(); toast('ذخیره شد');
  }
  else if (a === 'tdel') twoStep('tdel', b, 'مطمئنی؟', () => { pl.tasks = pl.tasks.filter(x => x.id !== id); closeSheet(); savePlan(); });
  else if (a === 'movover') { const tk = UI.pday || todayKey(); pl.tasks.forEach(t => { if (t.date < tk && !t.done) t.date = tk; }); savePlan(); }
  else if (a === 'routine') {
    const dk = UI.pday || todayKey(); let n = 0;
    pl.routine.forEach(([time, title]) => { if (!pl.tasks.some(t => t.date === dk && t.time === time && t.title === title)) { addTask({ title, time, dur: 0, pri: 2, date: dk }); n++; } });
    savePlan(); toast(n ? `${fmt(n)} کار از روال ثابت اضافه شد` : 'روال ثابت از قبل اضافه شده');
  }
  else if (a === 'aiplan') aiPlan();
  else if (a === 'pstart') { if (P.run) { clearInterval(P.t); P.run = false; } else { P.run = true; P.end = Date.now() + P.left * 1000; P.t = setInterval(pomoTick, 1000); } updPomo(); }
  else if (a === 'preset') { clearInterval(P.t); P.run = false; P.mode = 'work'; P.left = 1500; updPomo(); }
  else if (a === 'hdot') { const hb = pl.habits.find(x => x.id === id), k = b.dataset.d; if (hb) { if (hb.days[k]) delete hb.days[k]; else hb.days[k] = true; savePlan(); } }
  else if (a === 'hdel') twoStep('hdel' + id, b, '؟', () => { pl.habits = pl.habits.filter(x => x.id !== id); savePlan(); });
  else if (a === 'mood') { const k = UI.pday || todayKey(); pl.mood[k] = pl.mood[k] === +id ? 0 : +id; savePlan(); }
  else if (a === 'stoggle') { const s = (pl.shop || []).find(x => x.id === id); if (s) { s.done = !s.done; savePlan(); } }
  else if (a === 'sdel') { pl.shop = (pl.shop || []).filter(x => x.id !== id); savePlan(); }
  else if (a === 'sclear') { pl.shop = (pl.shop || []).filter(x => !x.done); savePlan(); }
  else if (a === 'saveroutine') {
    const rows = []; ($('#routine-text').value || '').split('\n').forEach(l => { const m = norm(l).match(/^(\d{1,2}):(\d{2})\s+(.+)$/); if (m && +m[1] < 24 && +m[2] < 60) rows.push([m[1].padStart(2, '0') + ':' + m[2], m[3].trim()]); });
    if (!rows.length) { toast('هر خط رو این‌جوری بنویس: ۰۷:۰۰ ورزش'); return; }
    pl.routine = rows; persist(); toast('روال ثابت ذخیره شد');
  }
});
document.addEventListener('submit', ev => {
  if (ev.target.id === 'taskform') { ev.preventDefault(); const i = $('#tin'), v = i.value.trim(); if (!v) return; const p = parseTime(v); addTask({ title: p.title, time: p.time }); savePlan(); }
  if (ev.target.id === 'habitform') { ev.preventDefault(); const i = $('#hin'), v = i.value.trim(); if (!v) return; D.plan.habits.push({ id: uid(), title: v, days: {} }); savePlan(); }
  if (ev.target.id === 'shopform') { ev.preventDefault(); const i = $('#shin'), v = i.value.trim(); if (!v) return; addShop(v); i.value = ''; }
});
function addShop(text, fromVoice) {
  text = String(text || '').trim(); if (!text) return;
  D.plan.shop = D.plan.shop || [];
  const it = { id: uid(), text: text.slice(0,160), done: false, ts: Date.now() };
  D.plan.shop.push(it); persist(); render();
  toast('به لیست خرید اضافه شد: ' + text, () => { D.plan.shop = (D.plan.shop||[]).filter(x => x.id !== it.id); persist(); render(); });
  if (fromVoice) speak(`${text} به لیست خرید اضافه شد`);
}
function shopFromText(text) {
  const t = norm(text).trim();
  let m = t.match(/^(?:به\s*)?(?:لیست\s*)?خرید(?:م)?\s*(?:اضافه\s*کن|بذار|ثبت\s*کن)\s*(.+)$/);
  if (m && m[1] && m[1].trim()) return m[1].trim();
  m = t.match(/^(.+?)\s*(?:رو|را)\s*(?:به\s*)?(?:لیست\s*)?خرید(?:م)?\s*(?:اضافه\s*کن|بذار)\s*$/);
  if (m && m[1] && m[1].trim()) return m[1].trim();
  return null;
}


function parseWhen(text) {
  let t = text, off = null;
  const rules = [[/(^|\s)پس[\s‌]?فردا(?=\s|$)/, 2], [/(^|\s)فردا(?=\s|$)/, 1], [/(^|\s)امروز(?=\s|$)/, 0]];
  for (const [re, o] of rules) if (re.test(t)) { off = o; t = t.replace(re, ' '); break; }
  const d = new Date(); if (off !== null) d.setDate(d.getDate() + off);
  return { date: off === null ? (UI.pday || todayKey()) : dkey(d), text: t.trim() };
}
function taskFromText(text) {
  const w = parseWhen(text), p = parseTime(w.text);
  const title = (p.title || '').replace(/\s+/g, ' ').trim() || text.trim();
  const t = { id: uid(), title, time: p.time, dur: 0, pri: 2, date: w.date, done: false };
  D.plan.tasks.push(t); persist(); render(); return t;
}
const greet = () => { const h = new Date().getHours(); return h < 5 ? 'شب بخیر' : h < 12 ? 'صبح بخیر' : h < 15 ? 'ظهر بخیر' : h < 20 ? 'عصر بخیر' : 'شب بخیر'; };
function nextTask(tasks) {
  const open = tasks.filter(t => !t.done); if (!open.length) return null;
  const now = new Date(), cur = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
  return open.find(t => t.time && t.time >= cur) || open.find(t => !t.time) || open[0];
}
function minutesTo(time) { if (!time) return null; const n = new Date(); return (+time.slice(0, 2)) * 60 + (+time.slice(3)) - (n.getHours() * 60 + n.getMinutes()); }
function heroToday(m, tasks) {
  const doneT = tasks.filter(t => t.done).length, hb = D.plan.habits, k = todayKey(), doneH = hb.filter(x => x.days[k]).length;
  const parts = []; if (tasks.length) parts.push(doneT / tasks.length); if (hb.length) parts.push(doneH / hb.length);
  const score = parts.length ? Math.round(parts.reduce((a, b) => a + b, 0) / parts.length * 100) : 0;
  const nx = nextTask(tasks), left = m.base - m.today;
  let nxt = '<div class="empty" style="padding:4px 0">برای امروز کاری نداری. از پایین یه چیزی بگو یا بنویس.</div>';
  if (nx) {
    const mt = minutesTo(nx.time);
    const when = nx.time ? (mt > 0 ? `${mt >= 60 ? fmt(Math.floor(mt / 60)) + ' ساعت و ' : ''}${fmt(mt % 60)} دقیقه دیگه` : mt > -30 ? 'الان' : 'گذشته') : 'بدون ساعت';
    nxt = `<div class="next"><div class="main"><span class="lbl">بعدی · ${when}</span><b>${esc(nx.title)}</b></div><div class="line" style="flex:none"><button class="btn sm" data-a="pfocus" data-id="${nx.id}">تمرکز</button><button class="btn ghost sm" data-a="ptoggle" data-id="${nx.id}">انجام شد</button></div></div>`;
  }
  return `<div class="card hero"><div class="line" style="flex-wrap:nowrap;gap:14px"><div class="ring" style="--p:${score}"><b class="num">${fmt(score)}٪</b></div><div class="main" style="flex:1;min-width:0"><div class="lbl">${greet()}</div><b style="font-size:22px">${esc(myName())}</b><div class="lbl">امتیاز امروز از کار و عادت</div></div></div>
    <div class="stats"><div class="stat"><span class="lbl">کارها</span><b class="num">${fmt(doneT)} از ${fmt(tasks.length)}</b></div><div class="stat"><span class="lbl">عادت‌ها</span><b class="num">${fmt(doneH)} از ${fmt(hb.length)}</b></div><button class="stat ${left < 0 ? 'bad' : 'good'}" data-a="tab" data-id="home" style="background:none;border:0;text-align:right;padding:0"><span class="lbl">پول امروز</span><b class="num">${fmt(Math.max(0, left))}</b></button></div>${nxt}</div>`;
}
async function reviewWeek() {
  const btn = $('[data-a=review]'); btn.disabled = true; btn.textContent = 'در حال تحلیل…';
  try {
    const keys = [], from = new Date(); from.setDate(from.getDate() - 6); from.setHours(0, 0, 0, 0);
    for (let i = 0; i < 7; i++) { const d = new Date(from); d.setDate(d.getDate() + i); keys.push(dkey(d)); }
    const ts = D.plan.tasks.filter(t => keys.includes(t.date)), dn = ts.filter(t => t.done).length;
    const habits = D.plan.habits.map(h => `${h.title}: ${keys.filter(k => h.days[k]).length} از ۷ روز`).join('؛ ') || 'عادتی ثبت نشده';
    const out = D.entries.filter(e => e.type === 'out' && e.ts >= from.getTime()), tot = out.reduce((s, e) => s + e.amt, 0), bc = {};
    out.forEach(e => { bc[catName(e.cat)] = (bc[catName(e.cat)] || 0) + e.amt; });
    const moods = keys.map(k => D.plan.mood[k]).filter(Boolean), mavg = moods.length ? (moods.reduce((a, b) => a + b, 0) / moods.length).toFixed(1) : 'ثبت نشده';
    const prompt = `تو مربی بهره‌وری و مدیریت پول شخصی هستی و فارسی خودمونی و محترمانه حرف می‌زنی.
داده‌های ۷ روز اخیر کاربر:
- کارها: ${ts.length} کار، ${dn} تا انجام شده
- عادت‌ها: ${habits}
- خرج: ${Math.round(tot)} تومان (${Object.entries(bc).map(([k, v]) => k + ' ' + Math.round(v)).join('، ') || 'بدون خرج'}). سقف روزانهٔ برنامه حدود ${Math.round(compute().base)} تومان.
- میانگین حال (۱ تا ۵): ${mavg}
خروجی: اول ۴ نکتهٔ کوتاه از چیزهایی که خوب یا بد بود، بعد ۳ پیشنهاد مشخص و عملی برای هفتهٔ بعد. بدون مارک‌داون، بدون ستاره و عنوان، هر مورد یک خط با خط‌تیره، حداکثر ۱۸۰ کلمه.`;
    const ai = await requestM4AI(prompt, 'review');
    const local = `- ${dn} مورد از ${ts.length} کار انجام شده است.
- ${fmt(tot)} تومان در ۷ روز اخیر خرج ثبت شده است.
- میانگین حال ثبت‌شده: ${mavg}.
- عادت‌های پیوسته را در برنامهٔ روزانه نگه دار.
- کارهای انجام‌نشده را به چند گام کوچک‌تر تقسیم کن.
- برای خرج‌های پرتکرار یک سقف روزانه مشخص کن.
- هر شب برنامهٔ فردا را کوتاه مرور کن.`;
    D.plan.review = { ts: Date.now(), text: String(ai ? ai.text : local).replace(/[*#`]/g, '').trim().slice(0,3000) };
    persist(); render();
  } catch (e) { toast(e && e.code === 'not_granted' ? 'اجازه داده نشد' : 'مرور انجام نشد، دوباره امتحان کن'); }
  finally { const b = $('[data-a=review]'); if (b) { b.disabled = false; b.textContent = 'مرور هوشمند هفته'; } }
}
document.addEventListener('click', ev => {
  const b = ev.target.closest('[data-a]'); if (!b) return;
  if (b.dataset.a === 'review') reviewWeek();
  else if (b.dataset.a === 'pfocus') { if (!P.run) { P.run = true; P.mode = 'work'; if (P.left <= 0) P.left = 1500; P.end = Date.now() + P.left * 1000; P.t = setInterval(pomoTick, 1000); } toast('تمرکز شروع شد: ' + ((D.plan.tasks.find(x => x.id === b.dataset.id) || {}).title || '')); updPomo(); }
  else if (b.dataset.a === 'ptoggle') { try { navigator.vibrate && navigator.vibrate(15); } catch (e) {} }
});


/* ---------- AI provider bridge: Claude artifact, secure server, local fallback ---------- */
async function requestM4AI(prompt, mode) {
  // Claude artifact runtime: preserve native consent flow when available.
  if (window.claude && typeof window.claude.use === 'function') {
    const sample = await window.claude.use('sample');
    if (sample) {
      const result = await sample(prompt, { cache: false });
      return { text: String(result && result.text || ''), provider: 'claude' };
    }
  }
  // Standalone deployment: server must hold provider credentials; never ship API keys here.
  try {
    const response = await fetch('/api/ai', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin', body: JSON.stringify({ mode, prompt })
    });
    if (response.ok) {
      const data = await response.json();
      if (data && typeof data.text === 'string' && data.text.trim()) return { text: data.text, provider: data.provider || 'server' };
    }
  } catch (_) { /* offline or no AI backend */ }
  return null;
}
function localPlanFallback(text, dayKey) {
  const chunks = String(text || '').split(/[،,؛;\n]+/).map(x => x.trim()).filter(Boolean).slice(0, 14);
  const out = []; let hour = 8, minute = 0;
  for (const raw of chunks) {
    const parsed = parseTimeTitle(raw);
    let time = parsed.time;
    if (!time) { time = String(hour).padStart(2,'0') + ':' + String(minute).padStart(2,'0'); hour += 1; if (hour > 22) break; }
    else { const [h,m] = time.split(':').map(Number); hour = h; minute = m; }
    const title = (parsed.title || raw).replace(/^(و|بعدش|سپس)\s*/, '').trim().slice(0,80);
    if (title) out.push({ title, time, dur: 45, pri: out.length < 2 ? 3 : 2, date: dayKey });
    minute += 45; if (minute >= 60) { hour += Math.floor(minute/60); minute %= 60; }
  }
  return out;
}

/* ---------- markets: gold, dollar, crypto ---------- */
const MK = [
  { id: 'usd', n: 'دلار آزاد', u: 'تومان', est: 0, grp: 'cur' },
  { id: 'eur', n: 'یورو', u: 'تومان', est: 0, grp: 'cur' },
  { id: 'aed', n: 'درهم امارات', u: 'تومان', est: 0, grp: 'cur' },
  { id: 'g18', n: 'طلای ۱۸ عیار', u: 'تومان / گرم', est: 0, grp: 'gold' },
  { id: 'silver', n: 'نقره', u: 'تومان / گرم', est: 0, grp: 'gold' },
  { id: 'sekee', n: 'سکه بهار آزادی', u: 'تومان', est: 0, grp: 'gold' },
  { id: 'btc', n: 'بیت‌کوین', u: 'دلار', est: 0, grp: 'crypto' },
  { id: 'eth', n: 'اتریوم', u: 'دلار', est: 0, grp: 'crypto' },
  { id: 'ton', n: 'تون‌کوین (تلگرام)', u: 'دلار', est: 0, grp: 'crypto' }
];
const MKGRP = { cur: 'ارزهای جهانی', gold: 'طلا و سکه', crypto: 'ارز دیجیتال' };
const MKEY = 'm4l7ki.mk';
const M = { vals: {}, hist: {}, prev: {}, updated: 0, status: 'idle', err: '' };
try { const r = JSON.parse(localStorage.getItem(MKEY) || 'null'); if (r && typeof r === 'object') { M.vals = Object.fromEntries(Object.entries(r.vals || {}).filter(([k,v]) => MK.some(x=>x.id===k) && v && Number.isFinite(+v.p) && +v.p>0 && Number.isFinite(+v.ts)).map(([k,v])=>[k,Object.assign({p:+v.p,ch:Number.isFinite(+v.ch)?+v.ch:null,ts:+v.ts},v.est?{est:1}:{})])); M.hist = Object.fromEntries(Object.entries(r.hist || {}).filter(([k,v])=>MK.some(x=>x.id===k)&&Array.isArray(v)).map(([k,v])=>[k,v.filter(n=>Number.isFinite(+n)&&+n>0).slice(-48).map(Number)])); M.updated = Number(r.updated)||0; } } catch (e) {}
function mkSave() { try { localStorage.setItem(MKEY, JSON.stringify({ vals: M.vals, hist: M.hist, updated: M.updated })); } catch (e) {} }
const NET_HOSTS = ['api.nobitex.ir', 'api.wallex.ir', 'api.gold-api.com', 'api.open-meteo.com', 'geocoding-api.open-meteo.com', 'akharinkhabar.ir', 'www.akharinkhabar.ir', 'news.google.com', 'www.isna.ir', 'www.mehrnews.com', 'www.irna.ir', 'www.khabaronline.ir', 'www.tabnak.ir', 'www.yjc.ir', 'open.er-api.com'];
function checkHost(url) {
  const parsed = new URL(url);
  const ok = NET_HOSTS.includes(parsed.hostname) || /^call\d+\.tgju\.org$/.test(parsed.hostname);
  if (parsed.protocol !== 'https:' || !ok) throw new Error('untrusted host');
  return parsed;
}
async function fetchJSON(url) {
  const parsed = checkHost(url);
  const ac = new AbortController(), to = setTimeout(() => ac.abort(), 9000);
  try {
    const r = await fetch(parsed.href, { signal: ac.signal, cache: 'no-store', credentials: 'omit', mode: 'cors' });
    if (!r.ok) throw new Error('http ' + r.status);
    const data = await r.json();
    if (!data || typeof data !== 'object') throw new Error('invalid response');
    return data;
  } finally { clearTimeout(to); }
}
async function fetchText(url) {
  const parsed = checkHost(url);
  const ac = new AbortController(), to = setTimeout(() => ac.abort(), 9000);
  try {
    const r = await fetch(parsed.href, { signal: ac.signal, cache: 'no-store', credentials: 'omit', mode: 'cors' });
    if (!r.ok) throw new Error('http ' + r.status);
    return await r.text();
  } finally { clearTimeout(to); }
}
const pnum = x => parseFloat(String(x).replace(/,/g, ''));
function mkSet(id, p, ch) {
  if (!isFinite(p) || p <= 0) return;
  M.prev[id] = (M.vals[id] || {}).p;
  M.vals[id] = { p, ch: isFinite(ch) ? ch : null, ts: Date.now() };
  const h = M.hist[id] || (M.hist[id] = []);
  if (h[h.length - 1] !== p) h.push(p);
  if (h.length > 48) h.shift();
}
async function refreshMarkets(manual) {
  if (M.status === 'loading') return;
  M.status = 'loading'; mkPaint();
  let got = 0, errs = [];
  const need = ['usd', 'eur', 'aed', 'g18', 'silver', 'sekee'];
  const haveAll = () => need.every(id => M.vals[id]);
  const MIRRORS = ['call5', 'call4', 'call3', 'call6', 'call1'];
  async function tgjuOnce(host) {
    const j = await fetchJSON(`https://${host}.tgju.org/ajax.json`);
    const tg = (key, id, div) => {
      try {
        const o = j[key]; if (!o) return false;
        const p = pnum(o.p) / (div || 1); if (!isFinite(p) || p <= 0) return false;
        const pct = pnum(o.dp), ch = isFinite(pct) ? (o.dt === 'low' ? -Math.abs(pct) : Math.abs(pct)) : null;
        mkSet(id, p, ch); got++; return true;
      } catch (e) { return false; }
    };
    if (!M.vals.usd) tg('price_dollar_rl', 'usd', 10);
    if (!M.vals.eur) tg('price_eur', 'eur', 10);
    if (!M.vals.aed) tg('price_aed', 'aed', 10);
    if (!M.vals.g18) tg('geram18', 'g18', 10) || tg('tgju_gold_irg18', 'g18', 10);
    if (!M.vals.silver) tg('silver_999', 'silver', 10);
    if (!M.vals.sekee) tg('sekee', 'sekee', 10);
  }
  // منبع اصلی: tgju (بازار آزاد ایران، به تومان). چون بعضی وقتا یه آدرس
  // مشخصش جواب نمی‌ده (فیلترینگ/اپراتور)، چندتا آدرس جایگزین رو پشت سر هم
  // امتحان می‌کنیم تا همه‌ی قیمت‌ها بیان یا آدرس‌ها تموم بشن.
  for (const host of MIRRORS) {
    if (haveAll()) break;
    try { await tgjuOnce(host); } catch (e) { errs.push('tgju-' + host); }
  }
  // یک درخواست کامل به نوبیتکس (بدون فیلتر) برای همه‌ی بازارها؛ هم کریپتو
  // (بیت‌کوین/اتریوم/بایننس‌کوین به دلار) و هم، اگه دلار هنوز نیومده، معادل
  // تتر به تومان به‌عنوان آخرین راه برای دلار.
  let nobitexStats = null;
  try {
    const j = await fetchJSON('https://api.nobitex.ir/market/stats');
    nobitexStats = j.stats || null;
  } catch (e) { errs.push('nobitex'); }
  if (nobitexStats) {
    ['btc', 'eth', 'ton'].forEach(id => { const s2 = nobitexStats[id + '-usdt']; if (s2) { mkSet(id, pnum(s2.latest), pnum(s2.dayChange)); got++; } });
    if (!M.vals.usd) {
      const s2 = nobitexStats['usdt-rls'] || nobitexStats['usdt-irr'];
      if (s2) { mkSet('usd', pnum(s2.latest) / 10, pnum(s2.dayChange)); got++; }
    }
  }
  if (!M.vals.btc || !M.vals.eth || !M.vals.ton || !M.vals.usd) {
    try {
      const j = await fetchJSON('https://api.wallex.ir/v1/markets'), sy = (j.result || {}).symbols || {};
      const g = k => sy[k] && sy[k].stats;
      [['btc', 'BTCUSDT'], ['eth', 'ETHUSDT'], ['ton', 'TONUSDT']].forEach(([id, k]) => { if (!M.vals[id] && g(k)) { mkSet(id, pnum(g(k).lastPrice), pnum(g(k)['24h_ch'])); got++; } });
      if (!M.vals.usd && g('USDTTMN')) { mkSet('usd', pnum(g('USDTTMN').lastPrice), pnum(g('USDTTMN')['24h_ch'])); got++; }
    } catch (e2) { errs.push('wallex'); }
  }
  if ((!M.vals.eur || !M.vals.aed) && M.vals.usd) {
    // tgju گاهی برای یورو/درهم جواب نمی‌ده؛ از نرخ جهانی لحظه‌ای روی دلاری که داریم حساب می‌کنیم (برچسب «تخمینی»)
    try {
      const j = await fetchJSON('https://open.er-api.com/v6/latest/USD'), r = j && j.rates;
      if (r) {
        if (!M.vals.eur && r.EUR) { mkSet('eur', M.vals.usd.p / r.EUR, null); M.vals.eur.est = 1; got++; }
        if (!M.vals.aed && r.AED) { mkSet('aed', M.vals.usd.p / r.AED, null); M.vals.aed.est = 1; got++; }
      }
    } catch (e) { errs.push('fx'); }
  }
  if (!M.vals.g18 && M.vals.usd) {
    // آخرین راه برای طلا: محاسبه از انس جهانی × دلار (برچسب «تخمینی»)
    try {
      const j = await fetchJSON('https://api.gold-api.com/price/XAU');
      const perGram = j && j.price ? pnum(j.price) / 31.1035 * M.vals.usd.p : null;
      if (perGram) { mkSet('g18', perGram * 0.75, null); M.vals.g18.est = 1; got++; }
    } catch (e) { errs.push('gold'); }
  }
  if (!M.vals.silver && M.vals.usd) {
    try {
      const j = await fetchJSON('https://api.gold-api.com/price/XAG');
      const perGram = j && j.price ? pnum(j.price) / 31.1035 * M.vals.usd.p : null;
      if (perGram) { mkSet('silver', perGram, null); M.vals.silver.est = 1; got++; }
    } catch (e) { errs.push('silver'); }
  }
  M.status = got ? 'ok' : 'err'; M.err = errs.join(', ');
  if (got) { M.updated = Date.now(); mkSave(); }
  mkPaint(true);
}
function fmtP(p, id) { if (id === 'wt_temp') return faDig(String(Math.round(p))) + '°'; return p >= 1000 ? Math.round(p).toLocaleString('fa-IR') : p.toLocaleString('fa-IR', { maximumFractionDigits: p >= 10 ? 2 : 4 }); }
function spark(id) {
  const h = M.hist[id] || []; if (h.length < 2) return '<svg class="spark" viewBox="0 0 90 28"></svg>';
  const lo = Math.min(...h), hi = Math.max(...h), rg = hi - lo || 1;
  const pts = h.map((v, i) => `${(i / (h.length - 1) * 88 + 1).toFixed(1)},${(26 - (v - lo) / rg * 24).toFixed(1)}`).join(' ');
  const up = h[h.length - 1] >= h[0];
  return `<svg class="spark" viewBox="0 0 90 28" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="${up ? 'var(--good)' : 'var(--bad)'}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
}
function chipCh(ch) { if (ch === null || ch === undefined) return '<span class="chg">—</span>'; const up = ch >= 0; return `<span class="chg ${up ? 'up' : 'dn'} num">${up ? '▲' : '▼'} ${Math.abs(ch).toLocaleString('fa-IR', { maximumFractionDigits: 2 })}٪</span>`; }
function mkItems() {
  const a = MK.filter(m => M.vals[m.id]).map(m => ({ ...m, ...M.vals[m.id] }));
  (D.settings.manual || []).forEach(x => a.push({ id: x.id, n: x.n, u: 'تومان', p: x.p, ch: null, manual: 1 }));
  return a;
}
function tickerHtml() {
  const it = mkItems(); if (!it.length) return ''; if (M.updated && Date.now()-M.updated>5*60*1000) return '';
  const one = it.map(x => `<span class="tk"><b>${esc(x.n)}</b> <span class="num">${fmtP(x.p, x.id)}</span> ${chipCh(x.ch)}</span>`).join('');
  return `<div class="ticker" aria-label="قیمت‌ها"><div class="track">${one}${one}</div></div>`;
}
function tileHtml(x) {
  return `<div class="tile"><div class="tl"><span class="lbl">${esc(x.n)}${x.est ? ' <i class="tag">تخمینی</i>' : ''}${x.manual ? ' <i class="tag">دستی</i>' : ''}</span>${chipCh(x.ch)}</div><div class="tp"><b class="num" data-cu="${x.id}" data-v="${x.p}">${fmtP(x.p, x.id)}</b><small>${x.u}</small></div>${x.manual ? `<button class="del" data-a="mdel" data-id="${x.id}" aria-label="حذف">×</button>` : spark(x.id)}</div>`;
}
function mkStatus() {
  const t = M.updated ? `آخرین بروزرسانی ${faDig(String(new Date(M.updated).getHours()).padStart(2, '0') + ':' + String(new Date(M.updated).getMinutes()).padStart(2, '0'))}` : 'هنوز قیمتی گرفته نشده';
  if (M.status === 'loading') return `<span class="pulse-dot"></span> در حال دریافت قیمت‌ها…`;
  if (M.status === 'err' || (M.updated && Date.now() - M.updated > 5 * 60 * 1000)) return `اتصال به منبع قیمت برقرار نشد یا داده تازه نیست. ${M.updated ? 'مقادیر زیر قدیمی‌اند و قیمت لحظه‌ای نیستند. ' : ''}${t}`;
  return t;
}
function mkGroup(it, g) { return it.filter(x => x.grp === g); }
function viewMarket(m) {
  const it = mkItems();
  const manual = it.filter(x => x.manual);
  let h = head(m) + tickerHtml();
  h += `<div class="card"><div class="line" style="justify-content:space-between"><h2 style="margin:0">قیمت لحظه‌ای</h2><button class="btn sm" data-a="mkrefresh">بروزرسانی</button></div><div class="meta"><span id="mk-st">${mkStatus()}</span></div>`;
  let any = false;
  ['cur', 'gold', 'crypto'].forEach((g, gi) => {
    const items = mkGroup(it, g); if (!items.length) return; any = true;
    h += `<h3 class="sub-h" style="--i:${gi}">${MKGRP[g]}</h3><div class="tiles">${items.map(tileHtml).join('')}</div>`;
  });
  if (manual.length) { any = true; h += `<h3 class="sub-h">دستی</h3><div class="tiles">${manual.map(tileHtml).join('')}</div>`; }
  if (!any) h += '<div class="empty">قیمتی نیست. «بروزرسانی» رو بزن. اگه باز هم نیومد، اینترنت یا فیلتر مانع می‌شه.</div>';
  h += `<p class="hint">دلار، یورو، درهم، طلای ۱۸، نقره و سکهٔ بهار آزادی از بازار آزاد ایران (tgju) گرفته می‌شن و بیت‌کوین/اتریوم/تون‌کوین از نوبیتکس. اگه هیچ‌کدوم از آدرس‌های tgju جواب ندن، طلا و نقره از روی قیمت جهانی تخمین زده می‌شن (برچسب «تخمینی»). موارد دیگه رو از پایین دستی ثبت کن.</p></div>`;
  h += `<div class="card"><h2>ثبت دستی قیمت</h2><form class="line" id="mform" autocomplete="off"><input id="mn" placeholder="اسم، مثلاً سکه امامی" style="flex:2"><input id="mp" inputmode="numeric" placeholder="قیمت (تومان)" style="flex:1.4"><button class="btn ghost" type="submit">افزودن</button></form></div>`;
  return h;
}
function widgetMarket() {
  const it = mkItems(), pick = id => it.find(x => x.id === id);
  const show = ['usd', 'eur', 'g18', 'silver', 'btc', 'eth'].map(pick).filter(Boolean);
  return `<div class="card"><div class="line" style="justify-content:space-between"><h2 style="margin:0">بازار</h2><button class="lnk" data-a="tab" data-id="market" style="background:none;border:0;color:var(--gold)">همه</button></div>${show.length ? `<div class="tiles">${show.map(tileHtml).join('')}</div>` : '<div class="empty">قیمتی نیست. توی تب بازار بروزرسانی کن.</div>'}</div>`;
}
const cuTimers = new Map();
function countUps() {
  document.querySelectorAll('[data-cu]').forEach(el => {
    const id = el.dataset.cu, to = +el.dataset.v, from = M.prev[id];
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !isFinite(from) || from === to || from === undefined) return;
    const tile = el.closest('.tile'); if (tile) { tile.classList.remove('bump'); void tile.offsetWidth; tile.classList.add('bump'); }
    const t0 = performance.now(); cancelAnimationFrame(cuTimers.get(el));
    const step = now => { const k = Math.min(1, (now - t0) / 700), e = 1 - Math.pow(1 - k, 3); el.textContent = fmtP(from + (to - from) * e, id); if (k < 1) cuTimers.set(el, requestAnimationFrame(step)); };
    requestAnimationFrame(step);
  });
  M.prev = {};
}
function mkPaint(done) {
  const st = $('#mk-st'); if (st) st.innerHTML = mkStatus();
  if (done && ['dash', 'market'].includes(UI.tab) && $('#sheet').hidden) { render(); countUps(); }
}
let mkTimer = null;
function mkAuto() { clearInterval(mkTimer); mkTimer = setInterval(() => { if (!document.hidden && ['dash', 'market'].includes(UI.tab)) refreshMarkets(); }, 60000); }
document.addEventListener('click', ev => {
  const b = ev.target.closest('[data-a]'); if (!b) return;
  if (b.dataset.a === 'mkrefresh') refreshMarkets(true);
  else if (b.dataset.a === 'mdel') { D.settings.manual = (D.settings.manual || []).filter(x => x.id !== b.dataset.id); persist(); render(); }
});
document.addEventListener('submit', ev => {
  if (ev.target.id !== 'mform') return; ev.preventDefault();
  const n = $('#mn').value.trim(), p = intOf($('#mp').value);
  if (!n || !(p > 0)) { toast('اسم و قیمت رو درست وارد کن'); return; }
  (D.settings.manual = D.settings.manual || []).push({ id: 'm' + uid(), n, p }); persist(); render();
});

/* ---------- weather (آب‌وهوا) ---------- */
const WT = { temp: null, code: null, hum: null, wind: null, tmax: null, tmin: null, updated: 0, status: 'idle', err: '' };
const WTKEY = 'm4l7ki.wt';
try { const r = JSON.parse(localStorage.getItem(WTKEY) || 'null'); if (r && typeof r === 'object' && Number.isFinite(+r.updated) && +r.updated > 0) Object.assign(WT, { temp: +r.temp, code: +r.code, hum: +r.hum, wind: +r.wind, tmax: +r.tmax, tmin: +r.tmin, updated: +r.updated }); } catch (e) {}
function wtSave() { try { localStorage.setItem(WTKEY, JSON.stringify({ temp: WT.temp, code: WT.code, hum: WT.hum, wind: WT.wind, tmax: WT.tmax, tmin: WT.tmin, updated: WT.updated })); } catch (e) {} }
const WMO = {
  0: ['آسمان صاف', '☀️'], 1: ['کمی ابری', '🌤'], 2: ['نیمه ابری', '⛅'], 3: ['ابری', '☁️'],
  45: ['مه', '🌫'], 48: ['مه یخی', '🌫'],
  51: ['نم‌نم باران', '🌦'], 53: ['باران ملایم', '🌦'], 55: ['باران', '🌧'],
  56: ['باران یخی سبک', '🌧'], 57: ['باران یخی', '🌧'],
  61: ['باران سبک', '🌧'], 63: ['باران', '🌧'], 65: ['باران شدید', '🌧'],
  66: ['باران یخ‌زده سبک', '🌧'], 67: ['باران یخ‌زده شدید', '🌧'],
  71: ['برف سبک', '🌨'], 73: ['برف', '❄️'], 75: ['برف شدید', '❄️'], 77: ['دانه‌برف', '❄️'],
  80: ['رگبار سبک', '🌦'], 81: ['رگبار', '🌧'], 82: ['رگبار شدید', '⛈'],
  85: ['رگبار برف سبک', '🌨'], 86: ['رگبار برف شدید', '❄️'],
  95: ['رعدوبرق', '⛈'], 96: ['رعدوبرق با تگرگ', '⛈'], 99: ['رعدوبرق شدید با تگرگ', '⛈']
};
function wmoInfo(c) { return WMO[c] || ['—', '🌡']; }
async function refreshWeather(manual) {
  if (WT.status === 'loading') return;
  WT.status = 'loading'; wtPaint();
  const c = D.settings.city || DEF.city;
  try {
    const j = await fetchJSON(`https://api.open-meteo.com/v1/forecast?latitude=${c.lat}&longitude=${c.lon}&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min&timezone=auto`);
    const cur = j.current || {}, d = j.daily || {};
    const nt = pnum(cur.temperature_2m);
    if (isFinite(nt)) M.prev['wt_temp'] = isFinite(WT.temp) ? WT.temp : undefined;
    WT.temp = nt; WT.code = pnum(cur.weather_code); WT.hum = pnum(cur.relative_humidity_2m); WT.wind = pnum(cur.wind_speed_10m);
    WT.tmax = Array.isArray(d.temperature_2m_max) ? pnum(d.temperature_2m_max[0]) : null;
    WT.tmin = Array.isArray(d.temperature_2m_min) ? pnum(d.temperature_2m_min[0]) : null;
    WT.status = 'ok'; WT.err = ''; WT.updated = Date.now(); wtSave();
  } catch (e) { WT.status = 'err'; WT.err = String(e && e.message || e); if (manual) toast('هواشناسی دریافت نشد؛ اینترنت رو چک کن'); }
  wtPaint(true);
}
function wtPaint(done) { if (done && ['dash', 'set'].includes(UI.tab) && $('#sheet').hidden) { render(); countUps(); } }
function widgetWeather() {
  const c = D.settings.city || DEF.city;
  if (!WT.updated) return `<div class="card"><div class="line" style="justify-content:space-between"><h2 style="margin:0">هوا · ${esc(c.name)}</h2><button class="lnk" data-a="wtrefresh" style="background:none;border:0;color:var(--gold)">دریافت</button></div><div class="empty">${WT.status === 'loading' ? 'در حال دریافت…' : 'هنوز آب‌وهوایی گرفته نشده'}</div></div>`;
  const [txt, emo] = wmoInfo(WT.code);
  return `<div class="card"><div class="line" style="justify-content:space-between"><h2 style="margin:0">هوا · ${esc(c.name)}</h2><button class="ib" style="width:34px;height:34px" data-a="wtrefresh" aria-label="بروزرسانی">⟳</button></div>
  <div class="line" style="align-items:center;gap:14px"><span class="wt-ico" style="font-size:40px">${emo}</span><div><b class="num" data-cu="wt_temp" data-v="${WT.temp}" style="font-size:30px">${faDig(String(Math.round(WT.temp)))}°</b><div class="lbl">${esc(txt)}</div></div></div>
  <div class="stats"><div class="stat"><span class="lbl">بیشینه/کمینه</span><b class="num">${faDig(String(Math.round(WT.tmax)))}°/${faDig(String(Math.round(WT.tmin)))}°</b></div><div class="stat"><span class="lbl">رطوبت</span><b class="num">${faDig(String(Math.round(WT.hum)))}٪</b></div><div class="stat"><span class="lbl">باد</span><b class="num">${faDig(String(Math.round(WT.wind)))} کیلومتر/ساعت</b></div></div></div>`;
}
let wtTimer = null;
function wtAuto() { clearInterval(wtTimer); wtTimer = setInterval(() => { if (!document.hidden) refreshWeather(); }, 20 * 60000); }

/* ---------- news (اخبار) ---------- */
const NW = { items: [], updated: 0, status: 'idle' };
const NWKEY = 'm4l7ki.nw';
try { const r = JSON.parse(localStorage.getItem(NWKEY) || 'null'); if (r && Array.isArray(r.items)) { NW.items = r.items.map(x => cleanNews(x)).filter(Boolean).slice(0, 8); NW.updated = Number(r.updated) || 0; } } catch (e) {}
function nwSave() { try { localStorage.setItem(NWKEY, JSON.stringify({ items: NW.items, updated: NW.updated })); } catch (e) {} }
async function refreshNews(manual) {
  if (NW.status === 'loading') return;
  NW.status = 'loading'; nwPaint();
  const paths = [
    // سایت‌های داخلی ایران اول، چون از داخل ایران معمولاً بدون فیلتر در دسترسن
    'https://www.isna.ir/rss', 'https://www.mehrnews.com/rss', 'https://www.irna.ir/rss',
    'https://www.khabaronline.ir/rss', 'https://www.tabnak.ir/fa/rss/allnews', 'https://www.yjc.ir/fa/rss/allnews',
    'https://akharinkhabar.ir/feed/', 'https://akharinkhabar.ir/feed', 'https://akharinkhabar.ir/rss',
    'https://akharinkhabar.ir/?feed=rss2', 'https://www.akharinkhabar.ir/feed/', 'https://www.akharinkhabar.ir/feed',
    // گوگل‌نیوز به‌عنوان آخرین راه؛ ممکنه از داخل ایران فیلتر باشه
    'https://news.google.com/rss?hl=fa&gl=IR&ceid=IR:fa',
    'https://news.google.com/rss/headlines/section/topic/NATION?hl=fa&gl=IR&ceid=IR:fa'
  ];
  const hasFa = t => /[\u0600-\u06FF]/.test(t);
  let items = [];
  for (const u of paths) {
    try {
      const xml = await fetchText(u);
      const doc = new DOMParser().parseFromString(xml, 'text/xml');
      if (doc.querySelector('parsererror')) continue;
      let got2 = Array.from(doc.querySelectorAll('item, entry')).slice(0, 8).map(newsFromXml).filter(Boolean);
      if (u.includes('news.google.com')) got2.forEach(n => { n.t = n.t.replace(/\s-\s[^-]+$/, '').trim(); n.d = ''; });
      got2 = got2.filter(n => hasFa(n.t)).slice(0, 6); // فقط تیتر فارسی؛ اگه فید انگلیسی بود رد می‌شه
      if (got2.length) { items = got2; break; }
    } catch (e) {}
  }
  if (items.length) { NW.items = items; NW.updated = Date.now(); NW.status = 'ok'; nwSave(); }
  else { NW.status = 'err'; if (manual) toast('اخبار دریافت نشد؛ اینترنت رو چک کن'); }
  nwPaint(true);
}
function nwPaint(done) { if (done && UI.tab === 'dash' && $('#sheet').hidden) { render(); } }
function widgetNews() {
  return `<div class="card"><div class="line" style="justify-content:space-between"><h2 style="margin:0">اخبار</h2><button class="ib" style="width:34px;height:34px" data-a="nwrefresh" aria-label="بروزرسانی">⟳</button></div>${NW.items.length ? `<ul class="newslist">${NW.items.map((t, i) => `<li style="--i:${i}"><button class="item nitem" data-a="news" data-i="${i}"><span>${esc(t.t)}</span><em>‹</em></button></li>`).join('')}</ul>` : `<div class="empty">${NW.status === 'loading' ? 'در حال دریافت…' : 'خبری نیست. بروزرسانی رو بزن.'}</div>`}</div>`;
}
let nwTimer = null;
function nwAuto() { clearInterval(nwTimer); nwTimer = setInterval(() => { if (!document.hidden) refreshNews(); }, 30 * 60000); }

document.addEventListener('click', ev => {
  const b = ev.target.closest('[data-a]'); if (!b) return;
  const a = b.dataset.a;
  if (a === 'wtrefresh') refreshWeather(true);
  else if (a === 'nwrefresh') refreshNews(true);
  else if (a === 'citysearch') {
    const q = ($('#citysearch') || {}).value; const qq = (q || '').trim();
    if (!qq) { toast('اسم شهر رو بنویس'); return; }
    toast('در حال جستجو…');
    fetchJSON(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(qq)}&count=5&language=fa&format=json`).then(j => {
      const res = Array.isArray(j.results) ? j.results : [];
      const el = $('#cityresults'); if (!el) return;
      el.innerHTML = res.length ? res.map(r => `<button class="fchip" data-a="citypick" data-name="${esc(r.name)}" data-lat="${r.latitude}" data-lon="${r.longitude}">${esc(r.name)}${r.admin1 ? '، ' + esc(r.admin1) : ''}</button>`).join('') : '<p class="hint">چیزی پیدا نشد</p>';
    }).catch(() => toast('جستجو انجام نشد؛ اینترنت رو چک کن'));
  }
  else if (a === 'citypick') {
    D.settings.city = { name: b.dataset.name, lat: +b.dataset.lat, lon: +b.dataset.lon }; persist(); toast('شهر ذخیره شد'); render(); refreshWeather();
  }
});

/* ---------- notifications + daily brief ---------- */
// توی اپ اندرویدی بسته‌شده، window.Notification معمولاً اصلاً وجود نداره؛
// برای همین از پلاگین بومی LocalNotifications استفاده می‌کنیم و فقط توی
// مرورگر معمولی (برای تست) به Notification وب برمی‌گردیم.
function lnPlug() { return window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.LocalNotifications; }
function lnId(tag) { let h = 0; const s = String(tag || ''); for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return (Math.abs(h) % 2147483000) || 1; }
const notifSupported = () => isNativeApp() ? true : ('Notification' in window);
const canNotify = () => { const s = D.settings.notif || {}; if (!s.on) return false; return isNativeApp() ? !!lnPlug() : ('Notification' in window && Notification.permission === 'granted'); };
async function showNotif(title, body, tag) {
  try {
    const plug = lnPlug();
    if (plug) { await plug.schedule({ notifications: [{ id: lnId(tag || title), title, body, schedule: { at: new Date(Date.now() + 300) } }] }); return; }
    const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : null;
    const opt = { body, tag, icon: 'icon-192.png', badge: 'icon-192.png', dir: 'rtl', lang: 'fa', vibrate: [120, 60, 120] };
    if (reg) await reg.showNotification(title, opt); else new Notification(title, opt);
  } catch (e) {}
}
function briefData() {
  const m = compute(), tk = todayKey(), ts = D.plan.tasks.filter(t => t.date === tk).sort(taskSort), nx = nextTask(ts);
  return { name: myName(), n: ts.filter(t => !t.done).length, first: nx ? nx.title : '', time: nx ? nx.time : '', left: Math.max(0, Math.round(m.base - m.today)) };
}
function briefText(d) {
  return `${d.n ? faDig(d.n) + ' کار برای امروز داری' + (d.first ? '، اولیش: ' + d.first + (d.time ? ' ساعت ' + faDig(d.time) : '') : '') : 'امروز کاری ثبت نشده'}. سقف خرج امروز ${fmt(d.left)} تومان.`;
}
let snapT = null;
function snapBrief() {
  clearTimeout(snapT);
  snapT = setTimeout(async () => {
    try {
      if (!('caches' in window)) return;
      const c = await caches.open('m4l7ki-data'), s = D.settings.notif || {};
      await c.put(new URL('brief.json', location.href), new Response(JSON.stringify({ ...briefData(), on: !!s.on, brief: s.brief || '08:00', date: todayKey(), shown: s.lastBrief === todayKey() })));
    } catch (e) {}
  }, 1500);
}
async function enableNotif() {
  const plug = lnPlug();
  if (plug) {
    let perm; try { perm = await plug.requestPermissions(); } catch (e) { perm = { display: 'denied' }; }
    if (perm.display !== 'granted') { toast('اجازهٔ اعلان داده نشد. از تنظیمات گوشی برای m4l7ki فعالش کن.'); return; }
    try { await plug.createChannel({ id: 'm4l7ki', name: 'm4l7ki', importance: 4 }); } catch (e) {}
  } else if ('Notification' in window) {
    let r; try { r = await Notification.requestPermission(); } catch (e) { r = 'denied'; }
    if (r !== 'granted') { toast('اجازهٔ اعلان داده نشد. از تنظیمات مرورگر فعالش کن.'); return; }
  } else { toast('این دستگاه/مرورگر اعلان رو پشتیبانی نمی‌کنه'); return; }
  D.settings.notif = { on: true, brief: '08:00', taskMin: 10, lastBrief: '', fired: {}, ...(D.settings.notif || {}), on: true };
  persist();
  if (!plug) { try { const reg = await navigator.serviceWorker.ready; if (reg.periodicSync) await reg.periodicSync.register('m4l7ki-brief', { minInterval: 12 * 3600 * 1000 }); } catch (e) {} }
  showNotif('m4l7ki', 'اعلان‌ها فعال شد.', 'hello'); render(); snapBrief();
}
let syncT = null;
function syncNative() {
  if (!isNativeApp() || !lnPlug()) return;
  clearTimeout(syncT);
  syncT = setTimeout(async () => {
    try {
      const plug = lnPlug(), s = D.settings.notif || {};
      const pend = await plug.getPending();
      if (pend.notifications.length) await plug.cancel({ notifications: pend.notifications.map(n => ({ id: n.id })) });
      if (!s.on) return;
      const now = Date.now(), list = [], early = s.taskMin || 10;
      D.plan.tasks.filter(t => !t.done && t.time).forEach(t => {
        const due = new Date(t.date + 'T' + t.time + ':00').getTime();
        if (due <= now) return;
        const at = due - early * 60000 > now ? due - early * 60000 : due;
        list.push({ id: lnId('t' + t.id), title: 'یادآوری: ' + t.title, body: 'ساعت ' + faDig(t.time), at });
      });
      for (let i = 0; i < 7; i++) {
        const d = new Date(); d.setDate(d.getDate() + i);
        const at = new Date(dkey(d) + 'T' + (s.brief || '08:00') + ':00').getTime();
        if (at > now) list.push({ id: lnId('brief' + dkey(d)), title: 'm4l7ki', body: 'برنامه امروزت رو ببین.', at });
      }
      activeBills().forEach(({ b, due }) => {
        const d = due.date, at = new Date(dkey(d) + 'T09:00:00').getTime();
        if (at > now) list.push({ id: lnId('bill' + b.id), title: 'سررسید: ' + b.title, body: fmt(b.amt) + ' تومان', at });
      });
      list.sort((x, y) => x.at - y.at);
      if (list.length) await plug.schedule({ notifications: list.slice(0, 60).map(n => ({ id: n.id, title: n.title, body: n.body, schedule: { at: new Date(n.at), allowWhileIdle: true } })) });
    } catch (e) {}
  }, 800);
}
setTimeout(syncNative, 2500);
function checkNotifs() {
  if (isNativeApp() || !canNotify()) return;
  const s = D.settings.notif, now = new Date(), cur = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0'), tk = todayKey();
  if (s.lastBrief !== tk && cur >= (s.brief || '08:00')) { s.lastBrief = tk; persist(); showNotif(`${greet()} ${D.settings.name || ''}`.trim(), briefText(briefData()), 'brief'); }
  s.fired = s.fired || {};
  D.plan.tasks.filter(t => t.date === tk && !t.done && t.time).forEach(t => {
    const mt = minutesTo(t.time);
    if (mt !== null && mt <= (s.taskMin || 10) && mt >= 0 && s.fired[t.id] !== tk) { s.fired[t.id] = tk; persist(); showNotif('یادآوری: ' + t.title, mt ? `${fmt(mt)} دقیقهٔ دیگه، ساعت ${faDig(t.time)}` : 'الان وقتشه', 't' + t.id); }
  });
}
setInterval(checkNotifs, 30000);
document.addEventListener('click', ev => {
  const b = ev.target.closest('[data-a]'); if (!b) return;
  if (b.dataset.a === 'notifon') enableNotif();
  else if (b.dataset.a === 'notifoff') { (D.settings.notif = D.settings.notif || {}).on = false; persist(); syncNative(); render(); }
  else if (b.dataset.a === 'tgsave') {
    const t = $('#tgtoken').value.trim(), c = $('#tgchat').value.trim();
    if (!t) { toast('توکن ربات رو وارد کن'); return; }
    if (c === PUBLIC_CHAT) { toast('این گروه عمومیه؛ تراکنش‌ها اونجا فرستاده نمی‌شن'); return; }
    D.settings.tg = { token: t.slice(0,120), chat: c.slice(0,40), on: !!c }; persist(); render(); if (c) toast('ذخیره و قفل شد'); else tgFindChat();
  }
  else if (b.dataset.a === 'tgtoggle') { D.settings.tg.on = b.checked; persist(); render(); if (b.checked) tgFlush(); }
  else if (b.dataset.a === 'tgjoin') tgConnect($('#tgcode').value);
  else if (b.dataset.a === 'tgchg') {
    const c = norm($('#tgnew').value).replace(/\s/g, '');
    if (!/^-\d{6,20}$/.test(c)) toast('آیدی گروه با - شروع می‌شه');
    else if (c === PUBLIC_CHAT) toast('این گروه عمومیه؛ انتخابش نکن');
    else tgUseChat(c);
  }
  else if (b.dataset.a === 'tgtest') {
    const s = D.settings.tg;
    if (!s.token || !s.chat) { toast('اول توکن و آیدی چت رو وارد و ذخیره کن'); }
    else { toast('در حال ارسال…'); tgErr = ''; tgSendRaw(s.token, s.chat, '✅ تست اتصال m4l7ki').then(ok => { toast(ok ? 'ارسال شد، گروه رو چک کن ✅' : tgWhy()); if (ok) tgFlush(); }).catch(() => toast('به تلگرام وصل نشد؛ فیلترشکن رو روشن کن')); }
  }
  else if (b.dataset.a === 'notifsave') { const s = D.settings.notif || (D.settings.notif = {}); s.brief = $('#nbrief').value || '08:00'; s.taskMin = Math.min(120, Math.max(1, intOf($('#nmin').value) || 10)); persist(); toast('ذخیره شد'); }
  else if (b.dataset.a === 'notiftest') showNotif('m4l7ki', briefText(briefData()), 'test');
});


/* ---------- dashboard widgets ---------- */
const WIDGETS = { today: 'امروز و کار بعدی', shop: 'لیست خرید', market: 'بازار', weather: 'هوا', news: 'اخبار', money: 'پول', habits: 'عادت‌ها', pomo: 'تمرکز', mood: 'حال امروز', quick: 'ثبت سریع', due: 'سررسیدها', goals: 'هدف پس‌انداز', count: 'روزشمار', night: 'مرور شبانه' };
const WDEF = [['today', 1], ['quick', 1], ['due', 1], ['goals', 1], ['count', 1], ['night', 1], ['shop', 1], ['market', 1], ['weather', 1], ['news', 1], ['money', 1], ['habits', 1], ['pomo', 1], ['mood', 0]];
function widgetList() {
  const w = Array.isArray(D.settings.widgets) ? D.settings.widgets : WDEF, known = Object.keys(WIDGETS);
  const out = w.filter(x => known.includes(x[0])).map(x => [x[0], x[1] ? 1 : 0]);
  known.forEach(k => { if (!out.some(x => x[0] === k)) { if (['quick', 'due', 'goals', 'count', 'night'].includes(k)) out.splice(Math.min(1, out.length), 0, [k, 1]); else out.push([k, 0]); } });
  return out;
}
function widgetMoney(m) {
  const left = m.base - m.today, r = m.base > 0 ? m.today / m.base : (m.today > 0 ? 1 : 0);
  return `<div class="card"><div class="line" style="justify-content:space-between"><h2 style="margin:0">پول</h2><button class="lnk" data-a="tab" data-id="home" style="background:none;border:0;color:var(--gold)">جزئیات</button></div>
    <div class="stats"><div class="stat"><span class="lbl">باقی‌مانده</span><b class="num">${fmt(m.balance)}</b></div><div class="stat ${left < 0 ? 'bad' : 'good'}"><span class="lbl">سقف امروز</span><b class="num">${fmt(Math.max(0, left))}</b></div><div class="stat"><span class="lbl">تا واریز</span><b class="num">${fmt(D.settings.income ? m.c.left : 0)} روز</b></div></div>
    <div class="meter ${meterCls(r)}"><i style="width:${Math.min(100, r * 100)}%"></i></div></div>`;
}
function widgetShop() {
  const items = (D.plan.shop || []).slice().sort((a,b) => (a.done - b.done) || (a.ts - b.ts));
  const open = items.filter(x => !x.done).length;
  const body = items.length
    ? '<ul class="tlist">' + items.map(s => `<li class="task ${s.done ? 'done' : ''}"><button class="chk ${s.done ? 'on' : ''}" data-a="stoggle" data-id="${s.id}" aria-label="خریده شد"></button><span class="item" style="flex:1;display:flex;align-items:center"><span class="note">${esc(s.text)}</span></span><button class="lnk" data-a="sdel" data-id="${s.id}" style="background:none;border:0;color:var(--bad,#c33)" aria-label="حذف">✕</button></li>`).join('') + '</ul>'
    : '<div class="empty">چیزی توی لیست خرید نیست. پایین اضافه کن یا با میکروفون بگو «نون رو به لیست خرید اضافه کن».</div>';
  return `<div class="card"><div class="line" style="justify-content:space-between"><h2 style="margin:0">لیست خرید${open ? ` <span class="num" style="color:var(--gold);font-size:14px">(${fmt(open)})</span>` : ''}</h2>${items.some(x => x.done) ? '<button class="lnk" data-a="sclear" style="background:none;border:0;color:var(--gold)">پاک‌کردن خریده‌شده‌ها</button>' : ''}</div>
    ${body}
    <form class="line" id="shopform" autocomplete="off" style="margin-top:8px"><input id="shin" placeholder="مثلاً نون، شیر، تخم‌مرغ" style="flex:1"><button class="btn ghost" type="submit">افزودن</button></form></div>`;
}
function widgetHabits() {
  const k = todayKey();
  return `<div class="card"><div class="line" style="justify-content:space-between"><h2 style="margin:0">عادت‌های امروز</h2><button class="lnk" data-a="tab" data-id="plan" style="background:none;border:0;color:var(--gold)">مدیریت</button></div>${D.plan.habits.length ? `<div class="chips">${D.plan.habits.map(h => `<button class="fchip ${h.days[k] ? 'on' : ''}" data-a="hdot" data-id="${h.id}" data-d="${k}">${esc(h.title)}</button>`).join('')}</div>` : '<div class="empty">عادتی نیست. توی تب برنامه اضافه کن.</div>'}</div>`;
}
function widgetPomo() {
  return `<div class="card"><h2>تمرکز</h2><div class="line" style="justify-content:space-between"><div><div class="lbl" id="pomo-l">تمرکز</div><div class="big num" id="pomo-t" style="font-size:36px">${mmss(P.left)}</div></div><div class="line"><button class="btn" data-a="pstart">${P.run ? 'توقف' : 'شروع'}</button><button class="btn ghost" data-a="preset">ریست</button></div></div></div>`;
}
function widgetMood() {
  const mood = D.plan.mood[todayKey()];
  return `<div class="card"><h2>حال امروز</h2><div class="chips">${MOODS.map((n, i) => `<button class="fchip ${mood === i + 1 ? 'on' : ''}" data-a="mood" data-id="${i + 1}">${n}</button>`).join('')}</div></div>`;
}
function viewDash(m) {
  const tasks = D.plan.tasks.filter(t => t.date === todayKey()).sort(taskSort);
  const R = { today: () => heroToday(m, tasks), shop: widgetShop, market: widgetMarket, weather: widgetWeather, news: widgetNews, money: () => widgetMoney(m), habits: widgetHabits, pomo: widgetPomo, mood: widgetMood, quick: widgetQuick, due: widgetDue, goals: widgetGoals, count: widgetCount, night: widgetNight };
  const on = widgetList().filter(x => x[1] && (x[0] !== 'night' || new Date().getHours() >= 19 || new Date().getHours() < 3));
  return head(m) + tickerHtml() + (on.length ? on.map(([id]) => R[id]() + (id === 'today' ? safeLog() + bkCard() + weekCard() + toolsCard() : '')).join('') : '<div class="card"><div class="empty">هیچ ویجتی فعال نیست. از «بیشتر» روشنشون کن.</div></div>') + (on.some(x => x[0] === 'today') ? '' : toolsCard());
}
function viewMoney(m) {
  const sub = UI.sub || 'home', S = [['home', 'خلاصه'], ['ledger', 'دفتر'], ['cards', 'کارت‌ها'], ['bills', 'قسط و قبض'], ['debts', 'طلب و بدهی'], ['report', 'گزارش']];
  const body = ({ home: viewHome, ledger: viewLedger, report: viewReport, bills: viewBills, debts: viewDebts, cards: viewCards })[sub](m);
  const seg = `<div class="filters">${S.map(([id, n]) => `<button class="fchip ${sub === id ? 'on' : ''}" data-a="tab" data-id="${id}">${n}</button>`).join('')}</div>`;
  return body.replace('</header>', '</header>' + seg + `<div class="filters">${hideChip()}</div>` + (sub === 'report' ? monthCard(m) : ''));
}
document.addEventListener('click', ev => {
  const b = ev.target.closest('[data-a]'); if (!b) return;
  const a = b.dataset.a, id = b.dataset.id;
  if (!['wtog', 'wup', 'wdn'].includes(a)) return;
  const w = widgetList(), i = w.findIndex(x => x[0] === id); if (i < 0) return;
  if (a === 'wtog') w[i][1] = w[i][1] ? 0 : 1;
  else { const j = a === 'wup' ? i - 1 : i + 1; if (j < 0 || j >= w.length) return; [w[i], w[j]] = [w[j], w[i]]; }
  D.settings.widgets = w; persist(); render();
});

/* ---------- آپدیت ۲: ثبت چندتایی، قسط و قبض، طلب و بدهی، ثبت سریع، پشتیبان رمزدار ---------- */
function ymKey(j) { return j.y + '-' + j.m; }
/* تاریخ سررسید بعدیِ پرداخت‌نشده (ماه شمسی) */
function billDue(b) {
  const today = noon(new Date()), tj = jal(today);
  if (b.lastPaid !== ymKey(tj)) {
    // این ماه پرداخت نشده: اگه روزش گذشته، همون رو «عقب‌افتاده» نشون بده
    for (let i = 0; i <= 31; i++) {
      const d = new Date(today.getTime() - i * DAY), j = jal(d);
      if (ymKey(j) !== ymKey(tj)) break;
      if (j.d === b.day) return { date: d, days: -i };
    }
  }
  for (let i = 0; i <= 70; i++) {
    const d = new Date(today.getTime() + i * DAY), j = jal(d);
    if (ymKey(j) === b.lastPaid) continue;
    const last = jal(new Date(d.getTime() + DAY)).m !== j.m;
    if (j.d === b.day || (last && b.day > j.d)) return { date: d, days: i };
  }
  return { date: today, days: 0 };
}
const billActive = b => !b.total || b.paidCount < b.total;
const activeBills = () => (D.plan.bills || []).filter(billActive).map(b => ({ b, due: billDue(b) })).sort((x, y) => x.due.days - y.due.days);
const openDebts = () => (D.plan.debts || []).filter(d => d.paid < d.amt).sort((a, b) => b.ts - a.ts);
function dueText(n) { return n < 0 ? `${fmt(-n)} روز عقب افتاده` : n === 0 ? 'امروز' : n === 1 ? 'فردا' : `${fmt(n)} روز دیگه`; }
/* تعهد ۳۰ روز آینده */
function monthAhead() { return activeBills().filter(x => x.due.days <= 30).reduce((a, x) => a + x.b.amt, 0); }

function billRow({ b, due }) {
  const left = b.total ? `${fmt(b.total - b.paidCount)} قسط مونده · کل مانده ${fmt((b.total - b.paidCount) * b.amt)}` : 'هر ماه';
  return `<div class="ob ${due.days < 0 ? 'late' : due.days <= 3 ? 'soon' : ''}"><div class="main"><b>${esc(b.title)}</b><span class="sub">${dueText(due.days)} · ${fmtDay(due.date)} · ${left}</span>${b.total ? `<div class="meter"><i style="width:${b.paidCount / b.total * 100}%"></i></div>` : ''}</div><div class="side"><b class="num">${fmt(b.amt)}</b><span class="line"><button class="btn sm" data-a="billpay" data-id="${b.id}">پرداخت شد</button><button class="btn ghost sm" data-a="billedit" data-id="${b.id}" aria-label="ویرایش">✎</button></span></div></div>`;
}
function debtRow(d) {
  const rest = d.amt - d.paid;
  return `<div class="ob ${d.dir}"><div class="main"><b>${esc(d.who || 'یه نفر')}</b><span class="sub">${d.dir === 'owed' ? 'باید ازش بگیرم' : 'باید بهش بدم'} · ${fmtDay(new Date(d.ts))}${d.paid ? ' · از ' + fmt(d.amt) : ''}</span>${d.paid ? `<div class="meter"><i style="width:${d.paid / d.amt * 100}%"></i></div>` : ''}</div><div class="side"><b class="num">${fmt(rest)}</b><span class="line"><button class="btn sm" data-a="debtpay" data-id="${d.id}">تسویه</button><button class="btn ghost sm" data-a="debtdel" data-id="${d.id}" aria-label="حذف">×</button></span></div></div>`;
}
function viewBills(m) {
  const list = activeBills(), ahead = monthAhead();
  return head(m) + `<div class="card hero"><div class="lbl">تعهد ۳۰ روز آینده</div><div class="big num">${fmt(ahead)}<small>تومان</small></div><div class="insight ${ahead && ahead > m.balance ? 'bad' : ''}">${!list.length ? 'قسط، قبض یا اجاره‌ای ثبت نکردی.' : !ahead ? 'تا ۳۰ روز آینده پرداختی نداری.' : ahead > m.balance ? `${fmt(ahead - Math.max(0, m.balance))} تومان کم داری.` : `بعد از پرداختشون ${fmt(m.balance - ahead)} تومان می‌مونه.`}</div><button class="btn" data-a="billnew">＋ قسط یا قبض جدید</button></div>
  <div class="card"><h2>قسط و قبض‌ها</h2>${list.length ? list.map(billRow).join('') : '<div class="empty">با دکمهٔ بالا اضافه کن؛ سر موعد یادآوری می‌شه.</div>'}</div>`;
}
function viewDebts(m) {
  const list = openDebts(), sum = dir => list.filter(d => d.dir === dir).reduce((a, d) => a + d.amt - d.paid, 0);
  return head(m) + `<div class="card hero"><div class="stats"><div class="stat good"><span class="lbl">طلب من</span><b class="num">${fmt(sum('owed'))}</b></div><div class="stat bad"><span class="lbl">بدهی من</span><b class="num">${fmt(sum('owe'))}</b></div></div><button class="btn" data-a="debtnew">＋ ثبت طلب یا بدهی</button></div>
  <div class="card"><h2>تسویه‌نشده‌ها</h2>${list.length ? list.map(debtRow).join('') : '<div class="empty">بگو یا بنویس: «۲۰۰ هزار از علی طلب دارم»</div>'}</div>`;
}
function widgetDue() {
  const list = activeBills().filter(x => x.due.days <= 7).slice(0, 4);
  return `<div class="card"><h2>سررسیدهای نزدیک <button class="lnk" data-a="tab" data-id="bills">همه</button></h2>${list.length ? list.map(billRow).join('') : '<div class="empty">تا یه هفتهٔ دیگه سررسیدی نداری.</div>'}</div>`;
}
/* ---------- ثبت سریع: خرج‌های تکراری با یک لمس ---------- */
function quickList() {
  const since = Date.now() - 90 * DAY, g = new Map();
  for (const e of D.entries) {
    if (e.type !== 'out' || e.ts < since) continue;
    const label = (e.note || catName(e.cat)).trim(), k = e.cat + '|' + e.amt + '|' + norm(label);
    const o = g.get(k) || { n: 0, ts: 0, amt: e.amt, cat: e.cat, note: label };
    o.n++; o.ts = Math.max(o.ts, e.ts); g.set(k, o);
  }
  return [...g.values()].sort((a, b) => b.n - a.n || b.ts - a.ts).slice(0, 6);
}
function widgetQuick() {
  const q = quickList();
  return `<div class="card"><h2>ثبت سریع</h2>${q.length ? `<div class="quick">${q.map((x, i) => `<button class="chip qk" data-a="quick" data-i="${i}"><span>${esc(x.note.slice(0, 28))}</span><b class="num">${fmt(x.amt)}</b></button>`).join('')}</div>` : '<div class="empty">چند تا خرج ثبت کن؛ تکراری‌ها اینجا میان و با یک لمس دوباره ثبت می‌شن.</div>'}</div>`;
}
/* ---------- چند ثبت در یک جمله ---------- */
function multiSubmit(text, fromVoice) {
  const parts = splitEntries(text);
  if (parts.length < 2) return false;
  const made = [], debts = [];
  for (const part of parts) {
    const dbt = debtFromText(part);
    if (dbt) { debts.push(dbt); continue; }
    const p = parseEntry(part);
    made.push({ id: uid(), ts: Date.now() + made.length, type: p.type, amt: p.amt, cat: p.type === 'in' ? 'in' : (p.cat || 'other'), note: part, ...(p.salary ? { salary: true } : {}) });
  }
  made.forEach(e => { D.entries.push(e); tgPush(tgLine(e)); });
  D.entries.sort((a, b) => a.ts - b.ts);
  const debtIds = debts.map(d => addDebt(d, false));
  UI.pending = null; persist(); render(); burst();
  const n = made.length + debtIds.length;
  toast(`${fmt(n)} مورد ثبت شد`, () => {
    const ids = new Set([...made.map(e => e.id), ...debtIds]);
    D.entries = D.entries.filter(e => !ids.has(e.id));
    D.plan.debts = (D.plan.debts || []).filter(d => !ids.has(d.id));
    D.plan.log = (D.plan.log || []).filter(l => !ids.has(l.id));
    persist(); render();
  });
  if (fromVoice) speak('ثبت شد');
  return true;
}
/* طلب‌هایی که قبلاً فقط توی خط زمانی بودن */
function migrateDebts() {
  if (D.plan.debtsMigrated) return;
  D.plan.debts = D.plan.debts || [];
  (D.plan.log || []).filter(l => l.kind === 'debt' && l.amt > 0 && l.dir && !D.plan.debts.some(d => d.id === l.id)).forEach(l => {
    const who = (l.text.match(/^(?:طلب از|بدهی به) (.+?):/) || [])[1] || '';
    D.plan.debts.push({ id: l.id, who, amt: l.amt, paid: 0, dir: l.dir, ts: l.ts });
  });
  D.plan.debtsMigrated = true;
  if (!loadFailed && localStorage.getItem(KEY)) persist();
}
/* ---------- فرم‌ها ---------- */
function sheet(title, body) {
  const sh = $('#sheet'); sh.hidden = false;
  sh.innerHTML = `<div class="panel" role="dialog" aria-label="${title}"><h2>${title}</h2>${body}</div>`;
}
const fld = (id, label, attrs) => `<div class="field"><label for="${id}">${label}</label><input id="${id}" ${attrs || ''}></div>`;
function billSheet(id) {
  const b = (D.plan.bills || []).find(x => x.id === id);
  sheet(b ? 'ویرایش قسط/قبض' : 'قسط یا قبض جدید',
    fld('b-title', 'عنوان (مثلاً قسط وام، اجاره، اینترنت)', `value="${esc(b ? b.title : '')}"`) +
    fld('b-amt', 'مبلغ هر ماه (تومان)', `inputmode="numeric" value="${b ? b.amt : ''}"`) +
    fld('b-day', 'روز سررسید در ماه شمسی (۱ تا ۳۱)', `inputmode="numeric" value="${b ? b.day : ''}"`) +
    fld('b-total', 'تعداد قسط باقی‌مانده (برای قبض و اجاره خالی بذار)', `inputmode="numeric" value="${b && b.total ? b.total - b.paidCount : ''}"`) +
    `<div class="line"><button class="btn" data-a="billsave" data-id="${b ? b.id : ''}">ذخیره</button>${b ? `<button class="btn danger" data-a="billdel" data-id="${b.id}">حذف</button>` : ''}<button class="btn ghost" data-a="eclose">بستن</button></div>`);
}
function debtSheet() {
  sheet('ثبت طلب یا بدهی',
    `<div class="field"><label for="d-dir">نوع</label><select id="d-dir"><option value="owed">طلب دارم (باید بگیرم)</option><option value="owe">بدهکارم (باید بدم)</option></select></div>` +
    fld('d-who', 'اسم طرف') + fld('d-amt', 'مبلغ (تومان)', 'inputmode="numeric"') +
    `<div class="line"><button class="btn" data-a="debtsave">ذخیره</button><button class="btn ghost" data-a="eclose">بستن</button></div>`);
}
function paySheet(id) {
  const d = (D.plan.debts || []).find(x => x.id === id); if (!d) return;
  sheet(`تسویه با ${esc(d.who || 'طرف')}`,
    fld('d-pay', 'چقدرش تسویه شد؟ (تومان)', `inputmode="numeric" value="${(d.amt - d.paid).toLocaleString('en-US')}"`) +
    `<div class="sw"><label for="d-rec">توی دفتر پول هم ثبت بشه (${d.dir === 'owed' ? 'واریزی' : 'خرج'})</label><input id="d-rec" type="checkbox" checked></div>` +
    `<div class="line"><button class="btn" data-a="debtdo" data-id="${d.id}">تأیید</button><button class="btn ghost" data-a="eclose">بستن</button></div>`);
}
/* ---------- پشتیبان رمزدار (AES-GCM) ---------- */
function b64(u8) { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); }
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function cryptoKey(pass, salt) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 250000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function encryptBackup(pass) {
  bkMark();
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await cryptoKey(pass, salt), new TextEncoder().encode(JSON.stringify({ ...D, x: xExport() })));
  return JSON.stringify({ m4l7ki: 'enc', v: 1, salt: b64(salt), iv: b64(iv), data: b64(new Uint8Array(data)) });
}
async function decryptBackup(o, pass) {
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(o.iv) }, await cryptoKey(pass, unb64(o.salt)), unb64(o.data));
  return JSON.parse(new TextDecoder().decode(plain));
}
async function tgSendFile(name, text) {
  if (tgIsRelay()) { toast('تو این حالت فایل فرستاده نمی‌شه؛ پشتیبان رو دانلود کن'); return false; }
  const t = D.settings.tg, fd = new FormData();
  if (String(t.chat) === PUBLIC_CHAT) { toast('پشتیبان به گروه عمومی فرستاده نمی‌شه'); return false; }
  fd.append('chat_id', t.chat); fd.append('caption', '🔐 پشتیبان رمزدار m4l7ki');
  fd.append('document', new Blob([text], { type: 'application/json' }), name);
  const send = window.CapacitorWebFetch || window.fetch.bind(window);
  const r = await send('https://api.telegram.org/bot' + t.token + '/sendDocument', { method: 'POST', body: fd, credentials: 'omit' });
  const j = await r.json().catch(() => null); return !!(j && j.ok);
}
let encFile = null;
function passSheet(mode) {
  sheet(mode === 'open' ? 'رمز فایل پشتیبان' : 'رمز برای پشتیبان',
    fld('pw1', 'رمز (حداقل ۶ حرف)', 'type="password" autocomplete="off"') +
    (mode === 'open' ? '' : fld('pw2', 'تکرار رمز', 'type="password" autocomplete="off"') + '<p class="hint">اگه رمز یادت بره، فایل هیچ‌جوری باز نمی‌شه.</p>') +
    `<div class="line"><button class="btn" data-a="pwok" data-mode="${mode}">تأیید</button><button class="btn ghost" data-a="eclose">بستن</button></div>`);
}
async function passDone(mode) {
  const p = ($('#pw1') || {}).value || '';
  if (p.length < 6) { toast('رمز حداقل ۶ حرف باشه'); return; }
  if (mode !== 'open' && p !== $('#pw2').value) { toast('دو تا رمز یکی نیستن'); return; }
  try {
    if (mode === 'open') { const r = await decryptBackup(encFile, p); closeSheet(); restoreData(r); return; }
    closeSheet(); toast('در حال رمزگذاری…');
    const text = await encryptBackup(p), name = `m4l7ki-${stamp()}-encrypted.json`;
    if (mode === 'save') await download(name, 'application/json', text);
    else toast((await tgSendFile(name, text)) ? 'پشتیبان رمزدار به تلگرام رفت' : 'ارسال نشد؛ توکن و اینترنت رو چک کن');
  } catch (e) { toast(mode === 'open' ? 'رمز اشتباهه یا فایل خرابه' : 'انجام نشد؛ دوباره امتحان کن'); }
}
/* ---------- جشن طلایی ---------- */
function burst() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const box = document.createElement('div'); box.className = 'burst';
  for (let i = 0; i < 26; i++) {
    const p = document.createElement('i'), a = Math.random() * 6.283, r = 60 + Math.random() * 130;
    p.style.cssText = `--x:${Math.cos(a) * r}px;--y:${Math.sin(a) * r - 80}px;--r:${Math.random() * 540}deg;animation-delay:${Math.random() * .08}s`;
    box.appendChild(p);
  }
  document.body.appendChild(box); setTimeout(() => box.remove(), 1100);
}
document.addEventListener('click', ev => {
  const b = ev.target.closest && ev.target.closest('[data-a]'); if (!b) return;
  const a = b.dataset.a, id = b.dataset.id;
  if (a === 'quick') {
    const x = quickList()[+b.dataset.i]; if (!x) return;
    saveEntry({ id: uid(), ts: Date.now(), type: 'out', amt: x.amt, cat: x.cat, note: x.note }); burst();
  }
  else if (a === 'billnew') billSheet();
  else if (a === 'billedit') billSheet(id);
  else if (a === 'billsave') {
    const title = $('#b-title').value.trim(), amt = intOf($('#b-amt').value), day = intOf($('#b-day').value), rest = intOf($('#b-total').value) || 0;
    if (!title || !(amt >= 1) || !(day >= 1 && day <= 31)) { toast('عنوان، مبلغ و روز سررسید رو درست وارد کن'); return; }
    D.plan.bills = D.plan.bills || [];
    let x = D.plan.bills.find(v => v.id === id);
    if (!x) {
      const tj = jal(new Date());
      x = { id: uid(), paidCount: 0, lastPaid: day < tj.d ? ymKey(tj) : '' }; D.plan.bills.push(x);
    }
    Object.assign(x, { title, amt, day, total: rest ? x.paidCount + rest : 0 });
    persist(); closeSheet(); render(); toast('ذخیره شد');
  }
  else if (a === 'billdel') twoStep('billdel', b, 'مطمئنی؟', () => { D.plan.bills = D.plan.bills.filter(x => x.id !== id); closeSheet(); persist(); render(); });
  else if (a === 'billpay') {
    const x = (D.plan.bills || []).find(v => v.id === id); if (!x) return;
    const due = billDue(x), prev = { lastPaid: x.lastPaid, paidCount: x.paidCount };
    const e = { id: uid(), ts: Date.now(), type: 'out', amt: x.amt, cat: 'home', note: x.title };
    x.lastPaid = ymKey(jal(due.date)); x.paidCount++;
    D.entries.push(e); D.entries.sort((p, q) => p.ts - q.ts); tgPush(tgLine(e)); persist(); render(); burst();
    toast(x.total && x.paidCount >= x.total ? `آخرین قسط «${x.title}» تموم شد 🎉` : 'پرداخت ثبت شد', () => { Object.assign(x, prev); removeEntry(e.id); });
  }
  else if (a === 'debtnew') debtSheet();
  else if (a === 'debtsave') {
    const amt = intOf($('#d-amt').value); if (!(amt >= 1)) { toast('مبلغ درست وارد کن'); return; }
    const d = { amt, dir: $('#d-dir').value, person: $('#d-who').value.trim() };
    closeSheet(); addDebt(d, false);
  }
  else if (a === 'debtpay') paySheet(id);
  else if (a === 'debtdo') {
    const d = (D.plan.debts || []).find(v => v.id === id); if (!d) return;
    const amt = Math.min(intOf($('#d-pay').value) || 0, d.amt - d.paid); if (!(amt >= 1)) { toast('مبلغ درست وارد کن'); return; }
    const rec = $('#d-rec').checked; d.paid += amt; closeSheet();
    let e = null;
    if (rec) {
      e = { id: uid(), ts: Date.now(), type: d.dir === 'owed' ? 'in' : 'out', amt, cat: d.dir === 'owed' ? 'in' : 'other', note: (d.dir === 'owed' ? 'دریافت طلب از ' : 'پرداخت بدهی به ') + (d.who || 'طرف') };
      D.entries.push(e); D.entries.sort((p, q) => p.ts - q.ts); tgPush(tgLine(e));
    }
    persist(); render(); burst();
    toast(d.paid >= d.amt ? 'کامل تسویه شد' : 'ثبت شد', () => { d.paid -= amt; if (e) removeEntry(e.id); else { persist(); render(); } });
  }
  else if (a === 'debtdel') twoStep('debtdel' + id, b, 'حذف؟', () => { D.plan.debts = D.plan.debts.filter(x => x.id !== id); persist(); render(); });
  else if (a === 'encsave') passSheet('save');
  else if (a === 'enctg') { const t = D.settings.tg; if (!t.token || !t.chat) toast('اول توکن و آیدی تلگرام رو ذخیره کن'); else if (tgIsRelay()) toast('تو این حالت فایل فرستاده نمی‌شه؛ پشتیبان رو دانلود کن'); else passSheet('tg'); }
  else if (a === 'pwok') passDone(b.dataset.mode);
});

/* ---------- آپدیت ۳: متن خبر، جستجوی سراسری، هدف پس‌انداز، روزشمار ---------- */
function cleanNews(x) {
  if (typeof x === 'string') return { t: x.slice(0, 300), l: '', d: '', at: 0 };
  if (!x || !x.t) return null;
  return { t: String(x.t).slice(0, 300), l: /^https?:\/\//i.test(x.l) ? String(x.l).slice(0, 600) : '', d: String(x.d || '').slice(0, 1500), at: Number(x.at) || 0 };
}
function htmlText(s) { return (new DOMParser().parseFromString(String(s || ''), 'text/html').body.textContent || '').replace(/\s+/g, ' ').trim(); }
function newsFromXml(n) {
  const q = sel => { const e = n.querySelector(sel); return e ? (e.textContent || '').trim() : ''; };
  const link = n.querySelector('link');
  return cleanNews({ t: q('title'), l: (link && (link.getAttribute('href') || link.textContent) || '').trim(), d: htmlText(q('description') || q('summary')), at: Date.parse(q('pubDate') || q('updated') || q('published')) || 0 });
}
/* متن کامل خبر؛ توی اپ با درخواست بومی تا محدودیت مرورگر جلوش رو نگیره */
async function articleText(url) {
  const http = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.CapacitorHttp;
  let html = '';
  if (isNativeApp() && http) {
    const r = await http.get({ url, responseType: 'text', connectTimeout: 9000, readTimeout: 9000 });
    if (r.status >= 200 && r.status < 300) html = String(r.data);
  } else {
    const r = await fetch(url, { credentials: 'omit' }); if (r.ok) html = await r.text();
  }
  if (!html) return [];
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('script,style,nav,header,footer,aside,form').forEach(e => e.remove());
  const box = doc.querySelector('[itemprop=articleBody], .item-text, .item-body, .news-body, article .body, .body, article') || doc.body;
  let ps = [...box.querySelectorAll('p')];
  if (!ps.length) ps = [...doc.querySelectorAll('p')];
  const out = []; let len = 0;
  for (const p of ps) {
    const t = (p.textContent || '').replace(/\s+/g, ' ').trim();
    if (t.length < 30 || !/[\u0600-\u06FF]/.test(t)) continue;
    out.push(t); len += t.length; if (len > 6000) break;
  }
  return out;
}
let newsOpen = '';
async function openNews(i) {
  const n = NW.items[i]; if (!n) return;
  newsOpen = n.t;
  const link = n.l ? `<a class="btn" href="${esc(n.l)}" target="_blank" rel="noopener">ادامه در سایت</a>` : '';
  sheet('خبر', `<div class="article"><h3>${esc(n.t)}</h3>${n.at ? `<span class="sub">${fmtDay(new Date(n.at))} ${fmtTime(new Date(n.at))}</span>` : ''}<div id="art">${n.d ? `<p>${esc(n.d)}</p>` : ''}</div><p class="hint" id="artst">${n.l ? 'در حال دریافت متن خبر…' : 'برای دیدن متن، اول ⟳ کنار اخبار رو بزن.'}</p></div><div class="line">${link}<button class="btn ghost" data-a="eclose">بستن</button></div>`);
  if (!n.l) return;
  let ps = [];
  try { ps = await articleText(n.l); } catch (e) {}
  const box = $('#art'), st = $('#artst');
  if (!box || newsOpen !== n.t) return;
  if (ps.join('').length > (n.d || '').length) { box.innerHTML = ps.map(p => `<p>${esc(p)}</p>`).join(''); st.textContent = ''; const out = $('.panel a'); if (out) out.remove(); }
  else st.textContent = n.d ? 'متن کامل دریافت نشد؛ «ادامه در سایت» رو بزن.' : 'متن خبر دریافت نشد؛ «ادامه در سایت» رو بزن.';
}
/* ---------- جستجوی سراسری ---------- */
function searchNorm(s) { return norm(s).replace(/[آأإ]/g, 'ا').replace(/ة/g, 'ه').toLowerCase(); }
function near1(a, b) { if (a === b) return true; if (Math.abs(a.length - b.length) > 1) return false; let i = 0, j = 0, e = 0; while (i < a.length && j < b.length) { if (a[i] === b[j]) { i++; j++; continue; } if (++e > 1) return false; if (a.length >= b.length) i++; if (b.length >= a.length) j++; } return e + (a.length - i) + (b.length - j) <= 1; }
function fuzzyHas(s, k) { const t = searchNorm(s); if (t.includes(k)) return true; const words = t.split(' '); return k.split(' ').every(w => t.includes(w) || (w.length >= 4 && !/\d/.test(w) && words.some(x => near1(x, w) || near1(x.slice(0, w.length), w)))); }
function searchAll(q) {
  const k = searchNorm(q); if (k.length < 2) return '<div class="empty">حداقل دو حرف بنویس.</div>';
  const has = s => fuzzyHas(s, k), out = [];
  const add = (kind, title, sub) => out.push(`<div class="ob"><div class="main"><b>${esc(title)}</b><span class="sub">${kind}${sub ? ' · ' + sub : ''}</span></div></div>`);
  [...D.entries].reverse().filter(e => has((e.note || '') + ' ' + catName(e.cat) + ' ' + e.amt)).slice(0, 15).forEach(e => add(e.type === 'in' ? 'واریزی' : 'خرج', e.note || catName(e.cat), fmt(e.amt) + ' · ' + fmtDay(new Date(e.ts))));
  D.plan.tasks.filter(t => has(t.title)).slice(-10).forEach(t => add('کار', t.title, fmtDay(keyDate(t.date)) + (t.done ? ' · انجام شده' : '')));
  (D.plan.bills || []).filter(b => has(b.title)).forEach(b => add('قسط و قبض', b.title, fmt(b.amt)));
  (D.plan.debts || []).filter(d => has(d.who)).forEach(d => add(d.dir === 'owed' ? 'طلب' : 'بدهی', d.who, fmt(d.amt - d.paid) + ' مانده'));
  (D.plan.shop || []).filter(s => has(s.name || s.title || s.text || '')).slice(-8).forEach(s => add('لیست خرید', s.name || s.title || s.text, ''));
  (D.plan.goals || []).filter(g => has(g.title)).forEach(g => add('هدف', g.title, fmt(g.saved) + ' از ' + fmt(g.target)));
  (D.plan.events || []).filter(e => has(e.title)).forEach(e => add('روزشمار', e.title, fmtDay(keyDate(e.date))));
  X.journal.filter(j => has(j.t)).slice(-8).forEach(j => add('دفتر سیاه', j.t.slice(0, 60), fmtDay(new Date(j.ts))));
  Object.keys(XL).forEach(key => xList(key).filter(i => has((i.t || '') + ' ' + (i.s || ''))).slice(-6).forEach(i => add(XL[key].n, i.t || '', '')));
  return out.join('') || '<div class="empty">چیزی پیدا نشد.</div>';
}
function searchSheet() {
  sheet('جستجو در همه‌چیز', `<input id="gq" type="search" placeholder="خرج، کار، قسط، اسم آدم…"><div id="gres" class="results"></div><button class="btn ghost" data-a="eclose">بستن</button>`);
  $('#gq').focus();
}
/* ---------- هدف پس‌انداز ---------- */
function goalRow(g) {
  const p = Math.min(100, g.saved / g.target * 100);
  return `<div class="ob"><div class="main"><b>${esc(g.title)}${p >= 100 ? ' 🏆' : ''}</b><span class="sub">${fmt(g.saved)} از ${fmt(g.target)} · ${fmt(Math.floor(p))}٪</span><div class="meter"><i style="width:${p}%"></i></div></div><div class="side"><span class="line"><button class="btn sm" data-a="goaladd" data-id="${g.id}">＋ پول</button><button class="btn ghost sm" data-a="goaldel" data-id="${g.id}" aria-label="حذف">×</button></span></div></div>`;
}
function widgetGoals() {
  const l = D.plan.goals || [];
  return `<div class="card"><h2>هدف‌های پس‌انداز <button class="lnk" data-a="goalnew">＋ هدف</button></h2>${l.length ? l.map(goalRow).join('') : '<div class="empty">مثلاً «گوشی جدید» رو اضافه کن و پیشرفتش رو ببین.</div>'}</div>`;
}
/* ---------- روزشمار ---------- */
function xDaysTo(key) { return Math.round((keyDate(key) - noon(new Date())) / DAY); }
function jalToKey(text) {
  const m = norm(text).replace(/\s/g, '').match(/^(?:(1[34]\d\d)[\/\-.])?(\d{1,2})[\/\-.](\d{1,2})$/);
  if (!m) return '';
  const y = +m[1] || 0, mo = +m[2], d = +m[3], start = noon(new Date()).getTime();
  for (let i = 0; i <= 1100; i++) { const x = new Date(start + i * DAY), j = jal(x); if (j.m === mo && j.d === d && (!y || j.y === y)) return dkey(x); }
  return '';
}
function widgetCount() {
  const l = (D.plan.events || []).filter(e => xDaysTo(e.date) >= 0).sort((a, b) => a.date.localeCompare(b.date));
  return `<div class="card"><h2>روزشمار <button class="lnk" data-a="evnew">＋ مناسبت</button></h2>${l.length ? `<div class="counts">${l.slice(0, 6).map(e => { const n = xDaysTo(e.date); return `<button class="cnt ${n <= 3 ? 'near' : ''}" data-a="evdel" data-id="${e.id}"><b class="num">${n ? fmt(n) : '🎉'}</b><span>${n ? 'روز تا' : 'امروز'} ${esc(e.title)}</span></button>`; }).join('')}</div>` : '<div class="empty">تولد، امتحان، سفر… اضافه کن تا روزها رو بشماره.</div>'}</div>`;
}
document.addEventListener('click', ev => {
  const b = ev.target.closest && ev.target.closest('[data-a]'); if (!b) return;
  const a = b.dataset.a, id = b.dataset.id;
  if (a === 'news') openNews(+b.dataset.i);
  else if (a === 'search') searchSheet();
  else if (a === 'goalnew') sheet('هدف جدید', fld('g-title', 'برای چی؟') + fld('g-target', 'مبلغ هدف (تومان)', 'inputmode="numeric"') + '<div class="line"><button class="btn" data-a="goalsave">ذخیره</button><button class="btn ghost" data-a="eclose">بستن</button></div>');
  else if (a === 'goalsave') {
    const title = $('#g-title').value.trim(), target = intOf($('#g-target').value);
    if (!title || !(target >= 1)) { toast('عنوان و مبلغ رو وارد کن'); return; }
    (D.plan.goals = D.plan.goals || []).push({ id: uid(), title, target, saved: 0 }); persist(); closeSheet(); render();
  }
  else if (a === 'goaladd') sheet('اضافه کردن به هدف', fld('g-amt', 'چقدر کنار گذاشتی؟ (تومان)', 'inputmode="numeric"') + `<p class="hint">این مبلغ خرج حساب نمی‌شه؛ فقط پیشرفت هدف رو نشون می‌ده.</p><div class="line"><button class="btn" data-a="goaldo" data-id="${id}">ثبت</button><button class="btn ghost" data-a="eclose">بستن</button></div>`);
  else if (a === 'goaldo') {
    const g = (D.plan.goals || []).find(x => x.id === id), v = intOf($('#g-amt').value);
    if (!g || !(v >= 1)) { toast('مبلغ درست وارد کن'); return; }
    g.saved += v; persist(); closeSheet(); render(); burst(); toast(g.saved >= g.target ? 'به هدفت رسیدی 🏆' : 'اضافه شد');
  }
  else if (a === 'goaldel') twoStep('goaldel' + id, b, 'حذف؟', () => { D.plan.goals = D.plan.goals.filter(x => x.id !== id); persist(); render(); });
  else if (a === 'evnew') sheet('مناسبت جدید', fld('v-title', 'عنوان') + fld('v-date', 'تاریخ شمسی، مثل ۱۲/۲۹ یا ۱۴۰۶/۱/۱۵') + '<div class="line"><button class="btn" data-a="evsave">ذخیره</button><button class="btn ghost" data-a="eclose">بستن</button></div>');
  else if (a === 'evsave') {
    const title = $('#v-title').value.trim(), date = jalToKey($('#v-date').value);
    if (!title || !date) { toast('عنوان و تاریخ رو درست وارد کن'); return; }
    (D.plan.events = D.plan.events || []).push({ id: uid(), title, date }); persist(); closeSheet(); render();
  }
  else if (a === 'evdel') { const e = (D.plan.events || []).find(x => x.id === id); if (!e) return; D.plan.events = D.plan.events.filter(x => x.id !== id); persist(); render(); toast('حذف شد: ' + e.title, () => { D.plan.events.push(e); persist(); render(); }); }
});
document.addEventListener('input', ev => { if (ev.target.id === 'gq') $('#gres').innerHTML = searchAll(ev.target.value); });

/* ---------- اتصال تلگرام ---------- */
function tgVault() { return {"salt":"6paJAr2oYcAF3o1w20Xogg==","iv":"52Iyyoy7mIg/RhWn","data":"n0JmvRxAIzc/VDqIhx3j0K1T+4HOVi9CmYY21wYEnnfEKOhgf3kfA+rVgiv6iqCKWL/AVm9LVkqECKNz5Bc70y2GJxJxEg=="}; }
async function tgUnlock() {
  const pass = ($('#tgpass').value || '').trim().toLowerCase();
  if (!pass) { toast('رمز رو وارد کن'); return; }
  let token;
  try { token = (await decryptBackup(tgVault(), pass)).t; } catch (e) { toast('رمز اشتباهه'); return; }
  D.settings.tg.token = token; tgUseChat(TX_CHAT);
}
async function tgApi(token, method) {
  const send = window.CapacitorWebFetch || window.fetch.bind(window);
  const r = await send('https://api.telegram.org/bot' + token + '/' + method, { cache: 'no-store', credentials: 'omit' });
  const j = await r.json().catch(() => null);
  if (!j || !j.ok) throw new Error((j && j.description) || 'telegram');
  return j.result;
}
function tgUseChat(id) {
  D.settings.tg.chat = String(id); D.settings.tg.on = true; persist(); closeSheet(); render(); burst();
  tgSendRaw(D.settings.tg.token, String(id), '✅ m4l7ki وصل شد').then(ok => toast(ok ? 'تلگرام فعال شد' : 'وصل شد ولی پیام تست نرفت')).catch(() => toast('اینترنت یا فیلترشکن رو چک کن'));
}
async function tgFindChat() {
  const token = D.settings.tg.token; if (!token) { toast('اول توکن ربات رو ذخیره کن'); return; }
  toast('در حال پیدا کردن گروه…');
  try {
    const ups = await tgApi(token, 'getUpdates'), chats = new Map();
    for (const u of ups) { const m = u.message || u.channel_post || u.my_chat_member; if (m && m.chat && String(m.chat.id) !== PUBLIC_CHAT) chats.set(m.chat.id, m.chat.type === 'private' ? 'چت خودم با ربات' : m.chat.title || String(m.chat.id)); }
    if (chats.size === 1) { tgUseChat([...chats.keys()][0]); return; }
    if (chats.size > 1) { sheet('گزارش‌ها کجا بره؟', [...chats].map(([id, t]) => `<button class="btn ghost" data-a="tgpick" data-id="${id}">${esc(t)}</button>`).join('')); return; }
    const me = await tgApi(token, 'getMe');
    sheet('یه قدم مونده', `<p class="hint">ربات خودت رو باز کن و <b>Start</b> بزن (یا اگه گروه می‌خوای، ربات رو به گروهت اضافه کن و پیام زیر رو اونجا بفرست). بعد «پیدا کن» رو بزن.</p><p dir="ltr" style="text-align:center;user-select:all">/start@${esc(me.username)}</p><a class="btn ghost" href="https://t.me/${esc(me.username)}" target="_blank" rel="noopener">باز کردن ربات من</a><button class="btn" data-a="tgfind">پیدا کن</button><button class="btn ghost" data-a="eclose">بستن</button>`);
  } catch (e) { toast('تلگرام جواب نداد؛ فیلترشکن رو روشن کن و دوباره بزن'); }
}
document.addEventListener('click', ev => {
  const b = ev.target.closest && ev.target.closest('[data-a]'); if (!b) return;
  if (b.dataset.a === 'tgunlock') tgUnlock();
  else if (b.dataset.a === 'tgfind') tgFindChat();
  else if (b.dataset.a === 'tgoff') twoStep('tgoff', b, 'مطمئنی؟', () => { D.settings.tg = { token: '', chat: '', on: false }; tgQueueSet([]); persist(); render(); toast('قطع شد'); });
  else if (b.dataset.a === 'tgpick') tgUseChat(b.dataset.id);
});

/* ---------- فعال‌سازی و اشتراک (بدون سرور) ---------- */
function licPub() { return {"kty":"EC","crv":"P-256","x":"Tp2ZHLRZU3MzKriJUFJe5lPYz9OJi0y93UW6s7a9xEI","y":"VQ2EplovcI06jMzy4VqfK5egABrrv27jfEpB-Bop-90"}; }
function licVault() { return {"salt":"Y0V0u25NCuckVBevqExqHw==","iv":"ZmiMTPuuHJVhxiRw","data":"iNJIvUKWlf5INCatW2tvY84tKXuU71nj33TjY0DAYoTPqdfdmRwPI9eR5bUhbv2XjgJzQCoYLevLi2ee2R3TOmHmV64I6K7cR4hw8eoxet+s2dVLql+UsAmvQe+9wMjc9vKxvbMSe8ppRmBZN2dTBbq5CHjeEPjLlIX8WKLXNQwl9zXa2kagN1oHM0/Pn197xKvD0Xt4vybgj6R6/e8LXo9a5CS8Z7s6iY9CJxqp7lKxEX96k7Qj93jYHGzlJdelazSlZvNqu7zaXafITThODcr8ZHT9xz0XGZ2ImGUI"}; }
function licDurs() { return [[120, 'آزمایشی (۲ ساعت)'], [30, '۳۰ دقیقه'], [60, '۱ ساعت'], [1440, '۲۴ ساعت'], [10080, '۱ هفته'], [43200, '۱ ماه'], [129600, '۳ ماه'], [525600, '۱ سال'], [0, 'دائمی']]; }
const LICKEY = 'm4l7ki.lic', ADMKEY = 'm4l7ki.adm';
var LIC = null, admKey = null, lockShown = false;
function licSave() { try { localStorage.setItem(LICKEY, JSON.stringify(LIC)); } catch (e) {} }
function licInit() {
  try { LIC = JSON.parse(localStorage.getItem(LICKEY) || 'null'); } catch (e) { LIC = null; }
  if (!LIC || !LIC.id) {
    const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', r = crypto.getRandomValues(new Uint8Array(8));
    const id = [...r].map(x => A[x % A.length]).join('');
    /* کسی که از قبل داده داره (گوشی‌های خود صاحب برنامه) قفل نمی‌شه */
    LIC = { id: id.slice(0, 4) + '-' + id.slice(4), owner: !!localStorage.getItem(KEY), until: 0, last: 0, used: [] };
    licSave();
  }
  setInterval(licCheck, 10000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) licCheck(); });
}
const licClockBad = () => !LIC.owner && Date.now() < LIC.last - 300000;
function licOk() { return !!(LIC.owner || LIC.until === -1 || (LIC.until > Date.now() && !licClockBad())); }
function licCheck() {
  const now = Date.now();
  if (now > LIC.last) { LIC.last = now; licSave(); }
  const ok = licOk();
  UI.locked = !ok;
  if (!ok && !lockShown) { closeSheet(); lockScreen(); }
  else if (ok && lockShown) { lockShown = false; const l = $('#lock'); l.hidden = true; l.innerHTML = ''; }
}
function licLeft() {
  if (LIC.owner) return 'مالک برنامه (بدون محدودیت)';
  if (LIC.until === -1) return 'دائمی';
  const m = Math.max(0, Math.ceil((LIC.until - Date.now()) / 60000));
  return m >= 2880 ? `${fmt(Math.floor(m / 1440))} روز مونده` : m >= 60 ? `${fmt(Math.floor(m / 60))} ساعت و ${fmt(m % 60)} دقیقه مونده` : `${fmt(m)} دقیقه مونده`;
}
function lockScreen() {
  lockShown = true; admKey = null;
  const l = $('#lock'); l.hidden = false;
  const why = licClockBad() ? 'ساعت گوشی عقب رفته. ساعت رو درست کن یا کد جدید بگیر.' : LIC.until ? 'زمان استفاده‌ات تموم شد. اطلاعاتت محفوظه.' : 'برای شروع، کد فعال‌سازی لازمه.';
  l.innerHTML = `<div class="gate">${tgBtn('corner')}<img src="logo.png" alt=""><h2>${why}</h2>
    <p class="hint">این «کد دستگاه» رو برای فروشنده بفرست:</p><button class="devid" data-a="copyid" dir="ltr">${LIC.id}</button><p class="hint">روی کد بزن تا کپی بشه</p>
    <textarea id="lickey" rows="3" dir="ltr" placeholder="کد فعال‌سازی رو اینجا پیست کن"></textarea>
    <button class="btn" data-a="licgo">فعال‌سازی</button>${botBtns()}<button class="lnk adm" data-a="admin">مدیریت</button></div>`;
}
const u64 = u8 => b64(u8).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const un64 = s => unb64(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
function licApply(min) {
  const now = Date.now();
  LIC.last = now;
  LIC.until = min === 0 ? -1 : Math.max(now, LIC.until > 0 ? LIC.until : 0) + min * 60000;
  licSave(); licCheck(); render(); burst(); toast('فعال شد · ' + licLeft());
}
async function licRedeem(text) {
  const m = String(text || '').replace(/\s/g, '').match(/^M4\.([\w-]+)\.([\w-]+)$/);
  if (!m) { toast('کد کامل نیست؛ دوباره کپی کن'); return; }
  try {
    const pub = await crypto.subtle.importKey('jwk', licPub(), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    const data = un64(m[1]);
    if (!(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, un64(m[2]), data))) throw 0;
    const p = JSON.parse(new TextDecoder().decode(data));
    if (p.r || !Number.isInteger(p.m) || p.m < 0) throw 0;
    if (p.d !== LIC.id) { toast('این کد برای یه گوشی دیگه‌ست'); return; }
    if ((LIC.used || []).includes(p.i)) { toast('این کد قبلاً استفاده شده'); return; }
    (LIC.used = LIC.used || []).push(p.i);
    licApply(p.m);
  } catch (e) { toast('کد معتبر نیست'); }
}
async function licSign(device, min) {
  const data = new TextEncoder().encode(JSON.stringify({ d: device, m: min, i: uid() }));
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, admKey, data);
  return 'M4.' + u64(data) + '.' + u64(new Uint8Array(sig));
}
/* ---------- پنل مدیریت ---------- */
function admBox(html) {
  const box = lockShown ? $('#lock') : $('#sheet'); box.hidden = false;
  box.innerHTML = `<div class="panel">${html}<button class="btn ghost" data-a="admclose">بستن</button></div>`;
}
function admLogin() {
  admKey = null;
  admBox('<h2>پنل مدیریت</h2>' + fld('admpw', 'رمز مدیریت', 'type="password" autocomplete="off" autocapitalize="off" dir="ltr"') + '<button class="btn" data-a="admin-ok">ورود</button>');
}
function admList() { try { return JSON.parse(localStorage.getItem(ADMKEY) || '[]'); } catch (e) { return []; } }
function admPanel() {
  const opts = licDurs().map(([v, n]) => `<option value="${v}">${n}</option>`).join('');
  const list = admList().slice().reverse().slice(0, 40);
  admBox(`<h2>پنل مدیریت</h2>
    <h3>ساخت کد برای مشتری</h3>${fld('a-name', 'اسم مشتری')}${fld('a-dev', 'کد دستگاهش', 'dir="ltr" autocapitalize="characters" placeholder="XXXX-XXXX"')}
    <div class="field"><label for="a-dur">مدت</label><select id="a-dur">${opts}</select></div><button class="btn" data-a="admcode">ساخت کد</button><button class="btn ghost" data-a="admreset">کد بازیابی رمز (برای همین کد دستگاه)</button><div id="a-out"></div>
    <h3>همین گوشی</h3><div class="field"><label for="a-here">مدت</label><select id="a-here">${opts}</select></div>
    <div class="line"><button class="btn ghost" data-a="admhere">فعال‌سازی همین گوشی</button><button class="btn ghost" data-a="admowner">این گوشی مال خودمه</button></div>
    <h3>کدهای ساخته‌شده</h3>${list.length ? list.map(x => `<div class="ob"><div class="main"><b>${esc(x.n || 'بی‌نام')}</b><span class="sub"><bdi>${esc(x.d)}</bdi> · ${(licDurs().find(v => v[0] === x.m) || [0, ''])[1]} · ${fmtDay(new Date(x.ts))}</span></div></div>`).join('') : '<p class="hint">هنوز کدی نساختی.</p>'}`);
}
async function copyText(t) {
  let ok = false;
  try { await navigator.clipboard.writeText(t); ok = true; } catch (e) {
    const x = document.createElement('textarea'); x.value = t; document.body.appendChild(x); x.select();
    try { ok = document.execCommand('copy'); } catch (_) {} x.remove();
  }
  toast(ok ? 'کپی شد ✓' : 'کپی نشد؛ دستی انتخابش کن');
}
function licCard() {
  if (LIC.owner) return '<div class="card"><h2>پنل مدیریت</h2><button class="btn ghost" data-a="admin">ورود به پنل (ساخت کد برای مشتری)</button>' + botBtns() + '</div>';
  return `<div class="card"><h2>اعتبار برنامه</h2><p class="hint">${licLeft()}</p><p class="hint">کد دستگاه:</p><button class="devid" data-a="copyid" dir="ltr">${LIC.id}</button>
    <textarea id="lickey2" rows="2" dir="ltr" placeholder="کد تمدید"></textarea><div class="line"><button class="btn" data-a="licgo2">تمدید</button><button class="lnk adm" data-a="admin">مدیریت</button></div>${botBtns()}</div>`;
}
document.addEventListener('click', async ev => {
  const b = ev.target.closest && ev.target.closest('[data-a]'); if (!b) return;
  const a = b.dataset.a;
  if (a === 'copyid') copyText(LIC.id);
  else if (a === 'licgo') licRedeem($('#lickey').value);
  else if (a === 'licgo2') licRedeem($('#lickey2').value);
  else if (a === 'admin') admLogin();
  else if (a === 'admin-ok') {
    try { const jwk = await decryptBackup(licVault(), $('#admpw').value.trim().toLowerCase()); admKey = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']); admPanel(); }
    catch (e) { toast('رمز اشتباهه'); }
  }
  else if (a === 'admclose') { admKey = null; if (lockShown) lockScreen(); else closeSheet(); }
  else if (a === 'admreset' && admKey) {
    const d = norm($('#a-dev').value).replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
    if (d.length !== 8) { toast('کد دستگاه ۸ حرفه'); return; }
    const code = await licSignReset(d.slice(0, 4) + '-' + d.slice(4));
    $('#a-out').innerHTML = `<textarea id="a-code" rows="4" dir="ltr" readonly>${code}</textarea><button class="btn" data-a="admcopy">کپی کد</button>`;
  }
  else if (a === 'admcode' && admKey) {
    const d = norm($('#a-dev').value).replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
    if (d.length !== 8) { toast('کد دستگاه ۸ حرفه'); return; }
    const dev = d.slice(0, 4) + '-' + d.slice(4), min = +$('#a-dur').value, code = await licSign(dev, min);
    const list = admList(); list.push({ n: $('#a-name').value.trim().slice(0, 40), d: dev, m: min, ts: Date.now() });
    try { localStorage.setItem(ADMKEY, JSON.stringify(list.slice(-500))); } catch (e) {}
    $('#a-out').innerHTML = `<textarea id="a-code" rows="4" dir="ltr" readonly>${code}</textarea><button class="btn" data-a="admcopy">کپی کد</button>`;
  }
  else if (a === 'admcopy') copyText($('#a-code').value);
  else if (a === 'admhere' && admKey) { const min = +$('#a-here').value; admKey = null; if (!lockShown) closeSheet(); LIC.owner = false; LIC.until = 0; licApply(min); }
  else if (a === 'admowner' && admKey) { admKey = null; if (!lockShown) closeSheet(); LIC.owner = true; licSave(); licCheck(); render(); toast('این گوشی مالک شد'); }
});

/* ---------- آپدیت ۶: تقویم ماهانه، مخفی کردن مبلغ، مرور شبانه، گزارش ماه ---------- */
var calOff = 0, hideAmt = false;
try { hideAmt = localStorage.getItem('m4l7ki.hide') === '1'; } catch (e) {}
function calMonthStart(off) {
  const t = noon(new Date());
  let d = new Date(t.getTime() - (jal(t).d - 1) * DAY);
  for (let i = 0; i < Math.abs(off); i++) {
    if (off > 0) { d = new Date(d.getTime() + 32 * DAY); d = new Date(d.getTime() - (jal(d).d - 1) * DAY); }
    else { d = new Date(d.getTime() - DAY); d = new Date(d.getTime() - (jal(d).d - 1) * DAY); }
  }
  return noon(d);
}
function dayItems(d) {
  const k = dkey(d), j = jal(d), last = jal(new Date(d.getTime() + DAY)).m !== j.m, today = noon(new Date());
  return {
    k,
    tasks: D.plan.tasks.filter(t => t.date === k),
    events: (D.plan.events || []).filter(e => e.date === k),
    bills: (D.plan.bills || []).filter(b => billActive(b) && d >= today && b.lastPaid !== ymKey(j) && (b.day === j.d || (last && b.day > j.d))),
    spent: D.entries.filter(e => e.type === 'out' && dkey(e.ts) === k).reduce((a, e) => a + e.amt, 0)
  };
}
function calCard() {
  const start = calMonthStart(calOff), m = jal(start).m, pad = (start.getDay() + 1) % 7, sel = UI.pday || todayKey();
  let cells = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'].map(x => `<i class="wd">${x}</i>`).join('') + '<i></i>'.repeat(pad);
  for (let i = 0, d = start; i < 31 && jal(d).m === m; i++, d = new Date(d.getTime() + DAY)) {
    const x = dayItems(d), open = x.tasks.some(t => !t.done);
    cells += `<button class="cd ${x.k === todayKey() ? 'now' : ''} ${x.k === sel ? 'sel' : ''} ${d.getDay() === 5 ? 'fri' : ''}" style="--i:${i}" data-a="calday" data-id="${x.k}"><span class="num">${faDig(jal(d).d)}</span><u>${open ? '<s class="t"></s>' : ''}${x.bills.length ? '<s class="b"></s>' : ''}${x.events.length ? '<s class="e"></s>' : ''}${x.spent ? '<s class="m"></s>' : ''}</u></button>`;
  }
  const s = dayItems(keyDate(sel)), name = start.toLocaleDateString('fa-IR-u-ca-persian', { month: 'long', year: 'numeric' });
  const rows = [...s.events.map(e => '🎉 ' + e.title), ...s.bills.map(b => `سررسید ${b.title}: ${fmt(b.amt)}`), ...(s.spent ? [`خرج این روز: ${fmt(s.spent)} تومان`] : []), ...(s.tasks.length ? [`${fmt(s.tasks.length)} کار (${fmt(s.tasks.filter(t => t.done).length)} انجام شده)`] : [])];
  return `<div class="card"><div class="line" style="justify-content:space-between"><button class="ib" data-a="calnav" data-id="-1" aria-label="ماه قبل">›</button><h2 style="margin:0">${name}</h2><button class="ib" data-a="calnav" data-id="1" aria-label="ماه بعد">‹</button></div>
    <div class="cal">${cells}</div><div class="calkey"><span><s class="t"></s>کار</span><span><s class="b"></s>سررسید</span><span><s class="e"></s>مناسبت</span><span><s class="m"></s>خرج</span></div>
    ${rows.length ? `<div class="calsum">${rows.map(r => `<div>${esc(r)}</div>`).join('')}</div>` : ''}</div>`;
}
/* مرور شبانه */
function widgetNight() {
  const k = todayKey(), t = D.plan.tasks.filter(x => x.date === k), done = t.filter(x => x.done).length, left = t.length - done;
  const spent = D.entries.filter(e => e.type === 'out' && dkey(e.ts) === k).reduce((a, e) => a + e.amt, 0);
  const hb = D.plan.habits, dh = hb.filter(h => h.days[k]).length;
  const msg = t.length && !left ? 'همهٔ کارهای امروز انجام شد 👏' : left ? `${fmt(left)} کار مونده.` : 'امروز کاری ثبت نکردی.';
  return `<div class="card night"><h2>مرور شبانه</h2><div class="stats"><div class="stat"><span class="lbl">کارها</span><b class="num">${fmt(done)} از ${fmt(t.length)}</b></div><div class="stat"><span class="lbl">عادت‌ها</span><b class="num">${fmt(dh)} از ${fmt(hb.length)}</b></div><div class="stat"><span class="lbl">خرج امروز</span><b class="num money">${fmt(spent)}</b></div></div>
    <p class="hint">${msg}</p>${left ? '<button class="btn ghost sm" data-a="tomorrow">کارهای مونده بره فردا</button>' : ''}
    <div class="chips">${MOODS.map((n, i) => `<button class="fchip ${D.plan.mood[k] === i + 1 ? 'on' : ''}" data-a="nmood" data-id="${i + 1}">${n}</button>`).join('')}</div></div>`;
}
/* گزارش این ماه و پیش‌بینی ماه بعد */
function monthCard(m) {
  const start = m.c.start.getTime(), prevStart = cycleStartFor(start - DAY);
  const sum = (a, b) => D.entries.filter(e => e.type === 'out' && e.ts >= a && e.ts < b).reduce((s, e) => s + e.amt, 0);
  const cur = sum(start, Infinity), prev = sum(+prevStart, start);
  const bills = (D.plan.bills || []).filter(billActive), fixed = bills.reduce((a, b) => a + b.amt, 0), names = new Set(bills.map(b => b.title));
  const recent = D.entries.filter(e => e.type === 'out' && e.ts >= Date.now() - 30 * DAY && !names.has(e.note));
  const span = recent.length ? Math.max(7, Math.ceil((Date.now() - Math.min(...recent.map(e => e.ts))) / DAY)) : 30;
  const next = fixed + recent.reduce((a, e) => a + e.amt, 0) / span * 30;
  const top = Object.entries(m.byCat).sort((a, b) => b[1] - a[1])[0];
  const diff = prev ? Math.round((cur - prev) / prev * 100) : null;
  return `<div class="card hero"><h2>این ماه و ماه بعد</h2><div class="stats"><div class="stat"><span class="lbl">خرج این ماه</span><b class="num money">${fmt(cur)}</b></div><div class="stat"><span class="lbl">ماه قبل</span><b class="num money">${fmt(prev)}</b></div><div class="stat"><span class="lbl">پیش‌بینی ماه بعد</span><b class="num money">${fmt(Math.round(next / 1000) * 1000)}</b></div></div>
    <div class="insight ${diff > 0 ? 'bad' : ''}">${diff === null ? 'از ماه قبل داده‌ای نیست.' : diff > 0 ? `تا الان ${fmt(diff)}٪ بیشتر از کل ماه قبل خرج کردی.` : `تا الان ${fmt(-diff)}٪ کمتر از کل ماه قبله.`}${top ? ` بیشترین: ${catName(top[0])}.` : ''}</div>
    <p class="hint">پیش‌بینی = قسط و قبض‌ها + میانگین خرج ۳۰ روز اخیر؛ تقریبیه.</p></div>`;
}
const hideChip = () => `<button class="fchip ${hideAmt ? 'on' : ''}" data-a="hideamt">${hideAmt ? 'نمایش مبلغ‌ها' : 'مخفی کردن مبلغ‌ها'}</button>`;
document.addEventListener('click', ev => {
  const b = ev.target.closest && ev.target.closest('[data-a]'); if (!b) return;
  const a = b.dataset.a, id = b.dataset.id;
  if (a === 'calnav') { calOff += +id; render(); }
  else if (a === 'calday') { UI.pday = id === todayKey() ? null : id; render(); }
  else if (a === 'hideamt') { hideAmt = !hideAmt; try { localStorage.setItem('m4l7ki.hide', hideAmt ? '1' : '0'); } catch (e) {} document.body.classList.toggle('hideamt', hideAmt); render(); }
  else if (a === 'nmood') { D.plan.mood[todayKey()] = +id; persist(); render(); }
  else if (a === 'tomorrow') {
    const t = new Date(); t.setDate(t.getDate() + 1); const k = dkey(t);
    const moved = D.plan.tasks.filter(x => x.date === todayKey() && !x.done); moved.forEach(x => { x.date = k; }); persist(); render();
    toast('رفت برای فردا', () => { moved.forEach(x => { x.date = todayKey(); }); persist(); render(); });
  }
});
document.body.classList.toggle('hideamt', hideAmt);

/* ---------- پشتیبانی در تلگرام ---------- */
var SUPPORT_ID = 'm4l7ki';
var BOT_ID = 'm4l7ki_sync_bot';
const botBtns = () => `<div class="botbox"><h3>🤖 ربات و پشتیبانی</h3>
  <a class="btn" href="https://t.me/${BOT_ID}?start=buy" target="_blank" rel="noopener">🛒 خرید اشتراک و گرفتن کد</a>
  <a class="btn ghost" href="https://t.me/${BOT_ID}?start=group" target="_blank" rel="noopener">👥 عضویت گروه و تست رایگان</a>
  <a class="btn ghost" href="https://t.me/${SUPPORT_ID}" target="_blank" rel="noopener">💬 پیام به پشتیبانی</a>
  <button class="btn ghost sm" data-a="copybot">کپی آیدی ربات: <bdi dir="ltr">@${BOT_ID}</bdi></button>
  <button class="btn ghost sm" data-a="copysup">کپی آیدی پشتیبانی: <bdi dir="ltr">@${SUPPORT_ID}</bdi></button></div>`;
const TGICO = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 4L3 11l6 2 2 6 3-4 5 4 2-15zM9 13l8-6-6 8"/></svg>';
const tgBtn = cls => SUPPORT_ID ? `<button class="ib sup ${cls || ''}" data-a="support" aria-label="ارتباط با پشتیبان">${TGICO}</button>` : '';
function supportSheet() {
  const msg = encodeURIComponent(`سلام، برای فعال‌سازی M4L7KI. کد دستگاه من: ${LIC.id}`);
  admBox(`<h2>ارتباط با پشتیبان</h2><p class="hint">کد دستگاهت (بزن تا کپی بشه):</p><button class="devid" data-a="copyid" dir="ltr">${LIC.id}</button>
    <a class="btn" href="https://t.me/${SUPPORT_ID}?text=${msg}" target="_blank" rel="noopener">پیام به مالک در تلگرام</a>
    <button class="btn ghost" data-a="copysup">کپی آیدی @${SUPPORT_ID}</button>`);
}
/* ---------- کارت‌ها و کیف پول ---------- */
function viewCards(m) {
  const l = D.plan.cards || [], sum = l.reduce((a, c) => a + c.bal, 0);
  return head(m) + `<div class="card hero"><div class="lbl">جمع موجودی کارت‌ها</div><div class="big num">${fmt(sum)}<small>تومان</small></div><button class="btn" data-a="cardnew">＋ کارت یا کیف پول</button></div>
    <div class="card"><h2>کارت‌ها</h2>${l.length ? l.map(c => `<div class="ob"><div class="main"><b>${esc(c.name)}</b><span class="sub">موجودی رو خودت به‌روز می‌کنی</span></div><div class="side"><b class="num">${fmt(c.bal)}</b><span class="line"><button class="btn ghost sm" data-a="cardedit" data-id="${c.id}">ویرایش</button></span></div></div>`).join('') : '<div class="empty">کارت بانکی، نقد یا کیف پولت رو اضافه کن.</div>'}</div>`;
}
function cardSheet(id) {
  const c = (D.plan.cards || []).find(x => x.id === id);
  sheet(c ? 'ویرایش کارت' : 'کارت جدید', fld('c-name', 'اسم (مثلاً ملت، نقد)', `value="${esc(c ? c.name : '')}"`) + fld('c-bal', 'موجودی (تومان)', `inputmode="numeric" value="${c ? c.bal : ''}"`) +
    `<div class="line"><button class="btn" data-a="cardsave" data-id="${c ? c.id : ''}">ذخیره</button>${c ? `<button class="btn danger" data-a="carddel" data-id="${c.id}">حذف</button>` : ''}<button class="btn ghost" data-a="eclose">بستن</button></div>`);
}
/* ---------- چک‌لیست‌ها ---------- */
function listTemplates() { return { 'سفر': ['کارت ملی', 'شارژر', 'دارو', 'لباس', 'بلیط', 'پول نقد'], 'خروج از خونه': ['کلید', 'کیف پول', 'گوشی', 'گاز خاموش', 'چراغ‌ها'], 'خرید خونه': ['نون', 'شیر', 'تخم‌مرغ', 'برنج', 'روغن'], 'امتحان': ['خودکار', 'کارت ورود', 'ماشین‌حساب', 'آب'] }; }
function listsCard() {
  const l = D.plan.lists || [];
  return `<div class="card"><h2>چک‌لیست‌ها</h2><div class="chips">${Object.keys(listTemplates()).map(n => `<button class="fchip" data-a="ltpl" data-id="${n}">＋ ${n}</button>`).join('')}<button class="fchip" data-a="lnew">＋ دلخواه</button></div>
    ${l.map(x => { const d = x.items.filter(i => i.done).length; return `<details class="chl" ${x.open ? 'open' : ''} data-lid="${x.id}"><summary>${esc(x.title)} <span class="num">${fmt(d)}/${fmt(x.items.length)}</span></summary>${x.items.map((i, n) => `<div class="task ${i.done ? 'done' : ''}"><button class="chk ${i.done ? 'on' : ''}" data-a="ltog" data-id="${x.id}" data-i="${n}" aria-label="انجام شد"></button><span class="note">${esc(i.t)}</span></div>`).join('')}<div class="line"><button class="btn ghost sm" data-a="ladd" data-id="${x.id}">＋ مورد</button><button class="btn ghost sm" data-a="lreset" data-id="${x.id}">از نو</button><button class="btn danger sm" data-a="ldel" data-id="${x.id}">حذف</button></div></details>`; }).join('')}</div>`;
}
/* ---------- ماشین من ---------- */
function carCard() {
  const c = D.plan.car;
  if (!c) return '<div class="card"><h2>ماشین من <button class="lnk" data-a="caredit">تنظیم</button></h2><div class="empty">کیلومتر، تعویض روغن و بیمه رو ثبت کن تا حسابش دستت باشه.</div></div>';
  const oil = c.oil ? c.oil - c.km : null, days = k => k ? xDaysTo(k) : null, st = (label, v, unit, warn) => v === null ? '' : `<div class="stat ${v <= warn ? 'bad' : ''}"><span class="lbl">${label}</span><b class="num">${v < 0 ? 'گذشته' : fmt(v) + ' ' + unit}</b></div>`;
  return `<div class="card"><h2>ماشین من <button class="lnk" data-a="caredit">ویرایش</button></h2><p class="hint">کیلومتر فعلی: ${fmt(c.km)}</p><div class="stats">${st('تا تعویض روغن', oil, 'کیلومتر', 500)}${st('تا بیمه', days(c.ins), 'روز', 15)}${st('تا معاینه فنی', days(c.insp), 'روز', 15)}</div></div>`;
}
function keyToJal(k) { if (!k) return ''; const j = jal(keyDate(k)); return `${j.y}/${j.m}/${j.d}`; }
function carSheet() {
  const c = D.plan.car || {};
  sheet('ماشین من', fld('r-km', 'کیلومتر فعلی', `inputmode="numeric" value="${c.km || ''}"`) + fld('r-oil', 'کیلومتر تعویض روغن بعدی', `inputmode="numeric" value="${c.oil || ''}"`) + fld('r-ins', 'تاریخ تموم شدن بیمه (مثلاً ۱۴۰۶/۳/۱۵)', `value="${keyToJal(c.ins)}"`) + fld('r-insp', 'تاریخ معاینه فنی', `value="${keyToJal(c.insp)}"`) +
    '<div class="line"><button class="btn" data-a="carsave">ذخیره</button><button class="btn ghost" data-a="eclose">بستن</button></div>');
}
document.addEventListener('toggle', ev => { const id = ev.target.dataset && ev.target.dataset.lid; if (!id) return; const x = (D.plan.lists || []).find(v => v.id === id); if (x && x.open !== ev.target.open) { x.open = ev.target.open; persist(); } }, true);
document.addEventListener('click', ev => {
  const b = ev.target.closest && ev.target.closest('[data-a]'); if (!b) return;
  const a = b.dataset.a, id = b.dataset.id, L = () => (D.plan.lists || []).find(v => v.id === id);
  const addList = (title, items) => { (D.plan.lists = D.plan.lists || []).unshift({ id: uid(), title, open: true, items: items.map(t => ({ t, done: false })) }); persist(); render(); };
  if (a === 'support') supportSheet();
  else if (a === 'copysup') copyText('@' + SUPPORT_ID);
  else if (a === 'copybot') copyText('@' + BOT_ID);
  else if (a === 'cardnew') cardSheet();
  else if (a === 'cardedit') cardSheet(id);
  else if (a === 'cardsave') {
    const name = $('#c-name').value.trim(), bal = intOf($('#c-bal').value) || 0; if (!name) { toast('اسم کارت رو بنویس'); return; }
    D.plan.cards = D.plan.cards || []; const c = D.plan.cards.find(x => x.id === id);
    if (c) Object.assign(c, { name, bal }); else D.plan.cards.push({ id: uid(), name, bal });
    persist(); closeSheet(); render();
  }
  else if (a === 'carddel') twoStep('carddel', b, 'مطمئنی؟', () => { D.plan.cards = D.plan.cards.filter(x => x.id !== id); closeSheet(); persist(); render(); });
  else if (a === 'ltpl') addList(id, listTemplates()[id]);
  else if (a === 'lnew') sheet('چک‌لیست جدید', fld('l-title', 'اسم لیست') + '<div class="line"><button class="btn" data-a="lnewok">ساخت</button><button class="btn ghost" data-a="eclose">بستن</button></div>');
  else if (a === 'lnewok') { const t = $('#l-title').value.trim(); if (t) { closeSheet(); addList(t, []); } }
  else if (a === 'ladd') sheet('مورد جدید', fld('l-item', 'چی؟') + `<div class="line"><button class="btn" data-a="laddok" data-id="${id}">افزودن</button><button class="btn ghost" data-a="eclose">بستن</button></div>`);
  else if (a === 'laddok') { const x = L(), t = $('#l-item').value.trim(); if (x && t) { x.items.push({ t, done: false }); x.open = true; persist(); closeSheet(); render(); } }
  else if (a === 'ltog') { const x = L(); if (x) { const i = x.items[+b.dataset.i]; i.done = !i.done; persist(); render(); if (i.done && x.items.every(v => v.done)) burst(); } }
  else if (a === 'lreset') { const x = L(); if (x) { x.items.forEach(i => { i.done = false; }); persist(); render(); } }
  else if (a === 'ldel') twoStep('ldel' + id, b, 'حذف؟', () => { D.plan.lists = D.plan.lists.filter(v => v.id !== id); persist(); render(); });
  else if (a === 'caredit') carSheet();
  else if (a === 'carsave') {
    const km = intOf($('#r-km').value) || 0, oil = intOf($('#r-oil').value) || 0, it = $('#r-ins').value.trim(), pt = $('#r-insp').value.trim(), ins = it ? jalToKey(it) : '', insp = pt ? jalToKey(pt) : '';
    if ((it && !ins) || (pt && !insp)) { toast('تاریخ رو مثل ۱۴۰۶/۳/۱۵ بنویس (تاریخ آینده)'); return; }
    D.plan.car = { km, oil, ins, insp }; persist(); closeSheet(); render();
  }
});

/* ===================== جعبه‌ابزار m4l7ki ===================== */
const XKEY = 'm4l7ki.x', PHKEY = 'm4l7ki.ph';
const XDEF = { lists: {}, why: {}, wait: [], hist: {}, journal: [], projects: [], vault: null, vpw: null, pin: null, usedR: {}, silent: false, tgOnly: '', fav: {}, sms: {}, smsAuto: false, smsSince: 0, qs: [], recent: [], count: 0, nightly: false, nightAt: '', w52: null, days: [], round: null, assets: [], focus: [], fired: {}, emer: null };
let X = JSON.parse(JSON.stringify(XDEF)), XS = {};
function xClean(r) {
  const o = JSON.parse(JSON.stringify(XDEF));
  if (!r || typeof r !== 'object') return o;
  for (const k in o) {
    const v = r[k]; if (v === undefined || v === null) continue;
    if (Array.isArray(o[k])) { if (Array.isArray(v)) o[k] = v.filter(x => x && typeof x === 'object').slice(-2000); }
    else if (o[k] === null || typeof o[k] === typeof v) o[k] = v;
  }
  return o;
}
try { X = xClean(JSON.parse(localStorage.getItem(XKEY) || 'null')); } catch (e) {}
function xSave() { try { localStorage.setItem(XKEY, JSON.stringify(X)); return true; } catch (e) { toast('ذخیره نشد؛ حافظه پره'); return false; } }
function xExport(plain) { const o = Object.assign({}, X); delete o.pin; delete o.fired; delete o.usedR; if (plain) { delete o.vault; delete o.vpw; } return o; }
function xRestore(r) { const { pin, vault, vpw, usedR } = X; X = xClean(r); X.pin = pin; X.usedR = usedR; if (!X.vault) { X.vault = vault; X.vpw = vpw; } xSave(); }
const xList = k => Array.isArray(X.lists[k]) ? X.lists[k] : (X.lists[k] = []);
const xNum = s => Number(norm(String(s || '')).replace(/[^\d.]/g, '')) || 0;
const xVal = id => { const e = document.getElementById(id); return e ? e.value.trim() : ''; };
const xBtn = (act, label, id, cls) => `<button class="btn ${cls || 'sm'}" data-x="${act}" data-id="${id === undefined ? '' : id}">${label}</button>`;
const xRow = (title, sub, side) => `<div class="ob"><div class="main"><b>${title}</b>${sub ? `<span class="sub">${sub}</span>` : ''}</div><div class="side">${side || ''}</div></div>`;
const xEmpty = t => `<div class="empty">${t}</div>`;
const xSel = (id, label, opts) => `<div class="field"><label for="${id}">${label}</label><select id="${id}">${opts.map(o => `<option value="${o[0]}">${o[1]}</option>`).join('')}</select></div>`;
function xOpen(title, body) { sheet(title, `<div class="xbody">${XS.cur ? xBtn('fav', X.fav[XS.cur] ? '⭐ تو محبوب‌هاست' : '☆ افزودن به محبوب‌ها', '', 'ghost sm') + xBtn('hub', '↩︎ همهٔ ابزارها', '', 'ghost sm') : ''}${body}</div><button class="btn ghost" data-a="eclose">بستن</button>`); }
const xOuts = (from, to) => D.entries.filter(e => e.type === 'out' && e.ts >= from && e.ts < to);
const xSum = l => l.reduce((a, e) => a + e.amt, 0);

/* ---------- لیست‌های ساده ---------- */
const XL = {
  price: { n: 'مقایسه قیمت', f: [['t', 'جنس'], ['s', 'فروشگاه'], ['p', 'قیمت (تومان)', 'num']] },
  rules: { n: 'قوانین من', f: [['t', 'قانون (مثلاً بعد از ۱۲ شب خرید نکنم)']] },
  follow: { n: 'پیگیری آدم‌ها', f: [['t', 'اسم'], ['p', 'هر چند روز سراغش رو بگیرم؟', 'num']] },
  book: { n: 'دفترچه راهنما', f: [['t', 'عنوان'], ['s', 'توضیح', 'area']] },
  inv: { n: 'موجودی خونه', f: [['t', 'وسیله'], ['p', 'تعداد', 'num'], ['s', 'کجاست؟']] },
  meals: { n: 'برنامه غذایی', f: [['d', 'روز', 'day'], ['t', 'وعده و غذا']] },
  health: { n: 'دفتر سلامت', f: [['p', 'خواب (ساعت)', 'num'], ['w', 'آب (لیوان)', 'num'], ['t', 'یادداشت']] },
  remind: { n: 'یادآور رفتاری', f: [['t', 'چی یادت بندازم؟ (مثلاً آب بخور)'], ['s', 'ساعت', 'time']] }
};
const XDAYS = ['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه'];
function xField(f) {
  const [k, label, type] = f, id = 'x-' + k;
  if (type === 'day') return xSel(id, label, XDAYS.map(d => [d, d]));
  if (type === 'jdate') return fld(id, label, 'dir="ltr" placeholder="1405/10/09"');
  if (type === 'area') return `<div class="field"><label for="${id}">${label}</label><textarea id="${id}" rows="3"></textarea></div>`;
  return fld(id, label, type === 'num' ? 'inputmode="decimal"' : type === 'time' ? 'type="time"' : '');
}
function xListView(k) {
  if (XL[k].g) return xGen(k);
  const def = XL[k], l = xList(k).slice().reverse(), today = todayKey();
  let rows = '', top = '';
  if (k === 'price') {
    const best = {}; l.forEach(i => { const g = searchNorm(i.t); if (!best[g] || i.p < best[g]) best[g] = i.p; });
    rows = l.map(i => xRow(esc(i.t) + (i.p === best[searchNorm(i.t)] ? ' ✅ ارزون‌ترین' : ''), esc(i.s) + ' · ' + fmt(i.p), xBtn('del:' + k, '×', i.id))).join('');
  } else if (k === 'rules') {
    rows = l.map(i => xRow(esc(i.t), `رعایت‌شده: ${fmt((i.ok || []).length)} روز`, xBtn('tick', (i.ok || []).includes(today) ? '✅' : 'امروز رعایت شد', i.id) + xBtn('del:' + k, '×', i.id))).join('');
  } else if (k === 'follow') {
    rows = l.map(i => { const gone = i.last ? Math.floor((Date.now() - i.last) / DAY) : null, due = gone === null || (i.p && gone >= i.p);
      return xRow(esc(i.t) + (due ? ' 🔔' : ''), gone === null ? 'هنوز ثبت نشده' : `${fmt(gone)} روز پیش`, xBtn('seen', 'سراغشو گرفتم', i.id) + xBtn('del:' + k, '×', i.id)); }).join('');
  } else if (k === 'inv') {
    rows = l.map(i => xRow(esc(i.t) + (i.p <= 1 ? ' ⚠️' : ''), `${fmt(i.p)} عدد${i.s ? ' · ' + esc(i.s) : ''}`, xBtn('inc', '＋', i.id) + xBtn('dec', '−', i.id) + xBtn('del:' + k, '×', i.id))).join('');
  } else if (k === 'meals') {
    rows = XDAYS.map(d => { const x = l.filter(i => i.d === d); return x.length ? `<div class="lbl">${d}</div>` + x.map(i => xRow(esc(i.t), '', xBtn('del:' + k, '×', i.id))).join('') : ''; }).join('');
  } else if (k === 'health') {
    const wk = l.filter(i => Date.now() - i.ts < 7 * DAY), sl = wk.filter(i => i.p);
    if (sl.length) top = `<div class="insight">میانگین خواب هفته: ${fmt(Math.round(sl.reduce((a, i) => a + i.p, 0) / sl.length))} ساعت</div>`;
    rows = l.slice(0, 30).map(i => xRow(fmtDay(new Date(i.ts)), [i.p ? 'خواب ' + fmt(i.p) : '', i.w ? 'آب ' + fmt(i.w) : '', esc(i.t || '')].filter(Boolean).join(' · '), xBtn('del:' + k, '×', i.id))).join('');
  } else if (k === 'remind') {
    top = '<p class="hint">یادآورها وقتی برنامه بازه کار می‌کنن.</p>';
    rows = l.map(i => xRow(esc(i.t), 'هر روز ' + faDig(i.s), xBtn('del:' + k, '×', i.id))).join('');
  } else rows = l.map(i => xRow(esc(i.t), esc(i.s || ''), xBtn('del:' + k, '×', i.id))).join('');
  xOpen(def.n, top + def.f.map(xField).join('') + xBtn('add:' + k, 'اضافه کن', '', ' ') + (rows || xEmpty('هنوز چیزی ثبت نشده.')));
}
function xAdd(k) {
  const it = { id: uid(), ts: Date.now() };
  XL[k].f.forEach(([key, , type]) => { const v = xVal('x-' + key); it[key] = type === 'num' ? xNum(v) : type === 'jdate' ? norm(v).replace(/\s/g, '') : v.slice(0, 600); });
  if (k === 'health') { if (!it.p && !it.w && !it.t) return toast('یه چیزی وارد کن'); }
  else if (!it.t) return toast('اول اسم یا متن رو بنویس');
  const bad = XL[k].f.find(([key, , type]) => type === 'jdate' && !jDate(it[key]));
  if (bad) return toast('تاریخ رو شمسی بنویس، مثل ۱۴۰۵/۱۰/۰۹');
  if (XL[k].every && !(it.p > 0)) return toast('بنویس هر چند روز');
  if (k === 'price' && !it.p) return toast('قیمت رو وارد کن');
  if (k === 'remind' && !it.s) return toast('ساعت رو انتخاب کن');
  xList(k).push(it); if (xSave()) xListView(k);
}
setInterval(() => {
  const d = new Date(), hm = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'), k = todayKey();
  xList('remind').forEach(r => { if (r.s === hm && X.fired[r.id] !== k) { X.fired[r.id] = k; xSave(); toast('🔔 ' + r.t); showNotif('یادآور', r.t, 'x' + r.id); } });
}, 20000);

/* ---------- مشاور خرید ---------- */
function xAdvisor(result) {
  const wait = X.wait.map(w => { const ready = Date.now() - w.ts >= DAY; return xRow(esc(w.t), fmt(w.p) + ' · ' + (ready ? '۲۴ ساعت گذشت؛ هنوز می‌خوایش؟' : 'تا ' + fmt(Math.ceil((DAY - (Date.now() - w.ts)) / 3600000)) + ' ساعت دیگه صبر کن'), xBtn('unwait', ready ? 'تصمیم گرفتم' : '×', w.id)); }).join('');
  xOpen('مشاور خرید', fld('x-t', 'چی می‌خوای بخری؟') + fld('x-p', 'قیمت (تومان)', 'inputmode="numeric"') + xBtn('advise', 'بررسی کن', '', ' ') + (result || '') + (wait ? '<div class="lbl">لیست صبر ۲۴ ساعته</div>' + wait : ''));
}
function xAdvise() {
  const t = xVal('x-t') || 'خرید', p = xNum(xVal('x-p')); if (!p) return toast('قیمت رو وارد کن');
  const m = compute(), after = m.balance - m.reserve - p, daily = Math.max(0, after) / Math.max(1, m.c.left);
  const verdict = after < 0 ? '🔴 الان نخر؛ از پول ضروری برمی‌داری.' : p > (m.balance - m.reserve) * 0.3 ? '🟡 احتیاط کن؛ بخش بزرگی از پول آزادته.' : '🟢 از نظر بودجه مشکلی نیست.';
  XS.adv = { t, p };
  xAdvisor(`<div class="insight">${verdict}<br>بعد از خرید، روزی حدود ${fmt(daily)} تومان تا واریز بعدی داری.</div>` + xBtn('wait', 'بذار تو لیست صبر', '', 'ghost sm'));
}

/* ---------- بودجه انتقالی و پس‌انداز خرد ---------- */
function xRollover() {
  const cur = cycleInfo(new Date()), prev = cycleInfo(new Date(cur.start.getTime() - DAY / 2));
  const last = xOuts(prev.start.getTime(), cur.start.getTime()), now = xOuts(cur.start.getTime(), Date.now() + DAY);
  if (!D.settings.income) return xOpen('بودجه انتقالی', xEmpty('اول مبلغ واریزی رو تو «بیشتر» وارد کن.'));
  const rows = CATS.map(c => { const base = D.settings.income * pct(c.id) / 100; if (!base) return '';
    const carry = last.length ? Math.max(0, base - xSum(last.filter(e => e.cat === c.id))) : 0, spent = xSum(now.filter(e => e.cat === c.id)), left = base + carry - spent;
    return xRow(c.name, `بودجه ${fmt(base)}${carry ? ' + ' + fmt(carry) + ' از ماه قبل' : ''}`, `<b class="num">${left >= 0 ? fmt(left) + ' مونده' : fmt(-left) + ' بیشتر'}</b>`); }).join('');
  xOpen('بودجه انتقالی', '<p class="hint">هر چی ماه قبل از یه دسته مونده، به همین ماه اضافه می‌شه.</p>' + (rows || xEmpty('اول سهم دسته‌ها رو تنظیم کن.')));
}
function xRound() {
  const r = X.round;
  if (!r) return xOpen('پس‌انداز خرد', '<p class="hint">هر خرج رو به بالا گرد می‌کنیم و اختلافش رو پس‌انداز حساب می‌کنیم. مثلاً ۸۳ هزار می‌شه ۹۰ هزار و ۷ هزار کنار می‌ره.</p>' + xSel('x-step', 'گرد کن به', [[10000, '۱۰ هزار'], [50000, '۵۰ هزار'], [100000, '۱۰۰ هزار']]) + xBtn('roundon', 'شروع', '', ' '));
  const list = xOuts(r.since, Date.now() + DAY), saved = list.reduce((a, e) => a + (Math.ceil(e.amt / r.step) * r.step - e.amt), 0);
  xOpen('پس‌انداز خرد', `<div class="big num">${fmt(saved)}<small>تومان</small></div><p class="hint">از ${fmt(list.length)} خرج، از ${fmtDay(new Date(r.since))}. این مبلغ رو می‌تونی کنار بذاری.</p>` + xBtn('roundoff', 'خاموش کن', '', 'ghost'));
}

/* ---------- دلیل خرج ---------- */
const XWHY = { need: 'ضروری', want: 'دلم خواست', habit: 'عادت', forced: 'مجبور شدم' };
function xWhy() {
  const outs = D.entries.filter(e => e.type === 'out'), todo = outs.filter(e => !X.why[e.id]).slice(-8).reverse();
  const since = cycleInfo(new Date()).start.getTime(), tot = {};
  outs.filter(e => e.ts >= since && X.why[e.id]).forEach(e => { tot[X.why[e.id]] = (tot[X.why[e.id]] || 0) + e.amt; });
  const sum = Object.keys(tot).map(k => xRow(XWHY[k], '', fmt(tot[k]))).join('');
  xOpen('دلیل خرج', (sum ? '<div class="lbl">این ماه</div>' + sum : '') + '<div class="lbl">چرا خرج کردی؟</div>' +
    (todo.map(e => xRow(esc(e.note || catName(e.cat)), fmt(e.amt) + ' · ' + fmtDay(new Date(e.ts)), '') + `<div class="line">${Object.keys(XWHY).map(k => xBtn('why:' + k, XWHY[k], e.id, 'ghost sm')).join('')}</div>`).join('') || xEmpty('خرج بدون دلیل نداری.')));
}

/* ---------- گزارش، حال و خرج، سال من ---------- */
function xReport(days) {
  days = days || 7;
  const end = midnight(new Date()).getTime() + DAY, a = xOuts(end - days * DAY, end), b = xOuts(end - 2 * days * DAY, end - days * DAY);
  const inn = D.entries.filter(e => e.type === 'in' && e.ts >= end - days * DAY), cats = {};
  a.forEach(e => { cats[e.cat] = (cats[e.cat] || 0) + e.amt; });
  const diff = xSum(b) ? Math.round((xSum(a) - xSum(b)) / xSum(b) * 100) : null;
  XS.rep = `گزارش ${days === 7 ? 'هفتگی' : 'ماهانه'} m4l7ki\nخرج: ${fmt(xSum(a))}\nواریزی: ${fmt(xSum(inn))}\nمیانگین روزانه: ${fmt(xSum(a) / days)}`;
  xOpen('گزارش', `<div class="filters"><button class="fchip ${days === 7 ? 'on' : ''}" data-x="report" data-id="7">هفتگی</button><button class="fchip ${days === 30 ? 'on' : ''}" data-x="report" data-id="30">ماهانه</button></div>` +
    xRow('خرج', diff === null ? '' : diff > 0 ? `${fmt(diff)}٪ بیشتر از دوره قبل` : `${fmt(-diff)}٪ کمتر از دوره قبل`, fmt(xSum(a))) + xRow('واریزی', '', fmt(xSum(inn))) + xRow('میانگین روزانه', '', fmt(xSum(a) / days)) +
    Object.keys(cats).sort((p, q) => cats[q] - cats[p]).map(c => xRow(catName(c), '', fmt(cats[c]))).join('') +
    (a.length ? '<div class="lbl">بزرگ‌ترین خرج‌ها</div>' + a.slice().sort((p, q) => q.amt - p.amt).slice(0, 3).map(e => xRow(esc(e.note || catName(e.cat)), fmtDay(new Date(e.ts)), fmt(e.amt))).join('') : '') + xBtn('copyrep', 'کپی گزارش', '', 'ghost'));
}
function xMood() {
  const g = {};
  Object.entries(D.plan.mood || {}).forEach(([k, v]) => { if (!v) return; const s = midnight(keyDate(k)).getTime(); (g[v] = g[v] || []).push(xSum(xOuts(s, s + DAY))); });
  const names = { 1: '😞 خیلی بد', 2: '🙁 بد', 3: '😐 معمولی', 4: '🙂 خوب', 5: '😄 عالی' };
  const rows = Object.keys(g).sort().map(v => xRow(names[v] || 'حال ' + fmt(+v), `${fmt(g[v].length)} روز`, 'میانگین ' + fmt(g[v].reduce((a, b) => a + b, 0) / g[v].length))).join('');
  xOpen('حال و خرج', rows || xEmpty('از داشبورد یا «برنامه» حال هر روزت رو ثبت کن تا ارتباطش با خرجت معلوم بشه.'));
}
function xYear() {
  const y = jal(new Date()).y, mine = D.entries.filter(e => jal(new Date(e.ts)).y === y), outs = mine.filter(e => e.type === 'out'), cats = {};
  outs.forEach(e => { cats[e.cat] = (cats[e.cat] || 0) + e.amt; });
  const top = Object.keys(cats).sort((a, b) => cats[b] - cats[a])[0], big = outs.slice().sort((a, b) => b.amt - a.amt)[0];
  const done = D.plan.tasks.filter(t => t.done && jal(keyDate(t.date)).y === y).length, fm = X.focus.filter(f => jal(new Date(f.ts)).y === y).reduce((a, f) => a + f.m, 0);
  xOpen(`سال ${faDig(y)} من`, `<div class="big num">${fmt(xSum(outs))}<small>تومان خرج</small></div>` + xRow('واریزی', '', fmt(xSum(mine.filter(e => e.type === 'in')))) + xRow('تعداد ثبت‌ها', '', fmt(mine.length)) +
    (top ? xRow('بیشترین دسته', catName(top), fmt(cats[top])) : '') + (big ? xRow('بزرگ‌ترین خرج', esc(big.note || catName(big.cat)), fmt(big.amt)) : '') + xRow('کارهای انجام‌شده', '', fmt(done)) + xRow('دقیقه تمرکز', '', fmt(fm)) + xRow('خاطرات دفتر سیاه', '', fmt(X.journal.length)));
}

/* ---------- خط زمان و دفتر سیاه ---------- */
function xTimeline() {
  const ev = [];
  D.entries.slice(-60).forEach(e => ev.push([e.ts, (e.type === 'in' ? '🟢 واریزی ' : '🔴 خرج ') + fmt(e.amt), e.note || catName(e.cat)]));
  D.plan.tasks.filter(t => t.done).slice(-30).forEach(t => ev.push([keyDate(t.date).getTime(), '✅ ' + t.title, 'کار انجام‌شده']));
  X.journal.slice(-30).forEach(j => ev.push([j.ts, '📓 ' + j.t.slice(0, 60), 'دفتر سیاه']));
  X.focus.slice(-20).forEach(f => ev.push([f.ts, '🎯 تمرکز ' + fmt(f.m) + ' دقیقه', '']));
  xOpen('خط زمان', ev.sort((a, b) => b[0] - a[0]).slice(0, 80).map(x => xRow(esc(x[1]), esc(x[2]) + ' · ' + fmtDay(new Date(x[0])))).join('') || xEmpty('هنوز اتفاقی ثبت نشده.'));
}
function xJournal() {
  xOpen('دفتر سیاه', '<p class="hint">هر چی ثبت کنی، با تاریخ می‌مونه و ویرایش نمی‌شه.</p><div class="field"><label for="x-j">امروز چی شد؟</label><textarea id="x-j" rows="4"></textarea></div>' + xBtn('jadd', 'ثبت', '', ' ') +
    (X.journal.slice().reverse().slice(0, 60).map(j => `<div class="ob"><div class="main"><span class="sub">${fmtDay(new Date(j.ts))} · ${fmtTime(new Date(j.ts))}</span><div style="white-space:pre-wrap">${esc(j.t)}</div></div></div>`).join('') || xEmpty('خالیه.')));
}

/* ---------- پروژه مرحله‌ای (وابستگی کارها) ---------- */
function xProjects() {
  xOpen('پروژه مرحله‌ای', fld('x-t', 'اسم پروژه') + '<div class="field"><label for="x-s">مرحله‌ها (هر خط یکی، به ترتیب)</label><textarea id="x-s" rows="4"></textarea></div>' + xBtn('padd', 'ساخت', '', ' ') +
    X.projects.map(p => { const done = p.steps.filter(s => s.done).length;
      return `<div class="lbl">${esc(p.t)} — ${fmt(done)} از ${fmt(p.steps.length)} ${done === p.steps.length ? '🏆' : ''}</div>` + p.steps.map((s, i) => xRow((s.done ? '✅ ' : i === done ? '▶️ ' : '🔒 ') + esc(s.t), '', i === done ? xBtn('pdone', 'انجام شد', p.id) : '')).join('') + xBtn('pdel', 'حذف پروژه', p.id, 'ghost sm'); }).join(''));
}

/* ---------- خرید هوشمند ---------- */
function xSmart() {
  const have = new Set((D.plan.shop || []).filter(s => !s.done).map(s => s.text));
  (D.plan.shop || []).forEach(s => { if (s.text && !X.hist[s.text]) X.hist[s.text] = 1; });
  const top = Object.keys(X.hist).filter(t => !have.has(t)).sort((a, b) => X.hist[b] - X.hist[a]).slice(0, 20);
  XS.smart = top;
  xOpen('خرید هوشمند', '<p class="hint">چیزهایی که بیشتر می‌خری. با صدا هم می‌تونی بگی: «نون رو به لیست خرید اضافه کن».</p>' + (top.map((t, i) => xRow(esc(t), fmt(X.hist[t]) + ' بار', xBtn('sadd', '＋ لیست', i))).join('') || xEmpty('بعد از چند بار خرید، پیشنهادها اینجا میان.')));
}
const _addShop = addShop;
addShop = function (text, fromVoice) { const t = String(text || '').trim().slice(0, 160); if (t) { X.hist[t] = (X.hist[t] || 0) + 1; xSave(); } return _addShop(text, fromVoice); };

/* ---------- دارایی با قیمت زنده ---------- */
function xPrice(id) { const v = M.vals[id]; if (!v) return 0; const d = MK.find(m => m.id === id); return d && d.u === 'دلار' ? v.p * (M.vals.usd ? M.vals.usd.p : 0) : v.p; }
function xAssets() {
  let total = 0;
  const rows = X.assets.map(a => { const v = a.q * xPrice(a.k); total += v; const d = MK.find(m => m.id === a.k); return xRow(d ? d.n : a.k, 'مقدار: ' + a.q.toLocaleString('fa-IR'), (v ? fmt(v) : 'قیمت نیومده') + ' ' + xBtn('adel', '×', a.id)); }).join('');
  const bal = compute().balance, inUsd = xPrice('usd') ? bal / xPrice('usd') : 0, inGold = xPrice('g18') ? bal / xPrice('g18') : 0;
  xOpen('دارایی‌ها', `<div class="big num">${fmt(total)}<small>تومان</small></div>` + (bal > 0 && (inUsd || inGold) ? `<div class="insight">باقی‌مونده پولت: ${inUsd ? '≈ ' + fmt(inUsd) + ' دلار' : ''} ${inGold ? '≈ ' + inGold.toLocaleString('fa-IR', { maximumFractionDigits: 2 }) + ' گرم طلا' : ''}</div>` : '') +
    xSel('x-k', 'نوع', MK.map(m => [m.id, m.n])) + fld('x-q', 'مقدار (گرم، عدد، دلار…)', 'inputmode="decimal"') + xBtn('aadd', 'اضافه کن', '', ' ') + rows + '<p class="hint">قیمت‌ها از بخش «بازار» میان. یه بار بازار رو باز کن تا به‌روز بشه.</p>');
}

/* ---------- ابزار حساب ---------- */
function xLoan(res) { xOpen('حساب قسط وام', fld('x-a', 'مبلغ وام (تومان)', 'inputmode="numeric"') + fld('x-r', 'سود سالانه (٪)', 'inputmode="decimal" value="23"') + fld('x-n', 'تعداد ماه', 'inputmode="numeric" value="12"') + xBtn('loan', 'حساب کن', '', ' ') + (res || '')); }
function xLoanCalc() {
  const a = xNum(xVal('x-a')), r = xNum(xVal('x-r')) / 1200, n = Math.floor(xNum(xVal('x-n'))); if (!a || !n || n > 600) return toast('مبلغ و تعداد ماه رو درست وارد کن');
  const pay = r ? a * r * Math.pow(1 + r, n) / (Math.pow(1 + r, n) - 1) : a / n, keep = [xVal('x-a'), xVal('x-r'), xVal('x-n')];
  xLoan(`<div class="insight">قسط ماهانه: <b>${fmt(pay)}</b><br>کل بازپرداخت: ${fmt(pay * n)}<br>سود کل: ${fmt(pay * n - a)}</div>`);
  ['x-a', 'x-r', 'x-n'].forEach((id, i) => { document.getElementById(id).value = keep[i]; });
}
function xDong(res) { xOpen('دنگ و دونگ', '<div class="field"><label for="x-d">هر خط: اسم و مبلغی که داده (کسی که هیچی نداده: فقط اسم)</label><textarea id="x-d" rows="5" placeholder="علی ۵۰۰۰۰۰&#10;رضا&#10;من ۲۰۰۰۰۰"></textarea></div>' + xBtn('dong', 'تقسیم کن', '', ' ') + (res || '')); }
function xDongCalc() {
  const text = xVal('x-d');
  const p = text.split('\n').map(l => norm(l)).filter(Boolean).map(l => { const m = l.match(/^(.*?)\s*(\d+)?$/); return { n: (m[1] || '').trim(), a: +m[2] || 0 }; }).filter(x => x.n);
  if (p.length < 2) return toast('حداقل دو نفر بنویس');
  const share = p.reduce((s, x) => s + x.a, 0) / p.length, debt = p.map(x => ({ n: x.n, v: x.a - share })), give = debt.filter(x => x.v < -0.5), take = debt.filter(x => x.v > 0.5).sort((a, b) => b.v - a.v), out = [];
  give.forEach(g => { let need = -g.v; take.forEach(t => { if (need > 0.5 && t.v > 0.5) { const x = Math.min(need, t.v); out.push(`${esc(g.n)} ← ${esc(t.n)}: ${fmt(x)}`); need -= x; t.v -= x; } }); });
  xDong(`<div class="insight">سهم هر نفر: ${fmt(share)}<br>${out.join('<br>') || 'حساب‌ها صافه.'}</div>`); document.getElementById('x-d').value = text;
}
function xNoSpend() {
  const spent = new Set(D.entries.filter(e => e.type === 'out').map(e => dkey(e.ts)));
  const first = D.entries.length ? midnight(D.entries[0].ts).getTime() : midnight(new Date()).getTime();
  let streak = 0, month = 0, d = noon(new Date()); const jm = jal(d).m;
  while (d.getTime() >= first && !spent.has(dkey(d))) { streak++; d = new Date(d.getTime() - DAY); }
  for (let i = 0; i < 31; i++) { const x = new Date(noon(new Date()).getTime() - i * DAY); if (jal(x).m !== jm) break; if (x.getTime() >= first && !spent.has(dkey(x))) month++; }
  xOpen('چالش روز بدون خرج', `<div class="big num">${fmt(streak)}<small>روز پشت‌سرهم</small></div>` + xRow('روزهای بدون خرج این ماه', '', fmt(month)));
}

/* ---------- تمرکز عمیق و تنفس ---------- */
function xOverlay(html) { let o = document.getElementById('xover'); if (!o) { o = document.createElement('div'); o.id = 'xover'; document.body.appendChild(o); } o.innerHTML = html; return o; }
function xOverlayClose() { const o = document.getElementById('xover'); if (o) o.remove(); clearInterval(XS.timer); XS.timer = 0; }
function xFocus() { xOpen('تمرکز عمیق', '<p class="hint">صفحه فقط تایمر رو نشون می‌ده تا حواست پرت نشه.</p><div class="line">' + [15, 25, 45, 90].map(m => xBtn('fstart', fmt(m) + ' دقیقه', m, ' ')).join('') + '</div>'); }
function xFocusStart(min) {
  closeSheet(); xOverlayClose();
  const end = Date.now() + min * 60000;
  xOverlay(`<div class="lbl">تمرکز عمیق</div><div id="xclock" class="xclock"></div><button class="btn ghost" data-x="fstop">خروج</button>`);
  const tick = () => {
    const left = Math.max(0, end - Date.now()), el = document.getElementById('xclock');
    if (el) el.textContent = faDig(String(Math.floor(left / 60000)).padStart(2, '0') + ':' + String(Math.floor(left / 1000) % 60).padStart(2, '0'));
    if (!left) { xOverlayClose(); X.focus.push({ ts: Date.now(), m: min }); xSave(); toast('آفرین! ' + fmt(min) + ' دقیقه تمرکز کردی 🎯'); showNotif('تمرکز تموم شد', 'یه استراحت کوتاه بکن', 'xfocus'); }
  };
  XS.armed = false; XS.timer = setInterval(tick, 500); tick();
}
function xBreath() {
  closeSheet(); xOverlayClose();
  xOverlay('<div class="breath"></div><div id="xclock" class="lbl">دم…</div><button class="btn ghost" data-x="fstop" data-id="breath">تموم</button>');
  const start = Date.now();
  XS.armed = true; XS.timer = setInterval(() => { const s = ((Date.now() - start) / 1000) % 14, el = document.getElementById('xclock'); if (el) el.textContent = s < 4 ? 'دم…' : s < 8 ? 'نگه دار…' : 'بازدم…'; }, 250);
}

/* ---------- عکس روزانه ---------- */
const xPhotos = () => { try { return JSON.parse(localStorage.getItem(PHKEY) || '[]'); } catch (e) { return []; } };
function xPhoto() {
  xOpen('عکس روزانه', '<p class="hint">هر روز یه عکس. تا ۶۰ تا نگه داشته می‌شه و تو فایل پشتیبان نیست.</p><input id="x-file" type="file" accept="image/*" hidden><button class="btn" data-x="pick">گرفتن یا انتخاب عکس</button><div class="xphotos">' +
    xPhotos().slice().reverse().map(p => `<figure><img src="${esc(p.d)}" alt=""><figcaption>${fmtDay(keyDate(p.k))} <button class="lnk" data-x="phdel" data-id="${p.k}">حذف</button></figcaption></figure>`).join('') + '</div>');
}
function xPhotoSave(file) {
  const img = new Image(), url = URL.createObjectURL(file);
  img.onload = () => {
    const s = Math.min(1, 640 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
    const l = xPhotos().filter(p => p.k !== todayKey()); l.push({ k: todayKey(), d: c.toDataURL('image/jpeg', 0.6) });
    try { localStorage.setItem(PHKEY, JSON.stringify(l.slice(-60))); xPhoto(); } catch (e) { toast('حافظه پره؛ چند عکس قدیمی رو پاک کن'); }
  };
  img.onerror = () => toast('این فایل عکس نیست');
  img.src = url;
}

/* ---------- گاوصندوق ---------- */
/* محتوا با کلید همین گوشی رمز می‌شه و رمز کاربر جلوی باز شدنش رو می‌گیره؛ این‌طوری رمز فراموش‌شده قابل بازیابیه */
const xKeyOf = k => crypto.subtle.importKey('raw', unb64(k), 'AES-GCM', false, ['encrypt', 'decrypt']);
async function xSetPw(pass) { const salt = uid(); return { salt, hash: await xHash(pass, salt) }; }
async function xVaultOpen(pass) {
  if (!X.vault || !X.vault.k) { X.vault = { k: b64(crypto.getRandomValues(new Uint8Array(32))) }; X.vpw = await xSetPw(pass); XS.vault = []; return xVaultSave(); }
  if (X.vpw && await xHash(pass, X.vpw.salt) !== X.vpw.hash) return toast('رمز اشتباهه');
  try {
    XS.vault = X.vault.data ? JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(X.vault.iv) }, await xKeyOf(X.vault.k), unb64(X.vault.data)))) : [];
    if (!X.vpw) { X.vpw = await xSetPw(pass); xSave(); toast('رمز جدید ثبت شد'); }
    xVault();
  } catch (e) { XS.vault = null; toast('گاوصندوق باز نشد'); }
}
async function xVaultSave() {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await xKeyOf(X.vault.k), new TextEncoder().encode(JSON.stringify(XS.vault)));
  X.vault = { k: X.vault.k, iv: b64(iv), data: b64(new Uint8Array(data)) }; xSave(); xVault();
}
function xVault() {
  const has = X.vault && X.vault.k;
  if (!XS.vault) return xOpen('گاوصندوق', `<p class="hint">${!has ? 'یه رمز حداقل ۴ حرفی بساز.' : X.vpw ? 'رمز گاوصندوق رو وارد کن.' : 'رمز قبلی پاک شد. یه رمز جدید بساز؛ محتوا سر جاشه.'}</p>` + fld('x-pw', 'رمز', 'type="password" autocomplete="off"') + xBtn('vopen', has && X.vpw ? 'باز کن' : 'بساز', '', ' ') + (has && X.vpw ? xBtn('forgot', 'رمز یادم رفته', '', 'ghost') : ''));
  xOpen('گاوصندوق', fld('x-t', 'عنوان') + '<div class="field"><label for="x-s">متن محرمانه</label><textarea id="x-s" rows="3"></textarea></div>' + xBtn('vadd', 'ذخیره', '', ' ') +
    XS.vault.map((v, i) => `<div class="ob"><div class="main"><b>${esc(v.t)}</b><div style="white-space:pre-wrap;user-select:text">${esc(v.s)}</div></div><div class="side">${xBtn('vdel', '×', i)}</div></div>`).join('') + xBtn('vlock', 'قفل کن', '', 'ghost'));
}

/* ---------- قفل برنامه (PIN) ---------- */
async function xHash(pin, salt) { return b64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + ':' + pin)))); }
function xPinSheet() {
  xOpen('قفل برنامه', X.pin ? '<p class="hint">قفل روشنه.</p>' + fld('x-pin', 'رمز فعلی', 'type="password" inputmode="numeric" autocomplete="off"') + xBtn('pinoff', 'خاموش کردن قفل', '', ' ') + xBtn('forgot', 'رمز یادم رفته', '', 'ghost')
    : '<p class="hint">رمز ۴ تا ۸ رقمی. اگه یادت رفت، از «رمز یادم رفته» بازیابی می‌شه.</p>' + fld('x-pin', 'رمز جدید', 'type="password" inputmode="numeric" autocomplete="off"') + fld('x-pin2', 'تکرار رمز', 'type="password" inputmode="numeric" autocomplete="off"') + xBtn('pinon', 'روشن کردن', '', ' '));
}
function xLockOverlay() { let o = document.getElementById('xpin'); if (!o) { o = document.createElement('div'); o.id = 'xpin'; document.body.appendChild(o); } return o; }
function xLock() {
  if (!X.pin) return;
  XS.vault = null; closeSheet();
  xLockOverlay().innerHTML = '<img src="logo.png" alt=""><h2>رمز برنامه</h2><input id="x-unlock" type="password" inputmode="numeric" autocomplete="off"><button class="btn" data-x="unlock">باز کن</button><button class="lnk" data-x="forgot">رمز یادم رفته</button>';
}

/* ---------- بازیابی رمز ---------- */
function xForgot() {
  closeSheet();
  xLockOverlay().innerHTML = `<h2>بازیابی رمز</h2><p class="hint">کد دستگاه: <b dir="ltr" style="user-select:all">${esc(LIC.id)}</b></p>` +
    `<div class="xbody">${LIC.owner ? fld('x-adm', 'رمز مدیریت', 'type="password" autocomplete="off" dir="ltr"') + xBtn('radm', 'بازیابی با رمز مدیریت', '', ' ') : ''}` +
    '<div class="field"><label for="x-code">کد بازیابی (از گوشی اصلی یا ربات بگیر)</label><textarea id="x-code" rows="3" dir="ltr"></textarea></div>' + xBtn('rcode', 'بازیابی', '', ' ') + xBtn('rclose', 'برگشت', '', 'ghost') + '</div>';
}
function xResetPw() {
  X.pin = null; X.vpw = null; XS.vault = null; xSave();
  const o = document.getElementById('xpin'); if (o) o.remove();
  toast('رمزها پاک شدن؛ حالا رمز جدید بساز ✅');
}
async function xRecover(text) {
  const m = String(text || '').replace(/\s/g, '').match(/^R4\.([\w-]+)\.([\w-]+)$/);
  if (!m) return toast('کد بازیابی کامل نیست');
  try {
    const pub = await crypto.subtle.importKey('jwk', licPub(), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']), data = un64(m[1]);
    if (!(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, un64(m[2]), data))) throw 0;
    const p = JSON.parse(new TextDecoder().decode(data));
    if (p.r !== 1) throw 0;
    if (p.d !== LIC.id) return toast('این کد برای یه گوشی دیگه‌ست');
    if (X.usedR[p.i]) return toast('این کد قبلاً استفاده شده');
    X.usedR[p.i] = 1; xResetPw();
  } catch (e) { toast('کد معتبر نیست'); }
}
async function licSignReset(device) {
  const data = new TextEncoder().encode(JSON.stringify({ d: device, r: 1, i: uid() }));
  return 'R4.' + u64(data) + '.' + u64(new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, admKey, data)));
}
document.addEventListener('visibilitychange', () => { if (document.hidden) XS.hidden = Date.now(); else if (X.pin && XS.hidden && Date.now() - XS.hidden > 60000) xLock(); });
document.addEventListener('input', async ev => {
  if (ev.target.id !== 'x-unlock' || !X.pin) return;
  if (await xHash(norm(ev.target.value), X.pin.salt) === X.pin.hash) { const o = document.getElementById('xpin'); if (o) o.remove(); }
});
setTimeout(xLock, 0);

/* ---------- حالت سکوت و انتخاب ارسال تلگرام ---------- */
const _speak = speak; speak = function (t) { return X.silent ? Promise.resolve() : _speak(t); };
const _showNotif = showNotif; showNotif = function (a, b, c) { return X.silent ? Promise.resolve() : _showNotif(a, b, c); };
const _tgPush = tgPush; tgPush = function (text) {
  if (X.tgOnly === 'out' && !String(text).startsWith('🔴')) return;
  if (X.tgOnly === 'in' && !String(text).startsWith('🟢')) return;
  return _tgPush(text);
};
function xSettings() {
  xOpen('سکوت و تلگرام', `<div class="sw"><label for="x-silent">حالت سکوت (بدون صدای برنامه و اعلان فوری)</label><input id="x-silent" type="checkbox" ${X.silent ? 'checked' : ''}></div>` +
    '<div class="lbl">چی به گروه تراکنش فرستاده بشه؟</div><div class="filters">' + [['', 'همه'], ['out', 'فقط خرج'], ['in', 'فقط واریزی']].map(o => `<button class="fchip ${X.tgOnly === o[0] ? 'on' : ''}" data-x="tgonly" data-id="${o[0]}">${o[1]}</button>`).join('') + '</div>');
}

/* ---------- اضطراری ---------- */
const XEMER = ['کارت ملی و مدارک', 'شارژر و پاوربانک', 'پول نقد', 'داروهای ضروری', 'آب و خوراکی', 'چراغ‌قوه', 'کلید یدک', 'شماره آشنا رو کاغذ'];
function xEmer() {
  if (!X.emer) X.emer = XEMER.map(t => ({ t, done: false }));
  xOpen('اضطراری', '<div class="line">' + [['110', 'پلیس'], ['115', 'اورژانس'], ['125', 'آتش‌نشانی']].map(p => `<a class="btn" href="tel:${p[0]}">${p[1]} ${faDig(p[0])}</a>`).join('') + '</div><div class="lbl">کیف اضطراری</div>' +
    X.emer.map((e, i) => xRow((e.done ? '✅ ' : '⬜ ') + esc(e.t), '', xBtn('echk', e.done ? 'برداشتم' : 'آماده شد', i))).join('') + fld('x-t', 'مورد جدید') + xBtn('eadd', 'اضافه کن', '', 'ghost'));
}

/* ---------- صفحه ابزارها ---------- */
/* ---------- گزارش تلگرامی ---------- */
function xSummary(month) {
  const now = new Date(), key = d => d.toLocaleDateString('en-u-ca-persian', month ? { year: 'numeric', month: 'numeric' } : { year: 'numeric', month: 'numeric', day: 'numeric' }), k = key(now);
  const E = D.entries.filter(e => key(new Date(e.ts)) === k), sum = l => l.reduce((a, e) => a + e.amt, 0);
  const out = E.filter(e => e.type !== 'in'), inc = E.filter(e => e.type === 'in'), by = {};
  out.forEach(e => { by[e.cat] = (by[e.cat] || 0) + e.amt; });
  return `📊 گزارش ${month ? 'این ماه' : 'امروز'} · ${fmtDay(now)}\n\n🔴 خرج: ${fmt(sum(out))} تومان (${fmt(out.length)} مورد)\n🟢 واریزی: ${fmt(sum(inc))} تومان` +
    (out.length ? '\n\nبیشترین خرج‌ها:\n' + Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 4).map(c => `• ${catName(c[0])}: ${fmt(c[1])}`).join('\n') : '');
}
const xTgReady = () => D.settings.tg && D.settings.tg.on && D.settings.tg.token && D.settings.tg.chat;
/* مستقیم تو صف می‌ره تا فیلتر «فقط خرج/فقط واریزی» گزارش رو حذف نکنه */
function xQueue(text) { const q = tgQueueGet(); q.push({ id: uid(), text, ts: Date.now() }); tgQueueSet(q); tgFlush(); }
function xSendView() {
  xOpen('گزارش تلگرامی', !xTgReady() ? '<p class="hint">اول تلگرام رو از تنظیمات وصل کن.</p>' :
    xBtn('rsend', 'ارسال گزارش امروز', 0, ' ') + xBtn('rsend', 'ارسال گزارش این ماه', 1, 'ghost') +
    `<div class="sw"><label for="x-nightly">گزارش خودکار هر شب (ساعت ۲۱ به بعد، وقتی برنامه بازه)</label><input id="x-nightly" type="checkbox" ${X.nightly ? 'checked' : ''}></div>`);
}
function xNightly() {
  const today = dkey(new Date());
  if (!X.nightly || X.nightAt === today || new Date().getHours() < 21 || !xTgReady()) return;
  X.nightAt = today; xSave(); xQueue(xSummary(false));
}
document.addEventListener('change', ev => { if (ev.target.id === 'x-nightly') { X.nightly = ev.target.checked; xSave(); xNightly(); } });
document.addEventListener('visibilitychange', () => { if (!document.hidden) xNightly(); });
setInterval(xNightly, 60000); setTimeout(xNightly, 4000);

/* ---------- چالش ۵۲ هفته ---------- */
function x52() {
  if (!X.w52) return xOpen('چالش ۵۲ هفته', '<p class="hint">هفتهٔ اول یه مبلغ کنار می‌ذاری، هفتهٔ دوم دو برابرش، تا هفتهٔ ۵۲. مبلغ پایه رو بنویس.</p>' + fld('x-base', 'مبلغ پایه (تومان)', 'inputmode="numeric"') + xBtn('w52start', 'شروع', '', ' '));
  const { base, done } = X.w52, got = Object.keys(done).reduce((a, n) => a + base * n, 0), all = base * 1378;
  xOpen('چالش ۵۲ هفته', `<p><b>${fmt(got)}</b> از ${fmt(all)} تومان</p><div style="height:10px;border-radius:9px;background:#333;overflow:hidden"><div style="height:100%;width:${got / all * 100}%;background:var(--gold,#d4af37)"></div></div><p class="hint">هر هفته‌ای رو کنار گذاشتی بزن.</p><div class="x52">${Array.from({ length: 52 }, (_, i) => `<button data-x="w52t" data-id="${i + 1}" class="${done[i + 1] ? 'on' : ''}">${fmt(i + 1)}</button>`).join('')}</div>` + xBtn('w52reset', 'شروع دوباره', '', 'ghost'));
}

/* ---------- ماشین حساب (بدون eval) ---------- */
function xMath(src) {
  const t = norm(src).replace(/[×*]/g, '*').replace(/[÷\/]/g, '/').replace(/[−–]/g, '-').replace(/[,٬\s]/g, '').replace(/[٫]/g, '.');
  let i = 0;
  const num = () => {
    if (t[i] === '-') { i++; return -num(); }
    if (t[i] === '(') { i++; const v = add(); if (t[i++] !== ')') throw 0; return v; }
    const m = t.slice(i).match(/^\d+(\.\d+)?/); if (!m) throw 0; i += m[0].length;
    if (t[i] === '%' || t[i] === '٪') { i++; return +m[0] / 100; }
    return +m[0];
  };
  const mul = () => { let v = num(); while (t[i] === '*' || t[i] === '/') v = t[i++] === '*' ? v * num() : v / num(); return v; };
  const add = () => { let v = mul(); while (t[i] === '+' || t[i] === '-') v = t[i++] === '+' ? v + mul() : v - mul(); return v; };
  try { const v = add(); return i === t.length && Number.isFinite(v) ? Math.round(v * 100) / 100 : null; } catch (e) { return null; }
}
function xCalc() { xOpen('ماشین حساب', fld('x-expr', 'محاسبه (مثلاً 1200000*9% یا (50000+20000)/2)', 'dir="ltr" autocomplete="off"') + '<p id="x-res" style="font-size:28px;text-align:center;min-height:40px"></p>'); }
document.addEventListener('input', ev => {
  if (ev.target.id !== 'x-expr') return;
  const v = xMath(ev.target.value); document.getElementById('x-res').textContent = v === null ? '' : v.toLocaleString('fa-IR');
});

/* ---------- روزشمار ---------- */
function xDays() {
  const left = d => Math.round((new Date(d + 'T00:00') - new Date(new Date().toDateString())) / 864e5);
  xOpen('روزشمار', fld('x-dt', 'اسم مناسبت') + fld('x-dd', 'تاریخ', 'type="date"') + '<p class="hint" id="x-ddfa"></p>' + xBtn('dadd', 'اضافه کن', '', ' ') +
    X.days.map((v, i) => [v, i, left(v.d)]).sort((a, b) => a[2] - b[2]).map(([v, i, n]) => `<div class="ob"><div class="main"><b>${esc(v.t)}</b><div class="hint">${fmtFull(new Date(v.d + 'T00:00'))}</div></div><div class="side"><b>${n > 0 ? fmt(n) + ' روز مونده' : n === 0 ? 'امروز 🎉' : fmt(-n) + ' روز گذشته'}</b>${xBtn('ddel', '×', i)}</div></div>`).join(''));
}
document.addEventListener('input', ev => { if (ev.target.id === 'x-dd') document.getElementById('x-ddfa').textContent = ev.target.value ? fmtFull(new Date(ev.target.value + 'T00:00')) : ''; });
document.addEventListener('click', ev => {
  const b = ev.target.closest && ev.target.closest('[data-x]'); if (!b) return;
  const a = b.dataset.x, id = b.dataset.id;
  if (a === 'rsend') { xQueue(xSummary(id === '1')); toast('تو صف ارسال رفت'); }
  else if (a === 'w52start') { const n = Number(norm(xVal('x-base')).replace(/[^\d]/g, '')); if (!(n > 0 && n < 1e10)) return toast('مبلغ درست وارد کن'); X.w52 = { base: n, done: {} }; xSave(); x52(); }
  else if (a === 'w52t') { if (X.w52.done[id]) delete X.w52.done[id]; else { X.w52.done[id] = 1; burst(); } xSave(); x52(); }
  else if (a === 'w52reset') twoStep('w52reset', b, 'مطمئنی؟', () => { X.w52 = null; xSave(); x52(); });
  else if (a === 'dadd') { const t = xVal('x-dt').slice(0, 60), d = xVal('x-dd'); if (!t || !d) return toast('اسم و تاریخ رو بزن'); X.days.push({ t, d }); xSave(); xDays(); }
  else if (a === 'ddel') { X.days.splice(+id, 1); xSave(); xDays(); }
});

/* ===================== ۵۱ قابلیت جدید ===================== */
const xN = v => { const n = Number(norm(v).replace(/[,٬\s]/g, '').replace(/٫/g, '.')); return Number.isFinite(n) ? n : NaN; };
const faN = (n, d) => Number(n.toFixed(d || 0)).toLocaleString('fa-IR', { maximumFractionDigits: d || 0 });
const toman = n => faN(n) + ' تومان';
/* تاریخ شمسی ← میلادی */
function jDate(s) {
  const m = norm(s).replace(/\s/g, '').match(/^(1[34]\d\d)[\/\-.](\d{1,2})[\/\-.](\d{1,2})$/); if (!m) return null;
  const [jy, jm, jd] = m.slice(1).map(Number); if (jm < 1 || jm > 12 || jd < 1 || jd > (jm <= 6 ? 31 : 30)) return null;
  const g = new Date(jy + 621, 2, 21, 12); g.setDate(g.getDate() + (jm <= 6 ? (jm - 1) * 31 : 186 + (jm - 7) * 30) + jd - 1);
  for (const off of [0, -1, 1, -2, 2]) { const t = new Date(g); t.setDate(t.getDate() + off); const p = jParts(t); if (p[0] === jy && p[1] === jm && p[2] === jd) return t; }
  return null;
}
const jParts = d => d.toLocaleDateString('en-US-u-ca-persian', { year: 'numeric', month: 'numeric', day: 'numeric' }).match(/\d+/g).map(Number).filter((_, i) => i < 3).reduce((a, v, i) => { a[[1, 2, 0][i]] = v; return a; }, []);
const xUntil = d => Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - midnight(new Date())) / 864e5);
const leftText = n => n > 0 ? faN(n) + ' روز مونده' : n === 0 ? 'امروز 🔔' : faN(-n) + ' روز گذشته ⚠️';
function nextYearly(s) {
  const p = norm(s).replace(/\s/g, '').split(/[\/\-.]/).map(Number), y = jParts(new Date())[0];
  for (const yy of [y, y + 1]) { const d = jDate(`${yy}/${p[1]}/${p[2]}`) || jDate(`${yy}/${p[1]}/${p[2] - 1}`); if (d && xUntil(d) >= 0) return xUntil(d); }
  return null;
}
function faWords(n) {
  if (n === 0) return 'صفر';
  const o = ['', 'یک', 'دو', 'سه', 'چهار', 'پنج', 'شش', 'هفت', 'هشت', 'نه', 'ده', 'یازده', 'دوازده', 'سیزده', 'چهارده', 'پانزده', 'شانزده', 'هفده', 'هجده', 'نوزده'],
    t = ['', '', 'بیست', 'سی', 'چهل', 'پنجاه', 'شصت', 'هفتاد', 'هشتاد', 'نود'], h = ['', 'صد', 'دویست', 'سیصد', 'چهارصد', 'پانصد', 'ششصد', 'هفتصد', 'هشتصد', 'نهصد'], u = ['', 'هزار', 'میلیون', 'میلیارد', 'هزار میلیارد'];
  const three = x => [h[Math.floor(x / 100)], x % 100 < 20 ? o[x % 100] : [t[Math.floor(x % 100 / 10)], o[x % 10]].filter(Boolean).join(' و ')].filter(Boolean).join(' و ');
  const out = [];
  for (let i = 0; n > 0; i++, n = Math.floor(n / 1000)) if (n % 1000) out.unshift((i === 1 && n % 1000 === 1 ? '' : three(n % 1000) + ' ') + u[i]);
  return out.map(x => x.trim()).join(' و ');
}
function xPass(len) { const c = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789!@#$%*?', r = crypto.getRandomValues(new Uint32Array(len)); return Array.from(r, v => c[v % c.length]).join(''); }
const rnd = n => crypto.getRandomValues(new Uint32Array(1))[0] % n;

/* ماشین‌حساب‌ها: [کلید، برچسب، نوع، پیش‌فرض] */
const XC = {
  interest: ['🏦', 'سود سپرده', [['a', 'مبلغ سپرده (تومان)'], ['r', 'سود سالانه ٪'], ['m', 'چند ماه', , 12]], v => [`سود ماهانه: ${toman(v.a * v.r / 1200)}`, `کل سود: ${toman(v.a * v.r / 1200 * v.m)}`]],
  compound: ['📈', 'سود مرکب', [['a', 'سرمایهٔ اول'], ['p', 'واریز ماهانه', , 0], ['r', 'سود سالانه ٪'], ['y', 'چند سال']], v => { let s = v.a; const n = Math.min(600, Math.round(v.y * 12)); for (let i = 0; i < n; i++) s = s * (1 + v.r / 1200) + v.p; return [`آخرش: ${toman(s)}`, `پول خودت: ${toman(v.a + v.p * n)}`, `سود: ${toman(s - v.a - v.p * n)}`]; }],
  inflation: ['🔥', 'اثر تورم', [['a', 'مبلغ امروز'], ['r', 'تورم سالانه ٪'], ['y', 'چند سال بعد']], v => [`برای همین خرید باید بدی: ${toman(v.a * (1 + v.r / 100) ** v.y)}`, `ارزش پولت به امروز: ${toman(v.a / (1 + v.r / 100) ** v.y)}`]],
  discount: ['🏷️', 'تخفیف', [['a', 'قیمت'], ['r', 'تخفیف ٪'], ['r2', 'تخفیف دوم ٪', , 0]], v => { const p = v.a * (1 - v.r / 100) * (1 - v.r2 / 100); return [`قیمت نهایی: ${toman(p)}`, `سودت: ${toman(v.a - p)}`]; }],
  vat: ['🧾', 'مالیات ارزش افزوده', [['a', 'مبلغ'], ['r', 'درصد مالیات', , 10]], v => [`با مالیات: ${toman(v.a * (1 + v.r / 100))}`, `مالیاتش: ${toman(v.a * v.r / 100)}`, `اگه مبلغ شامل مالیاته، اصلش: ${toman(v.a / (1 + v.r / 100))}`]],
  rule: ['🥧', 'تقسیم حقوق ۵۰/۳۰/۲۰', [['a', 'حقوق ماهانه']], v => [`ضروری‌ها: ${toman(v.a * .5)}`, `دلخواه: ${toman(v.a * .3)}`, `پس‌انداز: ${toman(v.a * .2)}`]],
  goal: ['🎯', 'هدف پس‌انداز', [['a', 'مبلغ هدف'], ['h', 'الان داری', , 0], ['m', 'تا چند ماه']], v => { const left = Math.max(0, v.a - v.h); return [`ماهی: ${toman(left / Math.max(1, v.m))}`, `روزی حدود: ${toman(left / Math.max(1, v.m * 30))}`]; }],
  fuel: ['⛽', 'هزینهٔ بنزین سفر', [['k', 'مسافت (کیلومتر)'], ['c', 'مصرف در ۱۰۰ کیلومتر (لیتر)', , 8], ['p', 'قیمت هر لیتر'], ['n', 'چند نفر', , 1]], v => { const l = v.k * v.c / 100; return [`بنزین: ${faN(l, 1)} لیتر`, `هزینه: ${toman(l * v.p)}`, `سهم هر نفر: ${toman(l * v.p / Math.max(1, v.n))}`]; }],
  gold: ['💍', 'قیمت طلا با اجرت', [['w', 'وزن (گرم)'], ['p', 'قیمت هر گرم'], ['o', 'اجرت ٪', , 15], ['s', 'سود فروشنده ٪', , 7], ['t', 'مالیات روی اجرت و سود ٪', , 10]], v => { const g = v.w * v.p, wage = g * v.o / 100, gain = (g + wage) * v.s / 100, tax = (wage + gain) * v.t / 100; return [`قیمت نهایی: ${toman(g + wage + gain + tax)}`, `طلای خام: ${toman(g)}`, `اجرت+سود+مالیات: ${toman(wage + gain + tax)}`]; }],
  work: ['⌛', 'این خرید چند ساعت کاره؟', [['a', 'قیمت جنس'], ['i', 'درآمد ماهانه'], ['h', 'ساعت کار در ماه', , 190]], v => { const h = v.a / (v.i / v.h); return [`${faN(h, 1)} ساعت کار`, `حدود ${faN(h / 8, 1)} روز کاری`]; }],
  cash: ['💳', 'نقدی یا قسطی؟', [['c', 'قیمت نقدی'], ['d', 'پیش‌پرداخت', , 0], ['q', 'هر قسط'], ['n', 'تعداد قسط'], ['r', 'تورم سالانه ٪', , 30]], v => { let pv = v.d; for (let i = 1; i <= Math.min(360, v.n); i++) pv += v.q / (1 + v.r / 1200) ** i; return [`جمع قسطی: ${toman(v.d + v.q * v.n)}`, `ارزشش به پول امروز: ${toman(pv)}`, pv < v.c ? '🟢 با این تورم، قسطی به‌صرفه‌تره' : '🔴 نقدی به‌صرفه‌تره']; }],
  profit: ['💹', 'سود و ضرر فروش', [['b', 'قیمت خرید'], ['s', 'قیمت فروش'], ['f', 'هزینه‌های جانبی', , 0], ['n', 'تعداد', , 1]], v => { const p = (v.s - v.b) * v.n - v.f; return [`${p >= 0 ? 'سود' : 'ضرر'}: ${toman(Math.abs(p))}`, `درصد: ${faN(p / (v.b * v.n + v.f) * 100, 1)}٪`]; }],
  overtime: ['🌙', 'اضافه‌کاری', [['a', 'حقوق پایهٔ ماهانه'], ['h', 'ساعت اضافه‌کاری'], ['m', 'ساعت کار ماهانه', , 220], ['k', 'ضریب', , 1.4]], v => [`هر ساعت: ${toman(v.a / v.m * v.k)}`, `جمع: ${toman(v.a / v.m * v.k * v.h)}`]],
  power: ['💡', 'مصرف برق وسیله', [['w', 'توان (وات)'], ['h', 'ساعت در روز'], ['p', 'قیمت هر کیلووات‌ساعت']], v => { const k = v.w * v.h * 30 / 1000; return [`ماهی ${faN(k, 1)} کیلووات‌ساعت`, `هزینهٔ ماهانه: ${toman(k * v.p)}`]; }],
  rent: ['🏠', 'تبدیل رهن و اجاره', [['d', 'رهن (تومان)'], ['e', 'اجارهٔ ماهانه', , 0], ['r', 'اجارهٔ هر ۱۰۰ میلیون رهن', , 3000000]], v => [`رهن کامل: ${toman(v.d + v.e / v.r * 1e8)}`, `اجارهٔ کامل: ${toman(v.e + v.d / 1e8 * v.r)}`]],
  change: ['📊', 'درصد تغییر', [['a', 'عدد قبلی'], ['b', 'عدد جدید']], v => [`${v.b >= v.a ? 'رشد' : 'کاهش'}: ${faN(Math.abs(v.b - v.a) / v.a * 100, 2)}٪`, `اختلاف: ${faN(v.b - v.a)}`]],
  words: ['🔤', 'مبلغ به حروف', [['a', 'مبلغ (تومان)']], v => v.a >= 1e15 ? null : [faWords(Math.floor(v.a)) + ' تومان', `به ریال: ${faN(Math.floor(v.a) * 10)} ریال`]],
  bmi: ['⚖️', 'شاخص توده بدنی', [['w', 'وزن (کیلو)'], ['h', 'قد (سانتی‌متر)']], v => { const b = v.w / (v.h / 100) ** 2; return [`BMI: ${faN(b, 1)}`, b < 18.5 ? 'کمتر از محدودهٔ معمول' : b < 25 ? 'محدودهٔ معمول' : 'بیشتر از محدودهٔ معمول', 'برای بزرگسالانه و جای نظر پزشک رو نمی‌گیره.']; }],
  age: ['🎂', 'سن دقیق', [['d', 'تاریخ تولد شمسی (۱۳۸۰/۰۵/۱۲)', 'date']], v => { const days = -xUntil(v.d); if (days < 0) return null; const n = jParts(new Date()), b = jParts(v.d); let y = n[0] - b[0], m = n[1] - b[1], d = n[2] - b[2]; if (d < 0) { m--; d += 30; } if (m < 0) { y--; m += 12; } return [`${faN(y)} سال و ${faN(m)} ماه و ${faN(d)} روز`, `${faN(days)} روز زندگی`]; }],
  diff: ['📆', 'فاصلهٔ دو تاریخ', [['d', 'تاریخ اول (۱۴۰۵/۰۱/۰۱)', 'date'], ['e', 'تاریخ دوم', 'date']], v => { const n = Math.abs(Math.round((v.e - v.d) / 864e5)); return [`${faN(n)} روز`, `${faN(Math.floor(n / 7))} هفته و ${faN(n % 7)} روز`]; }]
};
function xCalcView(k) {
  const [icon, name, f] = XC[k];
  xOpen(name, f.map(([key, label, type, def]) => fld('c-' + key, label, `${type === 'date' ? 'dir="ltr" placeholder="1405/10/09"' : 'inputmode="decimal"'} ${def !== undefined ? `value="${def}"` : ''}`)).join('') + xBtn('crun:' + k, 'حساب کن', '', ' ') + '<div id="c-out"></div>');
}
function xCalcRun(k) {
  const [, name, f, run] = XC[k], v = {};
  for (const [key, label, type] of f) {
    const raw = xVal('c-' + key); v[key] = type === 'date' ? jDate(raw) : xN(raw);
    if (raw === '' || v[key] === null || (type !== 'date' && !(v[key] >= 0))) return toast('«' + label.split(' (')[0] + '» رو درست وارد کن');
  }
  const out = run(v);
  if (!out || out.some(s => /ناعدد|∞|NaN|Infinity/.test(s))) return toast('عددها با هم جور نیستن');
  XS.out = name + '\n' + out.join('\n');
  document.getElementById('c-out').innerHTML = `<div class="insight">${out.map(esc).join('<br>')}</div>` + xShare();
}
const xShare = () => `<div class="line">${xBtn('copy', 'کپی', '', 'ghost sm')}${xTgReady() ? xBtn('tgsend', 'ارسال به تلگرام', '', 'ghost sm') : ''}</div>`;

/* ابزارهای سریع */
const XU = {
  lottery: ['🎲', 'قرعه‌کشی', () => '<div class="field"><label for="u-list">هر گزینه تو یه خط</label><textarea id="u-list" rows="5"></textarea></div>' + xBtn('u:lottery', 'انتخاب کن', '', ' ')],
  coin: ['🪙', 'شیر یا خط', () => xBtn('u:coin', 'بنداز', '', ' ')],
  dice: ['🎯', 'تاس', () => xBtn('u:dice', 'بریز', '', ' ')],
  pass: ['🔑', 'رمز قوی بساز', () => fld('u-len', 'طول رمز', 'inputmode="numeric" value="14"') + xBtn('u:pass', 'بساز', '', ' ')],
  watch: ['⏱️', 'کرنومتر', () => xBtn('u:watch', XS.sw ? 'توقف' : 'شروع', '', ' ')],
  timer: ['⏲️', 'تایمر برگشتی', () => fld('u-min', 'چند دقیقه؟', 'inputmode="decimal" value="5"') + xBtn('u:timer', XS.tm ? 'لغو' : 'شروع', '', ' ')],
  count: ['🔢', 'شمارنده (صلوات، حرکت…)', () => xBtn('u:count', '+۱', '', ' ') + xBtn('u:czero', 'صفر کن', '', 'ghost')]
};
function xUtil(k) { xOpen(XU[k][1], XU[k][2]() + `<div id="u-out" style="font-size:30px;text-align:center;min-height:46px;margin-top:12px;word-break:break-all">${k === 'count' ? faN(X.count) : ''}</div>`); xTick(); }
const uOut = t => { const e = document.getElementById('u-out'); if (e) e.textContent = t; };
const clock = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return faDig(String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0')); };
function xTick() {
  if (XS.tm && Date.now() >= XS.tm) { XS.tm = 0; toast('⏰ تایمر تموم شد'); showNotif('تایمر', 'وقت تموم شد', 'xtm'); if (navigator.vibrate) navigator.vibrate([300, 150, 300]); uOut('⏰'); }
  if (XS.cur === 'u:watch' && XS.sw) uOut(clock(Date.now() - XS.sw));
  if (XS.cur === 'u:timer' && XS.tm) uOut(clock(XS.tm - Date.now()));
}
setInterval(xTick, 500);
function xUtilRun(k, btn) {
  if (k === 'lottery') { const l = xVal('u-list').split('\n').map(s => s.trim()).filter(Boolean); if (l.length < 2) return toast('حداقل دو گزینه بنویس'); uOut('🎉 ' + l[rnd(l.length)]); burst(); }
  else if (k === 'coin') uOut(rnd(2) ? 'شیر 🦁' : 'خط ➖');
  else if (k === 'dice') uOut('⚀⚁⚂⚃⚄⚅'[rnd(6)]);
  else if (k === 'pass') { const n = Math.min(40, Math.max(8, xN(xVal('u-len')) || 14)); uOut(xPass(n)); document.getElementById('u-out').style.userSelect = 'all'; }
  else if (k === 'watch') { if (XS.sw) { uOut(clock(Date.now() - XS.sw)); XS.sw = 0; btn.textContent = 'شروع'; } else { XS.sw = Date.now(); btn.textContent = 'توقف'; xTick(); } }
  else if (k === 'timer') { if (XS.tm) { XS.tm = 0; uOut(''); btn.textContent = 'شروع'; } else { const m = xN(xVal('u-min')); if (!(m > 0 && m <= 600)) return toast('دقیقه رو درست بزن'); XS.tm = Date.now() + m * 60000; btn.textContent = 'لغو'; xTick(); } }
  else if (k === 'count' || k === 'czero') { X.count = k === 'czero' ? 0 : X.count + 1; xSave(); uOut(faN(X.count)); if (navigator.vibrate) navigator.vibrate(15); }
}

/* لیست‌های جدید: chk = تیک انجام، sum = جمع مبلغ، due = فیلد تاریخ، yearly = هر سال، every = هر چند روز */
Object.assign(XL, {
  subs: { g: 1, i: '🔁', n: 'اشتراک‌های ماهانه', sum: 'p', f: [['t', 'اسم (مثلاً اینترنت)'], ['p', 'ماهی چند؟', 'num']] },
  cheque: { g: 1, i: '🧷', n: 'چک‌ها', sum: 'p', chk: 'پاس شد', due: 'd', f: [['t', 'بابت / طرف'], ['p', 'مبلغ', 'num'], ['d', 'سررسید (۱۴۰۵/۱۱/۰۱)', 'jdate']] },
  warranty: { g: 1, i: '🛡️', n: 'گارانتی وسایل', due: 'd', f: [['t', 'وسیله'], ['d', 'پایان گارانتی', 'jdate']] },
  car: { g: 1, i: '🚗', n: 'سرویس خودرو', due: 'd', f: [['t', 'کار (روغن، بیمه…)'], ['p', 'کیلومتر', 'num'], ['d', 'نوبت بعدی', 'jdate']] },
  birth: { g: 1, i: '🎉', n: 'تولدها', due: 'd', yearly: 1, f: [['t', 'اسم'], ['d', 'تاریخ تولد (۱۳۸۰/۰۳/۰۵)', 'jdate']] },
  lent: { g: 1, i: '🤲', n: 'امانت‌ها', chk: 'پس گرفتم', f: [['t', 'چی؟'], ['s', 'دست کیه؟']] },
  books: { g: 1, i: '📚', n: 'کتاب‌ها', chk: 'خوندم', f: [['t', 'کتاب'], ['s', 'نویسنده / یادداشت']] },
  movies: { g: 1, i: '🎬', n: 'فیلم و سریال', chk: 'دیدم', f: [['t', 'اسم'], ['s', 'یادداشت']] },
  course: { g: 1, i: '🎓', n: 'دوره و مهارت', chk: 'تموم شد', f: [['t', 'دوره'], ['s', 'کجا / جلسه چندم']] },
  wish: { g: 1, i: '🌠', n: 'آرزوی خرید', sum: 'p', chk: 'خریدم', f: [['t', 'چی؟'], ['p', 'قیمت', 'num']] },
  travel: { g: 1, i: '🧳', n: 'چک‌لیست سفر', chk: 'برداشتم', f: [['t', 'وسیله']] },
  ideas: { g: 1, i: '💡', n: 'بانک ایده', f: [['t', 'ایده'], ['s', 'توضیح', 'area']] },
  exams: { g: 1, i: '📝', n: 'امتحان‌ها', chk: 'دادم', due: 'd', f: [['t', 'درس'], ['d', 'تاریخ', 'jdate']] },
  plants: { g: 1, i: '🪴', n: 'آبیاری و کار تکراری', every: 'p', f: [['t', 'گلدون / کار'], ['p', 'هر چند روز؟', 'num']] },
  meter: { g: 1, i: '📟', n: 'کنتور و قبض', diff: 'p', f: [['t', 'کنتور (برق، آب…)'], ['p', 'عدد کنتور', 'num']] },
  clients: { g: 1, i: '🧑‍💼', n: 'سفارش مشتری‌ها', sum: 'p', chk: 'تحویل شد', f: [['t', 'مشتری'], ['p', 'مبلغ', 'num'], ['s', 'سفارش']] },
  goals: { g: 1, i: '🏔️', n: 'هدف‌های سال', chk: 'رسیدم', f: [['t', 'هدف']] },
  gifts: { g: 1, i: '🎁', n: 'ایدهٔ کادو', sum: 'p', chk: 'دادم', f: [['t', 'برای کی؟'], ['s', 'چی؟'], ['p', 'بودجه', 'num']] },
  sport: { g: 1, i: '🏃', n: 'دفتر ورزش', week: 'p', f: [['t', 'ورزش'], ['p', 'دقیقه', 'num']] }
});
function xGen(k) {
  const def = XL[k], l = xList(k).slice();
  const left = i => def.due && i[def.due] ? (def.yearly ? nextYearly(i[def.due]) : (d => d ? xUntil(d) : null)(jDate(i[def.due]))) : null;
  l.sort((a, b) => !!a.done - !!b.done || (def.due ? (left(a) ?? 1e9) - (left(b) ?? 1e9) : b.ts - a.ts));
  let top = '';
  if (def.sum) { const s = l.filter(i => !i.done).reduce((a, i) => a + (i[def.sum] || 0), 0); top = `<div class="insight">جمع${def.chk ? ' باقی‌مونده' : ''}: ${toman(s)}${k === 'subs' ? ' در ماه · ' + toman(s * 12) + ' در سال' : ''}</div>`; }
  if (def.week) top = `<div class="insight">این هفته: ${faN(l.filter(i => Date.now() - i.ts < 7 * DAY).reduce((a, i) => a + (i[def.week] || 0), 0))} دقیقه</div>`;
  const lines = [];
  const rows = l.map(i => {
    const sub = def.f.slice(1).map(([key, , type]) => { const v = i[key]; return v === '' || v === undefined || (type === 'num' && !v) ? '' : type === 'num' ? faN(v) : faDig(v); }).filter(Boolean);
    const n = left(i); if (n !== null && !i.done) sub.push(leftText(n));
    if (def.every) { const gone = i.last ? Math.floor((Date.now() - i.last) / DAY) : null; sub.push(gone === null || gone >= i[def.every] ? 'وقتشه 🔔' : faN(i[def.every] - gone) + ' روز دیگه'); }
    if (def.diff) { const prev = xList(k).filter(o => o.t === i.t && o.ts < i.ts).pop(); if (prev) sub.push('مصرف: ' + faN(i[def.diff] - prev[def.diff])); }
    if (def.week || def.diff) sub.push(fmtDay(new Date(i.ts)));
    lines.push(`${i.done ? '✅' : '•'} ${i.t}${sub.length ? ' — ' + sub.join(' · ') : ''}`);
    return xRow((i.done ? '<s>' + esc(i.t) + '</s>' : esc(i.t)), esc(sub.join(' · ')), (def.chk ? xBtn('chk:' + k, i.done ? '↩︎' : def.chk, i.id) : '') + (def.every ? xBtn('did:' + k, 'انجام شد', i.id) : '') + xBtn('del:' + k, '×', i.id));
  }).join('');
  XS.out = def.n + '\n' + lines.join('\n');
  xOpen(def.n, top + def.f.map(xField).join('') + xBtn('add:' + k, 'اضافه کن', '', ' ') + (rows ? rows + xShare() : xEmpty('هنوز چیزی ثبت نشده.')));
}

/* ستاره، اخیر و جستجو */
function xInfo(id) { for (const g of XTOOLS) for (const t of g[1]) if (t[2] === id) return t; return null; }
const xGrid = l => `<div class="xgrid">${l.map(t => `<button data-x="open" data-id="${t[2]}" data-name="${t[1]}"><i>${t[0]}</i><span>${t[1]}</span></button>`).join('')}</div>`;
function xHub() {
  XS.cur = null;
  const fav = Object.keys(X.fav).map(xInfo).filter(Boolean), recent = X.recent.map(r => xInfo(r.id)).filter(Boolean);
  xOpen('جعبه‌ابزار', fld('x-find', '', 'placeholder="🔍 جستجوی ابزار…" autocomplete="off"') +
    (fav.length ? `<div class="xsec"><div class="lbl">⭐ محبوب‌ها</div>${xGrid(fav)}</div>` : '') + (recent.length ? `<div class="xsec"><div class="lbl">🕘 اخیر</div>${xGrid(recent)}</div>` : '') +
    XTOOLS.map(g => `<div class="xsec xall"><div class="lbl">${g[0]}</div>${xGrid(g[1])}</div>`).join(''));
}
function xGo(id) {
  if (!xInfo(id)) return;
  XS.cur = id; X.recent = [{ id }, ...X.recent.filter(r => r.id !== id)].slice(0, 4); xSave();
  if (id.startsWith('list:')) xListView(id.slice(5)); else if (id.startsWith('c:')) xCalcView(id.slice(2)); else if (id.startsWith('u:')) xUtil(id.slice(2)); else XVIEW[id]();
}
document.addEventListener('input', ev => {
  if (ev.target.id !== 'x-find') return;
  const q = searchNorm(ev.target.value.trim());
  document.querySelectorAll('#sheet .xsec').forEach(sec => {
    if (!sec.classList.contains('xall')) { sec.hidden = !!q; return; }
    let any = false; sec.querySelectorAll('[data-name]').forEach(b => { b.hidden = !!q && !searchNorm(b.dataset.name).includes(q); any = any || !b.hidden; }); sec.hidden = !any;
  });
});
document.addEventListener('click', async ev => {
  const b = ev.target.closest && ev.target.closest('[data-x]'); if (!b) return;
  const [a, k] = b.dataset.x.split(':'), id = b.dataset.id;
  if (a === 'crun') xCalcRun(k);
  else if (a === 'u') xUtilRun(k, b);
  else if (a === 'chk' || a === 'did') { const i = xList(k).find(x => x.id === id); if (!i) return; if (a === 'chk') { i.done = !i.done; if (i.done) burst(); } else i.last = Date.now(); xSave(); xListView(k); }
  else if (a === 'fav') { if (X.fav[XS.cur]) delete X.fav[XS.cur]; else X.fav[XS.cur] = 1; xSave(); b.textContent = X.fav[XS.cur] ? '⭐ تو محبوب‌هاست' : '☆ افزودن به محبوب‌ها'; }
  else if (a === 'copy') { try { await navigator.clipboard.writeText(XS.out); toast('کپی شد'); } catch (e) { toast('کپی نشد'); } }
  else if (a === 'tgsend') { xQueue(XS.out.slice(0, 3000)); toast('تو صف ارسال رفت'); }
});
/* ---------- ثبت از پیامک بانک (متن پیست می‌شه؛ برنامه خودش پیامک‌ها رو نمی‌خونه) ---------- */
function xSmsParse(text) {
  const t = String(text || '').replace(/[۰-۹]/g, c => '۰۱۲۳۴۵۶۷۸۹'.indexOf(c)).replace(/[٠-٩]/g, c => '٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/[٬،]/g, ',').replace(/[−–]/g, '-');
  if (/رمز\s*(پویا|دوم|یکبار)|کد تایید|کد تأیید/.test(t)) return null;
  const out = /برداشت|خرید|کسر|پرداخت|کارمزد|انتقال از/, inn = /واریز|دریافت|سود سپرده|انتقال به حساب شما/, skip = /مانده|موجودی|^\s*(حساب|کارت|شماره|از کارت|به کارت|پیگیری|مرجع|کد)/;
  let best = null;
  for (const raw of t.split(/\n|؛/)) {
    /* تاریخ، ساعت و شماره کارت مبلغ نیستن */
    const line = raw.replace(/\d+(?:-\d+){2,}/g, ' ').replace(/\d{4}[\- ]?\d{2}[\d*]{2}[\- ]?[\d*]{4}[\- ]?\d{4}/g, ' ').replace(/(?<![\d,])(\d{2,4}\/)?\d{1,2}\/\d{1,2}(?![\d,])/g, ' ').replace(/(?<![\d,])(\d{4}[\-_])?\d{1,2}:\d\d(:\d\d)?/g, ' ');
    const part = line.replace(/(مانده|موجودی)[^\d\n]{0,12}[\d,]+/g, ' '); /* فقط عدد مانده حذف می‌شه */
    if (skip.test(part)) continue;
    const re = /([+\-])?\s*(\d{1,3}(?:,\d{3})+|\d{5,13})(?![\d\/*])\s*([+\-])?/g; let m;
    while ((m = re.exec(part))) {
      if (/[\d\/*.]/.test(part[m.index - 1] || '')) continue;
      const sign = m[1] || m[3] || '', key = /مبلغ/.test(line) || out.test(line) || inn.test(line);
      const score = (sign ? 4 : 0) + (key ? 3 : 0) + (m[2].includes(',') ? 2 : 0);
      if (score >= 2 && (!best || score > best.score)) best = { score, sign, raw: Number(m[2].replace(/,/g, '')), line };
    }
  }
  if (!best || !(best.raw > 0)) return null;
  const type = best.sign === '+' ? 'in' : best.sign === '-' ? 'out' : out.test(best.line) ? 'out' : inn.test(best.line) ? 'in' : out.test(t) ? 'out' : inn.test(t) ? 'in' : null;
  if (!type) return null;
  const amt = Math.round(/تومان|تومن/.test(best.line) ? best.raw : best.raw / 10);
  const bank = (t.match(/بانک\s+[\u0600-\u06FF]+/) || [''])[0];
  let ts = Date.now();
  const d = t.match(/(?<![\d,\/])((?:1[34]|0)\d\d?\/\d{1,2}\/\d{1,2})(?:\D{0,4}(\d{1,2}):(\d\d))?/);
  if (d) { const g = jDate(/^0\d\//.test(d[1]) ? '14' + d[1] : d[1]); if (g) { g.setHours(+(d[2] || 12), +(d[3] || 0), 0, 0); if (g.getTime() <= Date.now() + DAY) ts = g.getTime(); } }
  let h = 0; for (const c of t.replace(/\s/g, '')) h = (h * 31 + c.charCodeAt(0)) | 0;
  return { type, amt, bank, ts, h: 's' + h, dated: !!d };
}
/* ---------- ثبت خودکار: فقط تو برنامهٔ اندروید و با اجازهٔ کاربر ---------- */
const xSmsNative = () => window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.BankSms;
let xSmsBusy = false;
async function xSmsScan() {
  const n = xSmsNative(); if (!n || !X.smsAuto || xSmsBusy) return;
  xSmsBusy = true;
  try {
    const r = await n.read({ since: X.smsSince }); let added = 0;
    for (const m of (r && r.items) || []) {
      X.smsSince = Math.max(X.smsSince, m.date);
      const p = xSmsParse(m.body); if (!p || X.sms[p.h]) continue;
      const e = { id: uid(), ts: p.dated ? p.ts : Math.min(m.date, Date.now()), type: p.type, amt: p.amt, cat: p.type === 'in' ? 'in' : 'other', note: ('پیامک ' + p.bank).trim() };
      X.sms[p.h] = 1; addEntry(e); tgPush(tgLine(e)); added++;
    }
    xSave(); if (added) toast(faN(added) + ' تراکنش از پیامک ثبت شد ✅');
  } catch (e) {} finally { xSmsBusy = false; }
}
async function xSmsAuto(on) {
  if (!on) { X.smsAuto = false; xSave(); return xSms(); }
  const n = xSmsNative(); if (!n) return;
  let ok = false; try { ok = (await n.enable()).granted; } catch (e) {}
  if (!ok) { xSms(); return toast('اجازه داده نشد. راهنمای زیر دکمه رو ببین'); }
  X.smsAuto = true; X.smsSince = Date.now() - 86400000; xSave(); xSms(); toast('ثبت خودکار روشن شد ✅'); xSmsScan();
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) xSmsScan(); });
setInterval(xSmsScan, 30000); setTimeout(xSmsScan, 3000);
const xSmsAutoBox = () => xSmsNative()
  ? `<div class="sw"><label for="x-smsauto">ثبت خودکار پیامک‌های بانک</label><input id="x-smsauto" type="checkbox" ${X.smsAuto ? 'checked' : ''}></div><p class="hint">برنامه فقط پیامک‌های بانکی (برداشت، واریز، مانده) رو روی همین گوشی می‌خونه. هر وقت باز باشه یا بازش کنی ثبت می‌شن. اگه اجازه نداد: تنظیمات گوشی ← برنامه‌ها ← M4L7KI ← سه‌نقطه ← «اجازهٔ تنظیمات محدود»، بعد دوباره روشنش کن.</p>`
  : '<p class="hint">ثبت خودکار فقط تو نسخهٔ نصبی اندروید کار می‌کنه.</p>';
document.addEventListener('change', ev => { if (ev.target.id === 'x-smsauto') xSmsAuto(ev.target.checked); });
function xSms() {
  XS.sms = null;
  xOpen('ثبت از پیامک بانک', xSmsAutoBox() + '<p class="hint">متن پیامک رو کپی کن و اینجا پیست کن. قبل از ثبت، مبلغ رو بهت نشون می‌ده. مبلغ‌ها ریال فرض می‌شن و به تومان تبدیل می‌شن.</p><div class="field"><label for="x-sms">متن پیامک</label><textarea id="x-sms" rows="6"></textarea></div>' + xBtn('smsread', 'بخون', '', ' ') + '<div id="x-smsout"></div>');
}
function xSmsShow() {
  const p = xSmsParse(xVal('x-sms')), o = document.getElementById('x-smsout'); XS.sms = p;
  if (!p) { o.innerHTML = '<div class="insight">نتونستم مبلغ و نوعش رو تشخیص بدم. دستی ثبتش کن.</div>'; return; }
  o.innerHTML = `<div class="insight">${p.type === 'in' ? '🟢 واریزی' : '🔴 خرج'}${p.bank ? ' · ' + esc(p.bank) : ''}<br>${fmtDay(new Date(p.ts))}${X.sms[p.h] ? '<br>⚠️ این پیامک قبلاً ثبت شده.' : ''}</div>` +
    fld('x-smsamt', 'مبلغ (تومان)', `inputmode="numeric" value="${p.amt}"`) + (p.type === 'out' ? xSel('x-smscat', 'دسته', CATS.map(c => [c.id, c.name])) : '') + xBtn('smssave', 'ثبت کن', '', ' ');
}
function xSmsSave() {
  const p = XS.sms; if (!p) return;
  const amt = xNum(xVal('x-smsamt')); if (!amt) return toast('مبلغ رو درست وارد کن');
  const e = { id: uid(), ts: p.ts, type: p.type, amt, cat: p.type === 'in' ? 'in' : xVal('x-smscat') || 'other', note: ('پیامک ' + p.bank).trim() };
  X.sms[p.h] = 1; xSave(); addEntry(e); tgPush(tgLine(e)); XS.sms = null; burst(); xSms(); toast('ثبت شد ✅');
}
document.addEventListener('click', ev => {
  const b = ev.target.closest && ev.target.closest('[data-x]'); if (!b) return;
  if (b.dataset.x === 'smsread') xSmsShow();
  else if (b.dataset.x === 'smssave') { const p = XS.sms; if (p && X.sms[p.h]) twoStepX(b, xSmsSave); else xSmsSave(); }
});
/* ---------- خرید و رفت‌وآمد: لینک به سرویس‌های رسمی، بدون گرفتن رمز کاربر ---------- */
const XSHOP = { torob: ['ترب', 'https://torob.com/search/?query='], digi: ['دیجی‌کالا', 'https://www.digikala.com/search/?q='], basalam: ['باسلام', 'https://basalam.com/s?q='], divar: ['دیوار شیراز', 'https://divar.ir/s/shiraz?q='] };
const XGO = [['🚕', 'اسنپ', 'https://app.snapp.taxi/'], ['🚖', 'تپسی', 'https://app.tapsi.cab/'], ['🍔', 'اسنپ‌فود', 'https://snappfood.ir/'], ['✈️', 'علی‌بابا (بلیط)', 'https://www.alibaba.ir/']];
const xLink = (href, label, attrs) => `<a class="btn ghost" style="display:block;text-align:center;text-decoration:none" href="${href}" target="_blank" rel="noopener" ${attrs || ''}>${label}</a>`;
function xShopView() {
  xOpen('خرید و رفت‌وآمد', fld('x-shq', 'دنبال چی می‌گردی؟', 'placeholder="مثلاً هدفون بلوتوث" autocomplete="off"') +
    Object.keys(XSHOP).map(k => xLink(XSHOP[k][1], '🔎 جستجو در ' + XSHOP[k][0], `data-shop="${k}"`)).join('') +
    (X.qs.length ? '<div class="lbl">جستجوهای اخیر</div><div class="filters">' + X.qs.map((q, i) => `<button class="fchip" data-x="shq" data-id="${i}">${esc(q.q)}</button>`).join('') + '</div>' : '') +
    '<div class="lbl">رفت‌وآمد، غذا، سفر</div>' + XGO.map(g => xLink(g[2], g[0] + ' ' + g[1])).join('') +
    '<p class="hint">خرید و پرداخت تو سایت خودشون انجام می‌شه. بعدش خرجش رو تو برنامه ثبت کن.</p>');
}
document.addEventListener('click', ev => {
  const a = ev.target.closest && ev.target.closest('a[data-shop]');
  if (a) {
    const q = xVal('x-shq').slice(0, 80);
    if (!q) { ev.preventDefault(); return toast('اول اسم جنس رو بنویس'); }
    a.href = XSHOP[a.dataset.shop][1] + encodeURIComponent(q);
    X.qs = [{ q }, ...X.qs.filter(x => x.q !== q)].slice(0, 6); xSave(); return;
  }
  const b = ev.target.closest && ev.target.closest('[data-x="shq"]');
  if (b && X.qs[+b.dataset.id]) document.getElementById('x-shq').value = X.qs[+b.dataset.id].q;
});
const XTOOLS = [
  ['💰 پول', [['📩', 'ثبت از پیامک بانک', 'sms'], ['🧠', 'مشاور خرید', 'advisor'], ['🔁', 'بودجه انتقالی', 'rollover'], ['🪙', 'پس‌انداز خرد', 'round'], ['❓', 'دلیل خرج', 'why'], ['💎', 'دارایی‌ها', 'assets'], ['🏷️', 'مقایسه قیمت', 'list:price'], ['🧺', 'خرید هوشمند', 'smart'], ['🤝', 'دنگ', 'dongv'], ['🏦', 'قسط وام', 'loanv'], ['🚫', 'روز بدون خرج', 'nospend'], ['🐷', 'چالش ۵۲ هفته', 'w52'], ['🧮', 'ماشین حساب', 'calc']]],
  ['📈 گزارش', [['📊', 'گزارش', 'report'], ['🎭', 'حال و خرج', 'mood'], ['🕓', 'خط زمان', 'timeline'], ['🏆', 'سال من', 'year'], ['📤', 'گزارش تلگرامی', 'send']]],
  ['🎯 برنامه', [['🧩', 'پروژه مرحله‌ای', 'projects'], ['📏', 'قوانین من', 'list:rules'], ['🔔', 'یادآور', 'list:remind'], ['🎯', 'تمرکز عمیق', 'focus'], ['🌬️', 'تنفس', 'breath'], ['📓', 'دفتر سیاه', 'journal'], ['📷', 'عکس روزانه', 'photo'], ['⏳', 'روزشمار', 'days']]],
  ['🏠 زندگی', [['🛍️', 'خرید و رفت‌وآمد', 'shop'], ['👥', 'پیگیری آدم‌ها', 'list:follow'], ['📘', 'دفترچه راهنما', 'list:book'], ['📦', 'موجودی خونه', 'list:inv'], ['🍲', 'برنامه غذایی', 'list:meals'], ['❤️', 'سلامت', 'list:health'], ['🚨', 'اضطراری', 'emer']]],
  ['🔐 امنیت', [['🔒', 'قفل برنامه', 'pin'], ['🗝️', 'گاوصندوق', 'vault'], ['🔕', 'سکوت و تلگرام', 'xset']]]
];
const C = k => [XC[k][0], XC[k][1], 'c:' + k], L = k => [XL[k].i, XL[k].n, 'list:' + k], U = k => [XU[k][0], XU[k][1], 'u:' + k];
XTOOLS.push(
  ['🧮 حساب‌وکتاب', ['interest', 'compound', 'inflation', 'discount', 'vat', 'rule', 'goal', 'cash', 'profit', 'change', 'words', 'work'].map(C)],
  ['🛠️ کاربردی روزمره', ['gold', 'rent', 'fuel', 'power', 'overtime', 'age', 'diff', 'bmi'].map(C)],
  ['💼 دفتر مالی', ['subs', 'cheque', 'clients', 'wish', 'gifts', 'meter'].map(L)],
  ['🗂️ یادت نره', ['warranty', 'car', 'birth', 'exams', 'plants', 'lent', 'travel'].map(L)],
  ['🌱 رشد و سرگرمی', ['goals', 'books', 'movies', 'course', 'ideas', 'sport'].map(L)],
  ['⚡ ابزار سریع', ['lottery', 'coin', 'dice', 'pass', 'watch', 'timer', 'count'].map(U)]
);
const XVIEW = { advisor: () => xAdvisor(), rollover: xRollover, round: xRound, why: xWhy, assets: xAssets, smart: xSmart, dongv: () => xDong(), loanv: () => xLoan(), nospend: xNoSpend, report: () => xReport(7), mood: xMood, timeline: xTimeline, year: xYear, projects: xProjects, focus: xFocus, breath: xBreath, journal: xJournal, photo: xPhoto, emer: xEmer, pin: xPinSheet, vault: () => { XS.vault = null; xVault(); }, xset: xSettings, sms: xSms, shop: xShopView, send: xSendView, w52: x52, calc: xCalc, days: xDays };
function bkMark() { try { localStorage.setItem('m4l7ki_bk', Date.now()); } catch (e) {} }
function bkCard() {
  let t = 0; try { t = +localStorage.getItem('m4l7ki_bk') || 0; } catch (e) {}
  if (D.entries.length < 10 || Date.now() - t < 14 * 864e5) return '';
  return '<div class="card"><h2>پشتیبان بگیر</h2><p class="hint">دو هفته‌ست پشتیبان نگرفتی. اگه گوشی خراب بشه، اطلاعاتت از دست می‌ره.</p><div class="line"><button class="btn sm" data-a="encsave">🔐 پشتیبان رمزدار</button><button class="btn ghost sm" data-a="exjson">فایل ساده</button></div></div>';
}
function toolsCard() { return '<div class="card"><h2>جعبه‌ابزار m4l7ki</h2><button class="btn" data-x="hub">باز کردن ابزارها ✨</button></div>'; }
document.addEventListener('change', ev => {
  if (ev.target.id === 'x-file' && ev.target.files[0]) xPhotoSave(ev.target.files[0]);
  if (ev.target.id === 'x-silent') { X.silent = ev.target.checked; xSave(); toast(X.silent ? 'سکوت روشن شد' : 'سکوت خاموش شد'); }
});
document.addEventListener('click', async ev => {
  const b = ev.target.closest && ev.target.closest('[data-x]'); if (!b) return;
  const [a, sub] = b.dataset.x.split(':'), id = b.dataset.id;
  const item = k => xList(k).find(i => i.id === id), again = k => { xSave(); xListView(k); };
  if (a === 'hub') xHub();
  else if (a === 'open') xGo(id);
  else if (a === 'add') xAdd(sub);
  else if (a === 'del') twoStepX(b, () => { X.lists[sub] = xList(sub).filter(i => i.id !== id); again(sub); });
  else if (a === 'tick') { const i = item('rules'), k = todayKey(); i.ok = i.ok || []; if (!i.ok.includes(k)) i.ok.push(k); again('rules'); }
  else if (a === 'seen') { item('follow').last = Date.now(); again('follow'); }
  else if (a === 'inc' || a === 'dec') { const i = item('inv'); i.p = Math.max(0, i.p + (a === 'inc' ? 1 : -1)); again('inv'); }
  else if (a === 'advise') xAdvise();
  else if (a === 'wait') { if (XS.adv) { X.wait.push({ id: uid(), t: XS.adv.t, p: XS.adv.p, ts: Date.now() }); XS.adv = null; xSave(); xAdvisor(); } }
  else if (a === 'unwait') { X.wait = X.wait.filter(w => w.id !== id); xSave(); xAdvisor(); }
  else if (a === 'roundon') { X.round = { step: +xVal('x-step') || 10000, since: midnight(new Date()).getTime() }; xSave(); xRound(); }
  else if (a === 'roundoff') { X.round = null; xSave(); xRound(); }
  else if (a === 'why') { X.why[id] = sub; xSave(); xWhy(); }
  else if (a === 'report') xReport(+id);
  else if (a === 'copyrep') { try { await navigator.clipboard.writeText(XS.rep); toast('کپی شد'); } catch (e) { toast('کپی نشد'); } }
  else if (a === 'jadd') { const t = xVal('x-j'); if (!t) return toast('یه چیزی بنویس'); X.journal.push({ id: uid(), t: t.slice(0, 3000), ts: Date.now() }); if (xSave()) xJournal(); }
  else if (a === 'padd') { const t = xVal('x-t'), steps = xVal('x-s').split('\n').map(s => s.trim()).filter(Boolean).slice(0, 30); if (!t || !steps.length) return toast('اسم و مرحله‌ها رو بنویس'); X.projects.push({ id: uid(), t: t.slice(0, 120), steps: steps.map(s => ({ t: s.slice(0, 200), done: false })) }); xSave(); xProjects(); }
  else if (a === 'pdone') { const p = X.projects.find(x => x.id === id), s = p && p.steps.find(x => !x.done); if (s) s.done = true; xSave(); xProjects(); }
  else if (a === 'pdel') twoStepX(b, () => { X.projects = X.projects.filter(x => x.id !== id); xSave(); xProjects(); });
  else if (a === 'sadd') { const t = (XS.smart || [])[+id]; if (t) { addShop(t); xSmart(); } }
  else if (a === 'aadd') { const q = xNum(xVal('x-q')); if (!q) return toast('مقدار رو وارد کن'); X.assets.push({ id: uid(), k: xVal('x-k'), q }); xSave(); xAssets(); }
  else if (a === 'adel') twoStepX(b, () => { X.assets = X.assets.filter(x => x.id !== id); xSave(); xAssets(); });
  else if (a === 'loan') xLoanCalc();
  else if (a === 'dong') xDongCalc();
  else if (a === 'fstart') xFocusStart(+id);
  else if (a === 'fstop') { if (XS.armed || id === 'breath') xOverlayClose(); else { XS.armed = true; b.textContent = 'مطمئنی؟ دوباره بزن'; } }
  else if (a === 'pick') document.getElementById('x-file').click();
  else if (a === 'phdel') twoStepX(b, () => { try { localStorage.setItem(PHKEY, JSON.stringify(xPhotos().filter(p => p.k !== id))); } catch (e) {} xPhoto(); });
  else if (a === 'vopen') { const p = xVal('x-pw'); if (p.length < 4) return toast('رمز حداقل ۴ حرف باشه'); xVaultOpen(p); }
  else if (a === 'vadd') { const t = xVal('x-t'), s = xVal('x-s'); if (!t || !s || !XS.vault) return toast('عنوان و متن رو بنویس'); XS.vault.push({ t, s }); xVaultSave(); }
  else if (a === 'vdel') twoStepX(b, () => { XS.vault.splice(+id, 1); xVaultSave(); });
  else if (a === 'vlock') { XS.vault = null; xVault(); }
  else if (a === 'forgot') xForgot();
  else if (a === 'rclose') { const o = document.getElementById('xpin'); if (o) o.remove(); if (X.pin) xLock(); }
  else if (a === 'rcode') xRecover(xVal('x-code'));
  else if (a === 'radm') { try { await decryptBackup(licVault(), xVal('x-adm').toLowerCase()); xResetPw(); } catch (e) { toast('رمز اشتباهه'); } }
  else if (a === 'pinon') { const p = norm(xVal('x-pin')); if (!/^\d{4,8}$/.test(p)) return toast('رمز ۴ تا ۸ رقم'); if (p !== norm(xVal('x-pin2'))) return toast('دو تا رمز یکی نیستن'); const salt = uid(); X.pin = { salt, hash: await xHash(p, salt) }; xSave(); closeSheet(); toast('قفل روشن شد 🔒'); }
  else if (a === 'pinoff') { if (await xHash(norm(xVal('x-pin')), X.pin.salt) !== X.pin.hash) return toast('رمز اشتباهه'); X.pin = null; xSave(); closeSheet(); toast('قفل خاموش شد'); }
  else if (a === 'unlock') toast('رمز اشتباهه');
  else if (a === 'tgonly') { X.tgOnly = id; xSave(); xSettings(); }
  else if (a === 'echk') { X.emer[+id].done = !X.emer[+id].done; xSave(); xEmer(); }
  else if (a === 'eadd') { const t = xVal('x-t'); if (t) { X.emer.push({ t: t.slice(0, 80), done: false }); xSave(); xEmer(); } }
});
function twoStepX(btn, action) { if (btn.dataset.armed) return action(); btn.dataset.armed = '1'; btn.textContent = 'مطمئنی؟'; setTimeout(() => { delete btn.dataset.armed; btn.textContent = btn.dataset.x.startsWith('pdel') ? 'حذف پروژه' : btn.dataset.x.startsWith('phdel') ? 'حذف' : '×'; }, 3000); }

document.head.insertAdjacentHTML('beforeend', `<style>
.xbody{display:flex;flex-direction:column;gap:12px}
.xbody textarea,.xbody select{width:100%}
.xgrid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.xgrid button{display:flex;flex-direction:column;align-items:center;gap:6px;padding:12px 4px;border-radius:14px;border:1px solid var(--line);background:var(--s2);color:var(--ink);font-size:11px;animation:xin .35s both;transition:transform .15s,border-color .15s}
.xgrid button:active{transform:scale(.94);border-color:var(--gold)}
.xgrid i{font-style:normal;font-size:22px}
@keyframes xin{from{opacity:0;transform:translateY(10px)}}
#xover,#xpin{position:fixed;inset:0;z-index:200;background:#0A0A0B;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:22px;padding:24px}
.xgrid button[hidden],.xsec[hidden]{display:none!important}.x52{display:grid;grid-template-columns:repeat(7,1fr);gap:6px;margin:10px 0}.x52 button{padding:8px 0;border-radius:10px;border:1px solid #444;background:none;color:inherit;font:inherit}.x52 button.on{background:var(--gold,#d4af37);color:#111;border-color:transparent}#xpin{z-index:300;overflow:auto}#xpin .xbody{width:100%;max-width:420px}#xpin textarea{width:100%}#xpin img{width:90px}#xpin input{text-align:center;font-size:24px;letter-spacing:8px;width:200px}
.xclock{font-size:64px;font-weight:800;color:var(--gold2);direction:ltr}
.breath{width:180px;height:180px;border-radius:50%;background:radial-gradient(circle,var(--gold2),var(--gold) 60%,transparent 72%);animation:breath 14s ease-in-out infinite}
@keyframes breath{0%{transform:scale(.5)}28%,57%{transform:scale(1.15)}100%{transform:scale(.5)}}
.xphotos{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.xphotos figure{margin:0}.xphotos img{width:100%;border-radius:12px;display:block}.xphotos figcaption{font-size:10px;color:var(--mut)}
</style>`);

/* ---------- splash ---------- */
function splash() {
  const el = $('#splash'); if (!el) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { el.remove(); return; }
  for (let i = 0; i < 38; i++) {
    const p = document.createElement('i'); p.className = 'pt';
    p.style.cssText = `left:${Math.random() * 100}%;top:${Math.random() * 100}%;animation-delay:${(Math.random() * 2).toFixed(2)}s;animation-duration:${(1.4 + Math.random() * 1.6).toFixed(2)}s;width:${1 + Math.random() * 2}px;height:${1 + Math.random() * 2}px`;
    el.appendChild(p);
  }
  const done = () => { el.classList.add('out'); setTimeout(() => el.remove(), 600); };
  el.addEventListener('click', done); setTimeout(done, 2800);
}

/* ---------- boot ---------- */
splash();
load();
if (D.settings.tg && String(D.settings.tg.chat) === PUBLIC_CHAT) { D.settings.tg = { token: '', chat: '', on: false }; persist(); }
licInit();
migrateDebts();
render();
licCheck();
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
if (new URLSearchParams(location.search).get('voice') === '1') setTimeout(() => { if (!UI.locked) listen(); }, 500);
(function bootExtra() {
  const q = new URLSearchParams(location.search).get('tab');
  if (q && ['dash', 'plan', 'money', 'market', 'set'].includes(q)) { UI.tab = q; render(); }
  setTimeout(() => refreshMarkets(), 1200); mkAuto(); setTimeout(checkNotifs, 3000);
  setTimeout(() => refreshWeather(), 1500); wtAuto();
  setTimeout(() => refreshNews(), 1800); nwAuto();
})();

/* ---------- live clock (24h) ---------- */
let _clk = '';
function tickClock() {
  const el = document.getElementById('clk'); if (!el) return;
  const n = new Date(), p = x => String(x).padStart(2, '0'), fa = s => s.replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]);
  const t = [p(n.getHours()), p(n.getMinutes()), p(n.getSeconds())].join('');
  if (el.dataset.k !== 'ok') { el.dataset.k = 'ok'; _clk = ''; el.innerHTML = [0, 1, '', 2, 3, '', 4, 5].map(i => i === '' ? '<i class="cl">:</i>' : `<span class="dg${i > 3 ? ' sec' : ''}"></span>`).join(''); }
  const ds = el.querySelectorAll('.dg');
  for (let i = 0; i < 6; i++) if (t[i] !== _clk[i]) { const d = ds[i]; d.textContent = fa(t[i]); if (_clk) { d.classList.remove('flip'); void d.offsetWidth; d.classList.add('flip'); } }
  _clk = t;
}
setInterval(tickClock, 1000); tickClock();
new MutationObserver(() => { const el = document.getElementById('clk'); if (el && el.dataset.k !== 'ok') tickClock(); }).observe(document.body, { childList: true, subtree: true });

/* ---------- motion layer ---------- */
function motionAfter(app) {
  if (app.classList.contains('enter') && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    app.querySelectorAll('.big').forEach(el => {
      const node = el.firstChild; if (!node || node.nodeType !== 3) return;
      const txt = node.nodeValue, neg = /[-−]/.test(txt), to = parseInt(norm(txt).replace(/\D/g, ''), 10);
      if (!to) return;
      const t0 = performance.now(), step = now => { const k = Math.min(1, (now - t0) / 800); node.nodeValue = k < 1 ? (neg ? '−' : '') + fmt(to * (1 - Math.pow(1 - k, 3))) : txt; if (k < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    });
  }
  app.querySelectorAll('.item,.task,.tile,.row,.stat,.tk,.chip,.insight,.habit,.legend i,.dots7 i').forEach((el, i) => el.style.setProperty('--i', Math.min(i, 14)));
  if (app.classList.contains('enter')) {
    app.querySelectorAll('.meter i').forEach(el => { el.style.transformOrigin = getComputedStyle(document.documentElement).direction === 'rtl' ? 'right' : 'left'; });
    app.querySelectorAll('[data-cu]').forEach(el => { const to = +el.dataset.v; if (!isFinite(to)) return; const id = el.dataset.cu; const t0 = performance.now(); const step = now => { const k = Math.min(1, (now - t0) / 900), e = 1 - Math.pow(1 - k, 3); try { el.textContent = fmtP(to * e, id); } catch (_) { return; } if (k < 1) requestAnimationFrame(step); else el.textContent = fmtP(to, id); }; requestAnimationFrame(step); });
  }
}
document.addEventListener('pointerdown', e => {
  const b = e.target.closest && e.target.closest('.btn,.chip,.fchip,.mic,#tabs button'); if (!b) return;
  const r = b.getBoundingClientRect(), s = Math.max(r.width, r.height) * 2, d = document.createElement('span');
  d.className = 'rip'; d.style.cssText = `width:${s}px;height:${s}px;left:${e.clientX - r.left - s / 2}px;top:${e.clientY - r.top - s / 2}px`;
  b.appendChild(d); setTimeout(() => d.remove(), 650);
}, { passive: true });
/* ambient gold dust */
(function () {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const c = document.createElement('canvas'); c.id = 'bg'; document.body.prepend(c); const x = c.getContext('2d');
  let w, h, P = []; const rs = () => { w = c.width = innerWidth; h = c.height = innerHeight; }; rs(); addEventListener('resize', rs);
  for (let i = 0; i < 34; i++) P.push({ x: Math.random() * w, y: Math.random() * h, r: Math.random() * 1.6 + .4, v: Math.random() * .25 + .08, a: Math.random() * 6.28, s: Math.random() * .02 + .005 });
  (function f() { if (!document.hidden) { x.clearRect(0, 0, w, h); for (const p of P) { p.y -= p.v; p.a += p.s; if (p.y < -5) { p.y = h + 5; p.x = Math.random() * w; } const o = .25 + .25 * Math.sin(p.a); x.beginPath(); x.arc(p.x + Math.sin(p.a) * 12, p.y, p.r, 0, 6.283); x.fillStyle = `rgba(240,210,122,${o})`; x.shadowColor = '#D4AF37'; x.shadowBlur = 8; x.fill(); } } requestAnimationFrame(f); })();
})();

/* ---------- voice journal (activity log) ---------- */
const FUT = /(فردا|پس‌?فردا|باید|میخوام|می‌خوام|می خوام|یادم|یادآوری|بعدا|بعداً|ساعت\s*[\d۰-۹]|هفتهٔ?\s*بعد)/;
const WAKE = /(بلند شدم|بیدار شدم|پا شدم|از خواب پا شدم|از خواب بیدار)/, SLEEP = /(خوابیدم|می‌?رم بخوابم|میرم بخوابم|دارم می‌?خوابم|رفتم بخوابم)/;
const PAST = /(شدم|کردم|خوردم|رفتم|اومدم|آمدم|رسیدم|خوندم|خواندم|دیدم|زدم|نشستم|برگشتم|پختم|شستم|گرفتم|دادم|خریدم|خرید کردم|نوشیدم|خوردم|تموم کردم|تمام کردم|شروع کردم|رسوندم|زنگ زدم|حرف زدم)$/;
function logKind(text) {
  const t = text.replace(/[.!؟?،,]+$/g, '').trim();
  if (WAKE.test(t)) return 'wake'; if (SLEEP.test(t)) return 'sleep';
  if (FUT.test(t)) return null;
  if (/(خریدم|خرید کردم)/.test(t)) return 'buy';
  const toks = t.split(/\s+/); if (toks.length <= 8 && toks.some(w => PAST.test(w))) return 'log';
  return null;
}
function addLog(kind, text, fromVoice) {
  D.plan.log = D.plan.log || [];
  const title = kind === 'wake' ? 'بیدار شدم' : kind === 'sleep' ? 'خوابیدم' : text.trim();
  const l = { id: uid(), ts: Date.now(), kind, text: title };
  D.plan.log.push(l); persist(); render();
  if (kind === 'buy') {
    UI.needAmt = { text, ts: Date.now() };
    toast('ثبت شد: ' + title + ' · چقدر شد؟ مبلغ رو بگو', () => { UI.needAmt = null; rmLog(l.id); });
    if (fromVoice) speak('چقدر شد؟').then(() => { if (UI.needAmt) listen(); });
    return;
  }
  toast(`ثبت شد · ${faDig(hhmm(l.ts))} · ${title}`, () => rmLog(l.id));
  if (fromVoice) speak(kind === 'wake' ? 'صبح بخیر. ساعت بیدار شدنت ثبت شد' : 'ثبت شد');
}

/* ---------- بدهی و طلب ---------- */
const DEBT_OWED = /(طلبکار|طلب)/; // طلب = از طرف مقابل باید بگیرم (دارایی من)
const DEBT_OWE = /(بدهکار|بدهی)/; // بدهی = باید به طرف مقابل بدم (بدهی من)
const DEBT_STOP = /^(تومن|تومان|هزار|میلیون|میلیارد|ریال|از|به|برای|طلب|طلبم|طلبکار|طلبکارم|بدهی|بدهیم|بدهکار|بدهکارم|دارم|داره|داشتم|داشت|باید|بدم|بدم|بگیرم|بگیرمش|پول|یک|دو|سه|چهار|پنج|شش|هفت|هشت|نه|ده|و)$/;
function debtFromText(text) {
  const t = text.replace(/[.!؟?،,]+$/g, '').trim();
  const owed = DEBT_OWED.test(t), owe = DEBT_OWE.test(t);
  if (!owed && !owe) return null;
  if (/(بدهی|بدهیم|طلب|طلبم)\S*\s*(رو\s*|را\s*)?(دادم|گرفتم|تسویه|پرداخت)/.test(t)) return null; // تسویه، نه بدهی تازه
  const dir = owed || /بدهکاره|بهم\s*بدهکار/.test(t) ? 'owed' : 'owe'; // اگه هر دو کلمه بود، طلب رو ترجیح می‌دیم
  const p = parseEntry(t);
  const amt = p && p.amt ? p.amt : 0;
  if (!amt) return null;
  const words = t.split(/\s+/).filter(w => /^[\u0621-\u064A\u066E-\u06D3\u200c]+$/.test(w));
  const person = words.find(w => !DEBT_STOP.test(w) && w.length >= 2) || '';
  return { amt, dir, person, note: t };
}
function addDebt(d, fromVoice) {
  // بدون بخش جداگانه: مثل بقیهٔ چیزایی که با صدا می‌گی (بیدار شدم، خریدم و...)
  // می‌ره تو همون خط زمانی امروز.
  const label = d.dir === 'owed' ? 'طلب از' : 'بدهی به';
  const title = `${label} ${d.person || 'یه نفر'}: ${fmt(d.amt)} تومان`;
  D.plan.log = D.plan.log || [];
  const l = { id: uid(), ts: Date.now(), kind: 'debt', text: title, amt: d.amt, dir: d.dir };
  D.plan.log.push(l);
  (D.plan.debts = D.plan.debts || []).push({ id: l.id, who: d.person || '', amt: d.amt, paid: 0, dir: d.dir, ts: l.ts });
  persist(); render();
  toast('ثبت شد: ' + title, () => rmLog(l.id));
  if (fromVoice) speak(`${spokenMoney(d.amt)} ${label} ${d.person || ''} ثبت شد`);
  return l.id;
}
const dayKeyOf = ts => dkey(new Date(ts));
const hhmm = ts => { const d = new Date(ts), p = n => String(n).padStart(2, '0'); return p(d.getHours()) + ':' + p(d.getMinutes()); };
function rmLog(id) { D.plan.log = (D.plan.log || []).filter(x => x.id !== id); D.plan.debts = (D.plan.debts || []).filter(x => x.id !== id); persist(); render(); }
function logCard() {
  const k = todayKey(), L = (D.plan.log || []).filter(x => dayKeyOf(x.ts) === k).sort((a, b) => b.ts - a.ts);
  const E = D.entries.filter(e => dayKeyOf(e.ts) === k).map(e => ({ id: e.id, ts: e.ts, kind: e.type === 'in' ? 'in' : 'out', text: (e.type === 'in' ? '+' : '−') + fmt(e.amt) + ' · ' + (e.type === 'in' ? 'واریزی' : catName(e.cat)), money: 1 }));
  const all = [...L, ...E].sort((a, b) => b.ts - a.ts);
  const ic = { wake: '☀️', sleep: '🌙', buy: '🛍️', log: '•', debt: '🤝', in: '＋', out: '−' };
  return `<div class="card"><h2>خط زمانی امروز</h2>${all.length ? `<div class="tlist">${all.map(x => `<div class="trow ${x.kind}"><span class="tm num">${faDig(hhmm(x.ts))}</span><span class="td">${ic[x.kind] || '•'}</span><span class="tx">${esc(x.text)}</span>${x.money ? '' : `<button class="del" data-a="rmlog" data-id="${x.id}" aria-label="حذف">×</button>`}</div>`).join('')}</div>` : '<div class="empty">هنوز چیزی ثبت نشده. بگو «بلند شدم» یا «ناهار خوردم».</div>'}</div>`;
}
document.addEventListener('click', ev => { const b = ev.target.closest && ev.target.closest('[data-a=rmlog]'); if (b) rmLog(b.dataset.id); });

function safeLog() { try { return logCard(); } catch (e) { return ''; } }

/* ===================== نسخهٔ ۴۹: حرکت، میانبرها و نمای هفته ===================== */
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const TAB_ORDER = ['dash', 'plan', 'money', 'market', 'set'];

/* نمودار خرج ۷ روز اخیر */
function weekData() {
  const out = [], now = new Date();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i), k = dkey(d);
    out.push({ d, sum: D.entries.filter(e => e.type === 'out' && dkey(new Date(e.ts)) === k).reduce((n, e) => n + e.amt, 0) });
  }
  return out;
}
function weekCard() {
  const w = weekData(), max = Math.max(...w.map(x => x.sum)), total = w.reduce((n, x) => n + x.sum, 0);
  if (!total) return '';
  const money = n => hideAmt ? '•••' : toman(n);
  return `<div class="card week"><h2>خرج ۷ روز اخیر</h2><div class="wk">${w.map((x, i) => {
    const name = x.d.toLocaleDateString('fa-IR', { weekday: 'long' }), label = `${name}: ${money(x.sum)}`;
    return `<button type="button" class="wkb ${i === 6 ? 'now' : ''}" data-wk="${esc(label)}" aria-label="${esc(label)}"><i style="--h:${Math.max(4, Math.round(x.sum / max * 100))}%;--i:${i}"></i><span>${esc(name.charAt(0))}</span></button>`;
  }).join('')}</div><p class="hint wkv">جمع هفته: ${money(total)}</p></div>`;
}
document.addEventListener('click', ev => {
  const b = ev.target.closest('[data-wk]'); if (!b) return;
  const card = b.closest('.week'); card.querySelectorAll('.wkb').forEach(x => x.classList.toggle('sel', x === b));
  card.querySelector('.wkv').textContent = b.dataset.wk;
});

/* کشیدن انگشت برای رفتن به تب کناری (راست‌به‌چپ) */
let swipeStart = null;
document.addEventListener('touchstart', ev => {
  swipeStart = null;
  if (ev.touches.length !== 1 || !ev.target.closest('#app') || ev.target.closest('input,textarea,select,canvas,.filters')) return;
  for (let el = ev.target; el && el.id !== 'app'; el = el.parentElement) {
    if (el.scrollWidth > el.clientWidth + 4 && /auto|scroll/.test(getComputedStyle(el).overflowX)) return;
  }
  swipeStart = { x: ev.touches[0].clientX, y: ev.touches[0].clientY, t: Date.now() };
}, { passive: true });
document.addEventListener('touchcancel', () => { swipeStart = null; }, { passive: true });
document.addEventListener('touchend', ev => {
  if (!swipeStart) return;
  const dx = ev.changedTouches[0].clientX - swipeStart.x, dy = ev.changedTouches[0].clientY - swipeStart.y, dt = Date.now() - swipeStart.t;
  swipeStart = null;
  if (dt > 600 || Math.abs(dx) < 80 || Math.abs(dx) < 2 * Math.abs(dy)) return;
  const next = TAB_ORDER[TAB_ORDER.indexOf(UI.tab) + (dx > 0 ? 1 : -1)];
  const btn = next && document.querySelector(`#tabs [data-id="${next}"]`);
  if (btn) btn.click();
}, { passive: true });

/* موج لمس روی دکمه‌ها */
document.addEventListener('pointerdown', ev => {
  const b = ev.target.closest('.btn,.fchip,#tabs button,.qa-list button'); if (!b || calm()) return;
  const r = b.getBoundingClientRect(), s = Math.max(r.width, r.height) * 2, w = document.createElement('span');
  w.className = 'rip'; w.style.cssText = `width:${s}px;height:${s}px;left:${ev.clientX - r.left - s / 2}px;top:${ev.clientY - r.top - s / 2}px`;
  b.classList.add('rip-host'); b.appendChild(w); setTimeout(() => w.remove(), 550);
});

/* منوی میانبر */
function quickInit() {
  const box = document.createElement('div'); box.id = 'qa';
  box.innerHTML = `<div class="qa-bg" data-qa="close"></div><div class="qa-list" role="menu">
    <button type="button" data-qa="cmd">✍️ ثبت خرج یا کار</button>
    <button type="button" data-a="search">🔎 جستجو در همه‌چیز</button>
    <button type="button" data-x="hub">🧰 جعبه‌ابزار</button>
    <button type="button" data-a="hideamt">🙈 پنهان یا نمایش مبلغ‌ها</button>
    <button type="button" data-a="encsave">🔐 پشتیبان رمزدار</button></div>
    <button type="button" class="qa-fab" data-qa="toggle" aria-label="میانبرها" aria-expanded="false">＋</button>`;
  document.body.appendChild(box);
  const set = open => { box.classList.toggle('open', open); box.querySelector('.qa-fab').setAttribute('aria-expanded', String(open)); };
  box.addEventListener('click', ev => {
    const b = ev.target.closest('button,[data-qa]'); if (!b) return;
    const q = b.dataset.qa;
    if (q === 'toggle') { if (navigator.vibrate) navigator.vibrate(8); return set(!box.classList.contains('open')); }
    set(false);
    if (q === 'cmd') { const i = document.querySelector('#form input'); if (i) i.focus(); }
  });
  const place = () => {
    const dock = document.querySelector('#dock .in'), lock = document.querySelector('#lock');
    box.hidden = !lock.hidden || !document.querySelector('#sheet').hidden;
    if (dock) box.style.setProperty('--dockh', Math.max(0, innerHeight - dock.getBoundingClientRect().top) + 'px');
  };
  new MutationObserver(place).observe(document.querySelector('#lock'), { attributes: true });
  new MutationObserver(place).observe(document.querySelector('#sheet'), { attributes: true });
  addEventListener('resize', place); setTimeout(place, 300); place();
  let lastY = scrollY; /* موقع اسکرول به پایین کنار می‌ره تا روی محتوا نمونه */
  addEventListener('scroll', () => { const y = scrollY; if (Math.abs(y - lastY) < 6) return; box.classList.toggle('away', y > lastY && y > 40); lastY = y; }, { passive: true });
}

/* ظاهر شدن کارت‌ها موقع اسکرول + جشن وقتی همهٔ کارهای امروز تموم شد */
let dayDone = null;
function todayAllDone() {
  const k = todayKey(), t = D.plan.tasks.filter(x => x.date === k), h = D.plan.habits;
  return { k, all: t.length + h.length > 0 && t.every(x => x.done) && h.every(x => x.days[k]) };
}
const baseRender = render;
render = function () {
  baseRender();
  const app = document.querySelector('#app');
  if (app.classList.contains('enter') && !calm() && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver(list => list.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -30px 0px' });
    app.querySelectorAll('.card').forEach(c => { if (c.getBoundingClientRect().top > innerHeight) { c.classList.add('rv'); io.observe(c); } });
  }
  const now = todayAllDone();
  if (dayDone && dayDone.k === now.k && !dayDone.all && now.all) { burst(); toast('آفرین! همهٔ کارها و عادت‌های امروز تموم شد 🏆'); }
  dayDone = now;
};
dayDone = todayAllDone();
quickInit();
