/** 版本紀錄 掃碼投影 
 * 版本：20261227_v7
 *
 * ── 近 5 版更新概要 ──
 * 20261227_v7（2026-12-27）
 *   ・錄影設定改為麥克風、攝影機、電腦聲音、畫質與存放四個等高的框
 *   ・依視窗寬度排成四欄、兩欄或一欄，不再留下半邊空白
 *   ・手機投影區與錄影區同寬，分成 QR code、連線步驟、有效時間三格
 *   ・相關選項歸到所屬模組，操作提示移到開始錄影旁
 *   ・修正開啟頁面後馬上錄影，暫存可能被誤刪而中斷的問題
 * 20261227_v6（2026-12-27）
 *   ・沒收到電腦聲音時先攔下來，可重新選擇，或不錄電腦聲音繼續
 *   ・開始前提醒打開「分享時包含系統音訊」，並改正頁面上的開關名稱
 *   ・錄影中電腦聲音 10 秒沒有訊號會提醒，錄影不中斷
 *   ・沒有錄到電腦聲音的影片，會在清單和完成訊息中註明
 * 20261227_v5（2026-12-27）
 *   ・麥克風可即時監測音量、錄 3 秒試聽，錄影中 10 秒沒有聲音會提醒
 *   ・可播放測試音，並測試能否錄到電腦聲音
 *   ・沒有麥克風或攝影機的電腦會提示並照常錄影，接上後自動偵測
 *   ・同一時間只用一個麥克風，手機可當麥克風，電腦正在收音時會先詢問
 *   ・手機聲音直接錄進影片，預設不從喇叭播出；開啟回音消除與音量限制
 *   ・錄影可加入攝影機小視窗，預設勾選，可改形狀、大小、位置與鏡像
 * 20261227_v4（2026-12-27）
 *   ・錄影預設改為整個螢幕，並開啟麥克風；已用過的電腦保留原設定
 *   ・刪除錄影後改顯示已刪除，不再停留在錄影完成
 *   ・可指定固定的存放資料夾，錄完自動存檔；無法寫入時影片保留在清單
 * 20261227_v3（2026-12-27）
 *   ・新增電腦接收網頁 pc，開啟就顯示 QR code，不必安裝擴充功能
 *   ・新增螢幕錄影：投影分頁、視窗、整個螢幕、只錄聲音，可暫停與倒數
 *   ・可選麥克風與電腦聲音並調音量，設定影格率、畫質、解析度與游標
 *   ・錄影每 3 秒寫入暫存，誤關或當機後可找回；手機會顯示電腦正在錄影
 *   ・新增截圖與 F2、F3、F6 快速鍵
 *   ・擴充功能內建手機網頁網址並可恢復預設；網頁連結加上版本參數避免新舊檔混用
 *
 * ── 更早版本（簡要）──
 * 20261227_v2　修正無法透過 PeerJS 公用服務配對
 * 20261227_v1　初版：掃碼投影相機、照片、影片與網址
 */
/* 電腦接收頁：產生 QR code → 詢問是否允許 → 點對點接收 → 顯示 */
import qrcode from './vendor/qrcode.mjs';
const $ = (id) => document.getElementById(id);
const PANELS = ['pSet', 'pWait', 'pAsk', 'pConn', 'stage'];
const DEV = { ipad: 'iPad', iphone: 'iPhone', phone: 'Android 手機', tablet: 'Android 平板', other: '其他裝置' };
const MIME = { photo: ['image/jpeg'], video: ['video/mp4', 'video/quicktime', 'video/webm'] };
const KEY = 'sc-phone-url', EXT = location.protocol === 'chrome-extension:';
/* 擴充功能用內建網址；網頁版的手機網頁就在上一層，不需要設定 */
const DEFAULT = EXT ? 'https://hshs531-lib.github.io/scan-cast/' : new URL('../', location.href).href;

let state = 'init', base = '', sig, tokens = new Map(), cur = null, req = null, askT = 0, pc = null, dc = null, connT = 0, dropT = 0, file = null, blobUrl = '', toastT = 0, wake = null, pendingUrl = '', rejecting = 0;

function panel(id) { for (const p of PANELS) $(p).hidden = p !== id; $('bSet').hidden = !EXT || id !== 'pWait'; }
function readBase() { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } }
function checkBase(s) {
  s = String(s).trim();
  try { const u = new URL(s); if (u.username || u.password || (u.protocol !== 'https:' && !(u.protocol === 'http:' && u.hostname === 'localhost'))) return null; u.hash = ''; u.search = ''; return u.href; } catch { return null; }
}

/* ── QR code：一次性、會過期 ── */
function newQr(msg = '', cls = '') {
  if (!base) return showSet();
  if (cur) cur.exp = Math.min(cur.exp, Date.now());
  const id = SC.rand(8);
  cur = { id, key: SC.rand(16), exp: Date.now() + SC_CONFIG.QR_MINUTES * 60000, used: false };
  tokens.set(id, cur);
  while (tokens.size > 200) tokens.delete(tokens.keys().next().value);
  const url = base + '#v=2&p=' + sig.id + '&t=' + id + '&k=' + cur.key;
  drawQr(url);
  $('qr').dataset.expires = cur.exp;
  state = 'wait'; panel('pWait'); $('mWait').textContent = msg; $('mWait').className = 'msg ' + cls; tick();
}
function drawQr(text) {
  const q = qrcode(0, 'M'); q.addData(text); q.make();
  const n = q.getModuleCount(), s = 10, m = 4, c = $('qr'), g = c.getContext('2d');
  c.width = c.height = (n + m * 2) * s;
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#000';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) g.fillRect((x + m) * s, (y + m) * s, s, s);
}
function tick() {
  if (state === 'wait') { const left = (cur.exp - Date.now()) / 1000; if (left <= 0) newQr('上一個 QR code 已過期，這是新的。'); else $('left').textContent = SC.clock(Math.ceil(left)); }
  if (state === 'ask') { const left = Math.ceil((askT - Date.now()) / 1000); if (left <= 0) refuse('timeout'); else $('askLeft').textContent = left; }
}
setInterval(tick, 500);

function showSet() { state = 'set'; $('iUrl').value = base; $('mSet').textContent = ''; $('bSetX').hidden = !base; panel('pSet'); $('iUrl').focus(); }

/* ── 配對 ── */
/* 拒絕時短暫接通，只送出原因就關閉；不接收任何內容 */
async function reject(o, reason) {
  if (rejecting >= 5) return; rejecting++;
  const p = SC.newPc(); let done = false;
  const end = () => { if (done) return; done = true; rejecting--; clearTimeout(t); p.close(); };
  const t = setTimeout(end, 15000);
  p.ondatachannel = (e) => { const c = e.channel; const go = () => { c.send(JSON.stringify({ k: 'reject', why: reason })); setTimeout(end, 3000); }; c.onclose = end; if (c.readyState === 'open') go(); else c.onopen = go; };
  try { await answer(p, o); } catch { end(); }
}
async function answer(p, o) {
  await p.setRemoteDescription({ type: 'offer', sdp: o.sdp });
  await p.setLocalDescription(await p.createAnswer());
  await SC.waitIce(p);
  if (p.signalingState !== 'closed' && !sig.send('ANSWER', o.src, SC.answerOf(p, o.cid))) throw new Error('offline');
}
async function onSignal(m) {
  const q = m.payload, sdp = q?.sdp?.sdp, meta = q?.metadata;
  if (m.type !== 'OFFER' || typeof m.src !== 'string' || typeof sdp !== 'string' || sdp.length > 100000 || typeof q.connectionId !== 'string' || q.connectionId.length > 100) return;
  const o = { src: m.src, sdp, cid: q.connectionId };
  if (!meta || typeof meta !== 'object' || meta.v !== 2 || typeof meta.t !== 'string') return reject(o, 'unknown');
  const { t, iv, c } = meta, tok = tokens.get(t);
  const why = () => !tok ? 'unknown' : tok.used ? 'used' : Date.now() >= tok.exp ? 'expired' : state !== 'wait' ? 'busy' : '';
  if (why()) return reject(o, why());
  let b; try { if (typeof iv !== 'string' || typeof c !== 'string' || c.length > 5000) throw 0; b = await SC.open(tok.key, 'offer|' + t, { iv, c }); } catch { return reject(o, 'unknown'); }
  if (why()) return reject(o, why());           /* 解密期間狀態可能改變，再查一次 */
  if (!b.fp || b.fp !== SC.finger(sdp) || !/^\d{4}$/.test(b.code)) return reject(o, 'unknown');   /* 指紋不符＝連線資料被換過 */
  tok.used = true;
  req = { ...o, tok, dev: Object.hasOwn(DEV, b.dev) ? DEV[b.dev] : DEV.other };
  $('askDev').textContent = '裝置類型：' + req.dev; $('askCode').textContent = b.code;
  askT = Date.now() + SC_CONFIG.ASK_SECONDS * 1000; state = 'ask'; panel('pAsk'); tick(); $('bNo').focus();
}
function refuse(reason) {
  if (state !== 'ask') return;
  reject(req, reason); req = null;
  newQr(reason === 'timeout' ? '逾時未按允許，已拒絕連線。' : '已拒絕連線。');
}
async function allow() {
  if (state !== 'ask') return;
  state = 'conn'; greeted = false; panel('pConn');
  const r = req, p = pc = SC.newPc();
  try {
    const live = new MediaStream(); $('live').srcObject = live;
    p.ontrack = (e) => { if (e.track.kind === 'video') live.addTrack(e.track); else REC.phoneStream(new MediaStream([e.track])); };   /* 手機聲音交給錄影模組，預設不從喇叭播出 */
    p.ondatachannel = (e) => { if (p !== pc || dc) return; dc = e.channel; dc.binaryType = 'arraybuffer'; dc.onmessage = onData; dc.onclose = () => p === pc && finish('對方已結束投影。'); dc.onopen = hello; if (dc.readyState === 'open') hello(); };
    p.onconnectionstatechange = () => {
      if (p !== pc) return; const s = p.connectionState; clearTimeout(dropT);
      if (s === 'failed') finish(state === 'conn' ? failText : '連線中斷，請重新掃碼。', 'e');
      else if (s === 'disconnected') { toast('連線不穩定，正在等待恢復…'); dropT = setTimeout(() => p === pc && finish('連線中斷，請重新掃碼。', 'e'), 10000); }
    };
    connT = setTimeout(() => p === pc && state === 'conn' && finish(failText, 'e'), SC_CONFIG.CONNECT_SECONDS * 1000);
    await answer(p, r);
  } catch (e) { console.warn('allow', e.name); if (p === pc) finish(e.message === 'offline' ? '配對服務離線，請稍後再試。' : '無法建立連線，請重新掃碼。', 'e'); }
}
const failText = '無法直接連線。這個 Wi-Fi 可能禁止裝置互連，請讓電腦改連手機熱點後再試。';
/* 接通後先向手機證明自己有 QR code 的金鑰，再由手機加上影音軌 */
let greeted = false;
async function hello() {
  if (greeted || state !== 'conn') return; greeted = true;
  const p = pc, box = await SC.seal(req.tok.key, 'answer|' + req.tok.id, { fp: SC.finger(p.localDescription.sdp) });
  if (p === pc) tx({ k: 'hello', ...box });
}
async function addMedia(sdp) {
  const p = pc;
  try { await p.setRemoteDescription({ type: 'offer', sdp }); await p.setLocalDescription(await p.createAnswer()); if (p !== pc) return; tx({ k: 'sdp', sdp: p.localDescription.sdp }); goLive(); }
  catch (e) { console.warn('media', e.name); if (p === pc) finish('無法建立連線，請重新掃碼。', 'e'); }
}
function goLive() {
  if (state !== 'conn') return;
  clearTimeout(connT); state = 'live'; $('who').textContent = req.dev; show('idle'); panel('stage');
  tx({ k: 'ready' }); tx({ k: 'rec', on: REC.on });
  navigator.wakeLock?.request('screen').then((w) => { if (state === 'live') wake = w; else w.release(); }).catch(() => {});
}
function finish(msg, cls = '') {
  if (state !== 'live' && state !== 'conn') return;
  clearTimeout(connT); clearTimeout(dropT);
  const p = pc; pc = null; dc = null; req = null; file = null; p && p.close();
  clearMedia(); hideUrl(); $('live').srcObject = null; REC.phoneStream(null); wake?.release().catch(() => {}); wake = null;
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  newQr(msg, cls);
}

/* ── 接收內容 ── */
const tx = (o) => { if (dc && dc.readyState === 'open') dc.send(JSON.stringify(o)); };
function toast(t) { $('mStage').textContent = t; $('mStage').hidden = !t; clearTimeout(toastT); toastT = setTimeout(() => { $('mStage').hidden = true; }, 6000); }
function clearMedia() {
  $('clip').pause(); $('clip').removeAttribute('src'); $('clip').load(); $('photo').removeAttribute('src');
  if (blobUrl) URL.revokeObjectURL(blobUrl); blobUrl = ''; $('xfer').hidden = true;
}
function show(what) { for (const id of ['live', 'photo', 'clip', 'idle']) $(id).hidden = id !== what; }
function hideUrl() { pendingUrl = ''; $('ask2').hidden = true; }

function onData(e) {
  if (state === 'conn') { let m; try { m = JSON.parse(e.data); } catch { return; } if (m?.k === 'sdp' && typeof m.sdp === 'string' && m.sdp.length < 100000) addMedia(m.sdp); return; }
  if (state !== 'live') return;
  if (typeof e.data !== 'string') return onChunk(e.data);
  if (e.data.length > 8192) return;
  let m; try { m = JSON.parse(e.data); } catch { return; }
  if (!m || typeof m !== 'object') return;
  const clip = $('clip');
  switch (m.k) {
    case 'camera': file = null; clearMedia(); show('live'); $('live').play().catch(() => {}); break;
    case 'clear': file = null; clearMedia(); show('idle'); break;
    case 'file': startFile(m); break;
    case 'end': endFile(m); break;
    case 'cancel': file = null; $('xfer').hidden = true; toast('對方已取消傳送。'); break;
    case 'play': if (!clip.hidden) clip.play().catch(() => tx({ k: 'err', c: 'play' })); break;
    case 'pause': if (!clip.hidden) clip.pause(); break;
    case 'seek': if (!clip.hidden && Number.isFinite(m.s) && Number.isFinite(clip.duration)) clip.currentTime = Math.min(Math.max(0, m.s), clip.duration); break;
    case 'micask': REC.phoneAsk().then((y) => tx({ k: y ? 'micok' : 'micno' })); break;
    case 'mic': if (m.on === true) REC.phoneOn(); else REC.phoneOff(); break;
    case 'url': {
      const u = SC.cleanUrl(m.u); if (!u) return tx({ k: 'err', c: 'url' });
      pendingUrl = u; $('uHost').textContent = new URL(u).host; $('uFull').textContent = u; $('ask2').hidden = false; break;
    }
  }
}
function startFile(m) {
  file = null;
  const max = m.kind === 'photo' ? SC_CONFIG.MAX_PHOTO : SC_CONFIG.MAX_VIDEO;
  if (!Object.hasOwn(MIME, m.kind) || !MIME[m.kind].includes(m.mime)) return tx({ k: 'err', c: 'type', id: m.id });
  if (!Number.isSafeInteger(m.size) || m.size <= 0 || m.size > max) return tx({ k: 'err', c: 'size', id: m.id });
  file = { id: m.id, kind: m.kind, mime: m.mime, size: m.size, got: 0, parts: [], buf: [], bufN: 0, last: 0 };
  $('xferT').textContent = '正在接收' + (m.kind === 'photo' ? '照片' : '影片') + '（' + SC.size(m.size) + '）'; $('xferB').style.width = '0'; $('xfer').hidden = false;
}
function onChunk(d) {
  const f = file; if (!f) return;
  f.got += d.byteLength;
  if (f.got > f.size) { file = null; $('xfer').hidden = true; return tx({ k: 'err', c: 'size', id: f.id }); }
  f.buf.push(d); f.bufN += d.byteLength;
  if (f.bufN >= 8 << 20) { f.parts.push(new Blob(f.buf)); f.buf = []; f.bufN = 0; }   /* 大檔分段收成 Blob，減少記憶體 */
  const pct = Math.floor(f.got / f.size * 100);
  if (pct !== f.last) { f.last = pct; $('xferB').style.width = pct + '%'; tx({ k: 'got', id: f.id, pct }); }
}
function endFile(m) {
  const f = file; file = null; $('xfer').hidden = true; if (!f || f.id !== m.id) return;
  if (f.got !== f.size) return tx({ k: 'err', c: 'broken', id: f.id });
  clearMedia();
  blobUrl = URL.createObjectURL(new Blob([...f.parts, ...f.buf], { type: f.mime === 'video/quicktime' ? 'video/mp4' : f.mime }));
  const el = f.kind === 'photo' ? $('photo') : $('clip');
  const bad = () => { if (!el.hasAttribute('src')) return; clearMedia(); show('idle'); const v = f.kind === 'video'; toast(v ? '這台電腦無法播放這個影片格式。' : '無法顯示這張照片。'); tx({ k: 'err', c: v ? 'codec' : 'image', id: f.id }); };
  const good = () => { if (f.kind === 'video' && !el.videoWidth) return bad(); show(el.id); tx({ k: 'shown', id: f.id, kind: f.kind }); if (f.kind === 'video') el.play().catch(() => tx({ k: 'err', c: 'play' })); };
  el.onerror = bad; el[f.kind === 'photo' ? 'onload' : 'onloadedmetadata'] = good;
  el.src = blobUrl;
}
let lastT = 0;
const report = (force) => { const c = $('clip'); if (c.hidden || !c.hasAttribute('src')) return; const n = Date.now(); if (!force && n - lastT < 400) return; lastT = n; tx({ k: 'time', t: c.currentTime, d: Number.isFinite(c.duration) ? c.duration : 0, p: c.paused }); };
for (const ev of ['play', 'pause', 'seeked', 'ended', 'durationchange']) $('clip').addEventListener(ev, () => report(true));
$('clip').addEventListener('timeupdate', () => report(false));

/* ── 按鈕 ── */
$('bSet').onclick = () => { if (state === 'wait') showSet(); };
$('bSetX').onclick = () => newQr();
$('bSetD').onclick = () => { base = DEFAULT; try { localStorage.removeItem(KEY); } catch {} newQr('已恢復預設網址。', 'ok'); };
$('fSet').onsubmit = (e) => {
  e.preventDefault(); const u = checkBase($('iUrl').value);
  if (!u) { $('mSet').textContent = '請輸入 https 開頭的完整網址。'; return; }
  base = u; try { localStorage.setItem(KEY, u); } catch {} newQr();
};
$('bNew').onclick = () => newQr('已換成新的 QR code，舊的不能再用。');
$('bYes').onclick = allow; $('bNo').onclick = () => refuse('denied');
$('bEnd').onclick = () => finish('已結束投影。');
$('bFull').onclick = () => document.fullscreenElement ? document.exitFullscreen() : $('stage').requestFullscreen().catch(() => toast('無法切換全螢幕。'));
document.addEventListener('fullscreenchange', () => { $('bFull').textContent = document.fullscreenElement ? '離開全螢幕' : '全螢幕'; });
$('bOpen').onclick = () => { if (pendingUrl) window.open(pendingUrl, '_blank', 'noopener,noreferrer'); hideUrl(); tx({ k: 'opened' }); };
$('bSkip').onclick = () => { hideUrl(); tx({ k: 'skipped' }); };
window.addEventListener('beforeunload', (e) => { if (state === 'live') e.preventDefault(); });
window.addEventListener('pagehide', () => { sig.close(); pc && pc.close(); });

window.addEventListener('sc-mic-off', () => tx({ k: 'micoff' }));
window.addEventListener('sc-rec', (e) => tx({ k: 'rec', on: e.detail }));

/* ── 啟動 ── */
$('ver').textContent = '版本 ' + VERSION; SC.fontSeg($('fs'));
base = (EXT && checkBase(readBase())) || checkBase(DEFAULT) || '';
sig = new SC.Signal(SC.randId()); sig.onmessage = onSignal;
sig.onstate = (on) => { $('sig').textContent = on ? '配對服務已連線' : '配對服務離線，重試中'; $('sig').classList.toggle('on', on); };
sig.connect().catch(() => { $('sig').textContent = '配對服務離線，重試中'; });
base ? newQr() : showSet();
