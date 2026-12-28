/** 版本紀錄 掃碼投影 
 * 版本：20261228_v2
 *
 * ── 近 5 版更新概要 ──
 * 20261228_v2（2026-12-28）
 *   ・攝影機小視窗可用滑鼠、觸控或方向鍵移到任意位置，縮小版螢幕與錄影預覽都能拖曳，靠近角落會自動對齊
 *   ・倒數時先檢查麥克風有沒有聲音，錄影中 5 秒沒有聲音就提醒，聲音恢復後提醒自動收起
 *   ・錄影改為每秒寫入暫存，剛開始就中斷也能找回大部分內容
 *   ・暫停後繼續錄影時重新計算無聲時間，避免誤報
 * 20261228_v1（2026-12-28）
 *   ・錄影面板緊縮：上排聲音、下排畫面，小視窗位置改在縮小版螢幕的四個角落選擇
 *   ・錄影範圍新增自選範圍，可在截圖上拖曳、輸入寬高或選常用尺寸；整個螢幕改名為全螢幕
 *   ・USB 輸入可選 720p、1080p 或最高，顯示中也能切換，並標示實際收到的規格
 *   ・名稱改為手機/平板投影，以及 USB 輸入（手機/平板投影，不用掃碼）
 *   ・電腦與手機都說明掃碼投影不傳送 App 聲音；手機麥克風沒有從喇叭播出時會提醒
 * 20261227_v9（2026-12-27）
 *   ・手機按返回或「結束投影」時先詢問，並停用下拉重新整理與滑動返回；電腦按「結束投影」也會先詢問
 *   ・中斷後保留最後畫面，手機 2 分鐘內回到原分頁會自動接回，不用重新掃碼，並恢復相機與麥克風
 *   ・切換 App、來電或鎖屏時電腦會顯示手機暫時離開，回來後自動檢查連線與相機
 *   ・USB 裝置鬆脫後 2 分鐘內接回會自動繼續顯示，只有聲音中斷時也會自動恢復
 *   ・錄影中麥克風、攝影機拔掉再接回會自動恢復；保持螢幕開啟，空間不足 1 GB 先提醒
 *   ・電腦睡醒或網路恢復時立刻重新連上配對服務
 * 20261227_v8（2026-12-27）
 *   ・手機投影新增 USB 輸入：手機經 HDMI 轉接器與擷取卡，顯示整個畫面與聲音，不用掃碼也不經過 OBS
 *   ・自動配對同一張擷取卡的影像與聲音；選到一般麥克風時先提醒可能有尖叫聲
 *   ・聲音從電腦喇叭播出，錄影時算電腦聲音，只錄一次
 *   ・裝置被占用、沒有權限或中途拔線時會說明原因，接回後可重新開始
 * 20261227_v7（2026-12-27）
 *   ・錄影設定改為麥克風、攝影機、電腦聲音、畫質與存放四個等高的框
 *   ・依視窗寬度排成四欄、兩欄或一欄，不再留下半邊空白
 *   ・手機投影區與錄影區同寬，分成 QR code、連線步驟、有效時間三格
 *   ・相關選項歸到所屬模組，操作提示移到開始錄影旁
 *   ・修正開啟頁面後馬上錄影，暫存可能被誤刪而中斷的問題
 *
 * ── 更早版本（簡要）──
 * 20261227_v6　電腦聲音未開啟時先提醒
 * 20261227_v5　麥克風監測、手機當麥克風、攝影機小視窗
 * 20261227_v4　錄影預設值、刪除提示與固定存放資料夾
 * 20261227_v3　新增電腦接收網頁、螢幕錄影與截圖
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
/* 中斷後保留畫面等待接回。keeps：目前與上一組一次性憑證，手機確認收到新的才作廢舊的 */
let keeps = [], canKeep = false, holdEnd = 0, holdWas = '', idleT = 0, lastTick = Date.now();
const linking = () => state === 'conn' || state === 'back';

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
setInterval(() => {
  const n = Date.now(); if (n - lastTick > 90000 && !document.hidden) sig.kick(true); lastTick = n;          /* 電腦剛睡醒：配對服務的連線多半已失效 */
  if ((state === 'hold' || state === 'back' || state === 'uhold') && holdEnd) { const left = Math.ceil((holdEnd - n) / 1000); $('hLeft').textContent = SC.clock(left); if (left <= 0 && state !== 'back') endHold('等待時間已過，已結束。'); }
  tick(); usbTick();
}, 500);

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
  const { t, iv, c } = meta, kp = keeps.find((x) => x.id === t); if (kp) return comeBack(o, kp, meta); const tok = tokens.get(t);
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
  state = 'conn'; panel('pConn'); link();
}
async function link() {
  greeted = false; const r = req, p = pc = SC.newPc(); dc = null;
  try {
    const live = new MediaStream(); $('live').srcObject = live;
    p.ontrack = (e) => { if (e.track.kind === 'video') live.addTrack(e.track); else REC.phoneStream(new MediaStream([e.track])); };   /* 手機聲音交給錄影模組，預設不從喇叭播出 */
    p.ondatachannel = (e) => { if (p !== pc || dc) return; dc = e.channel; dc.binaryType = 'arraybuffer'; dc.onmessage = onData; dc.onclose = () => p === pc && broken('對方已結束投影。'); dc.onopen = hello; if (dc.readyState === 'open') hello(); };
    p.onconnectionstatechange = () => {
      if (p !== pc) return; const s = p.connectionState; clearTimeout(dropT);
      if (s === 'failed') broken(state === 'conn' ? failText : '連線中斷，請重新掃碼。', 'e');
      else if (s === 'disconnected') { toast('連線不穩定，正在等待恢復…'); dropT = setTimeout(() => p === pc && broken('連線中斷，請重新掃碼。', 'e'), 10000); }
      else if (s === 'connected' && state === 'live') toast('');
    };
    connT = setTimeout(() => p === pc && linking() && broken(failText, 'e'), SC_CONFIG.CONNECT_SECONDS * 1000);
    await answer(p, r);
  } catch (e) { console.warn('allow', e.name); if (p === pc) broken(e.message === 'offline' ? '配對服務離線，請稍後再試。' : '無法建立連線，請重新掃碼。', 'e'); }
}
const failText = '無法直接連線。這個 Wi-Fi 可能禁止裝置互連，請讓電腦改連手機熱點後再試。';
/* 接通後先向手機證明自己有 QR code 的金鑰，再由手機加上影音軌 */
let greeted = false;
async function hello() {
  if (greeted || !linking()) return; greeted = true;
  const p = pc, box = await SC.seal(req.tok.key, 'answer|' + req.tok.id, { fp: SC.finger(p.localDescription.sdp) });
  if (p === pc) tx({ k: 'hello', ...box });
}
async function addMedia(sdp) {
  const p = pc;
  try { await p.setRemoteDescription({ type: 'offer', sdp }); await p.setLocalDescription(await p.createAnswer()); if (p !== pc) return; tx({ k: 'sdp', sdp: p.localDescription.sdp }); goLive(); }
  catch (e) { console.warn('media', e.name); if (p === pc) broken('無法建立連線，請重新掃碼。', 'e'); }
}
function goLive() {
  if (!linking()) return; const again = state === 'back';
  clearTimeout(connT); state = 'live'; $('who').textContent = req.dev;
  if (!again) { show('idle'); panel('stage'); }
  else {                                                             /* 接回：照片與影片照常顯示；相機等手機重新開啟 */
    $('hold').hidden = true; holdEnd = 0; toast('手機已接回。'); if (holdWas !== 'live') { show(holdWas); report(true); }
    else { clearTimeout(idleT); idleT = setTimeout(() => { if (state === 'live' && !$('still').hidden) { show('idle'); toast('手機已接回，請在手機按「開始投影相機」。'); } }, 15000); }
  }
  tx({ k: 'ready' }); issue(); tx({ k: 'rec', on: REC.on });
  navigator.wakeLock?.request('screen').then((w) => { if (state === 'live') wake = w; else w.release(); }).catch(() => {});
}
/* 每次接通都換新憑證，經點對點加密通道交給手機，不經配對服務 */
function issue() { const k = { id: SC.rand(8), key: SC.rand(16) }; keeps = [k, ...keeps].slice(0, 2); canKeep = false; tx({ k: 'keep', p: sig.id, t: k.id, key: k.key }); }
/* 中斷：手機有憑證就保留畫面等它回來，否則照舊結束 */
function broken(msg, cls) { if (state === 'back' || (state === 'live' && (canKeep || keeps.length > 1))) hold(); else finish(msg, cls); }
function hold() {
  if (state === 'live') { holdWas = ['live', 'photo', 'clip'].find((id) => !$(id).hidden) || 'idle'; if (holdWas === 'live') still(); holdEnd = Date.now() + SC_CONFIG.KEEP_SECONDS * 1000; }
  clearTimeout(connT); clearTimeout(dropT); clearTimeout(idleT); const p = pc; pc = null; dc = null; file = null; p && p.close();
  state = 'hold'; $('xfer').hidden = true; hideUrl(); toast(''); micNote(false); $('live').srcObject = null; REC.phoneStream(null); holdUi('手機連線中斷，等待手機回來', '請在手機回到原本的分頁，會自動接回，不用重新掃碼。');
}
function holdUi(t, m) { $('hT').textContent = t; $('hM').textContent = m; $('hLeft').textContent = SC.clock(Math.ceil((holdEnd - Date.now()) / 1000)); $('hold').hidden = false; }
/* 保留最後一格畫面 */
function still() { const v = $('live'), c = $('still'); if (!v.videoWidth) return show('idle'); c.width = v.videoWidth; c.height = v.videoHeight; try { c.getContext('2d').drawImage(v, 0, 0); } catch {} show('still'); }
/* 手機麥克風預設不播出，避免讓人以為沒有聲音 */
let micT = 0;
function micNote(on) { $('micN').hidden = !on; clearTimeout(micT); if (on) micT = setTimeout(() => { $('micN').hidden = true; }, 15000); }
$('micX').onclick = () => micNote(false); $('micP').onclick = () => { micNote(false); $('rSpk').click(); };
function endHold(msg) { if (state === 'uhold') return endUsb(msg); finish(msg); }
async function comeBack(o, kp, meta) {
  if (!['live', 'hold', 'back'].includes(state)) return reject(o, 'busy');
  let b; try { if (typeof meta.iv !== 'string' || typeof meta.c !== 'string' || meta.c.length > 5000) throw 0; b = await SC.open(kp.key, 'offer|' + kp.id, { iv: meta.iv, c: meta.c }); } catch { return reject(o, 'unknown'); }
  if (!keeps.includes(kp) || !b.fp || b.fp !== SC.finger(o.sdp)) return reject(o, 'unknown');
  if (state === 'live' || state === 'back') hold(); if (state !== 'hold') return;          /* 手機先重新整理、電腦還沒發現中斷 */
  req = { ...o, tok: kp, dev: Object.hasOwn(DEV, b.dev) ? DEV[b.dev] : DEV.other }; state = 'back'; $('hT').textContent = '手機回來了，正在接回…'; link();
}
function finish(msg, cls = '') {
  if (!['live', 'conn', 'hold', 'back'].includes(state)) return;
  clearTimeout(connT); clearTimeout(dropT); clearTimeout(idleT); keeps = []; canKeep = false; holdEnd = 0; $('hold').hidden = true; tx({ k: 'bye' });
  const p = pc, d = dc; pc = null; dc = null; req = null; file = null; if (d) d.onmessage = null; p && setTimeout(() => p.close(), 300);
  micNote(false); clearMedia(); hideUrl(); $('live').srcObject = null; REC.phoneStream(null); wake?.release().catch(() => {}); wake = null;
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  newQr(msg, cls);
}

/* ── 接收內容 ── */
const tx = (o) => { if (dc && dc.readyState === 'open') dc.send(JSON.stringify(o)); };
function toast(t, stay) { $('mStage').textContent = t; $('mStage').hidden = !t; clearTimeout(toastT); if (!stay) toastT = setTimeout(() => { $('mStage').hidden = true; }, 6000); }
function clearMedia() {
  $('clip').pause(); $('clip').removeAttribute('src'); $('clip').load(); $('photo').removeAttribute('src');
  if (blobUrl) URL.revokeObjectURL(blobUrl); blobUrl = ''; $('xfer').hidden = true;
}
function show(what) { if (what !== 'still') clearTimeout(idleT); for (const id of ['live', 'photo', 'clip', 'idle', 'still']) $(id).hidden = id !== what; }
function hideUrl() { pendingUrl = ''; $('ask2').hidden = true; }

function onData(e) {
  if (linking()) { let m; try { m = JSON.parse(e.data); } catch { return; } if (m?.k === 'sdp' && typeof m.sdp === 'string' && m.sdp.length < 100000) addMedia(m.sdp); return; }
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
    case 'kept': canKeep = true; keeps.length = Math.min(keeps.length, 1); break;
    case 'bye': finish('對方已結束投影。'); break;
    case 'away': toast(m.on === true ? '手機暫時離開這個網頁，畫面可能會停住。' : '', m.on === true); break;
    case 'cancel': file = null; $('xfer').hidden = true; toast('對方已取消傳送。'); break;
    case 'play': if (!clip.hidden) clip.play().catch(() => tx({ k: 'err', c: 'play' })); break;
    case 'pause': if (!clip.hidden) clip.pause(); break;
    case 'seek': if (!clip.hidden && Number.isFinite(m.s) && Number.isFinite(clip.duration)) clip.currentTime = Math.min(Math.max(0, m.s), clip.duration); break;
    case 'micask': REC.phoneAsk().then((y) => tx({ k: y ? 'micok' : 'micno' })); break;
    case 'mic': if (m.on === true) REC.phoneOn(); else REC.phoneOff(); micNote(m.on === true && !REC.on && !$('rSpk').checked); break;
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

/* ── USB 輸入：手機經 HDMI 轉接器與擷取卡接到電腦，畫面與聲音直接由這一頁讀取，不經網路 ── */
const CAPV = /capture|hdmi|usb video|cam link|elgato|avermedia|live gamer|shadowcast|magewell|擷取/i, CAPA = /capture|hdmi|digital audio|cam link|elgato|avermedia|live gamer|shadowcast|magewell|擷取/i, UKEY = 'sc-usb';
const USBERR = { NotFoundError: '找不到裝置，請確認擷取卡已接上。', OverconstrainedError: '找不到選擇的裝置，請重新選擇。', NotAllowedError: '沒有使用權限，請按網址列左側的圖示，允許攝影機和麥克風。', NotReadableError: '裝置被其他程式占用（例如 OBS 或視訊會議），請先關閉那個程式。' };
let usbTry = 0, usbV = [], usbA = [], usb = null, usbBusy = false, usbPick = {}, usbT = 0;
try { usbPick = JSON.parse(localStorage.getItem(UKEY) || '{}') || {}; } catch {}
const uSay = (t, c = '') => { $('uMsg').textContent = t; $('uMsg').className = 'msg ' + c; };
const usbR = () => ['720', '1080', 'max'].includes(usbPick.r) ? usbPick.r : '1080', USBRES = { 720: [1280, 720], 1080: [1920, 1080], max: [3840, 2160] };
const usbWant = (id) => { const [w, h] = USBRES[usbR()]; return { video: { deviceId: { exact: id }, width: { ideal: w }, height: { ideal: h }, frameRate: { ideal: 60 } } }; };
const keepPick = () => { usbPick = { v: $('uV').value, a: $('uA').value, r: usbR() }; try { localStorage.setItem(UKEY, JSON.stringify(usbPick)); } catch {} };
/* 同一張擷取卡的聲音裝置：先比對同一組，再找名稱像擷取卡的；都沒有就不使用聲音，避免誤開麥克風 */
function pairOf(v) { return (v && usbA.find((d) => d.groupId && d.groupId === v.groupId)) || (v && CAPV.test(v.label) && usbA.find((d) => CAPA.test(d.label))) || null; }
async function usbList(keep = true) {
  let l = []; try { l = await navigator.mediaDevices.enumerateDevices(); } catch {}
  const ok = (d) => d.deviceId && d.label && !['default', 'communications'].includes(d.deviceId), v0 = $('uV').value, a0 = $('uA').value;
  const anyV = l.some((d) => d.kind === 'videoinput'); usbV = l.filter((d) => d.kind === 'videoinput' && ok(d)); usbA = l.filter((d) => d.kind === 'audioinput' && ok(d));
  $('uV').replaceChildren(...(usbV.length ? usbV.map((d) => new Option(d.label, d.deviceId)) : [new Option(anyV ? '按「尋找裝置」列出' : '沒有偵測到裝置', '')]));
  $('uA').replaceChildren(new Option('不使用聲音', 'none'), ...usbA.map((d) => new Option(d.label, d.deviceId)));
  const has = (a, id) => a.find((d) => d.deviceId === id), v = (keep && has(usbV, v0)) || has(usbV, usbPick.v) || usbV.find((d) => CAPV.test(d.label)) || usbV[0];
  if (v) $('uV').value = v.deviceId;
  $('uA').value = keep && v && v.deviceId === v0 && (a0 === 'none' || has(usbA, a0)) ? a0 : v && v.deviceId === usbPick.v && (usbPick.a === 'none' || has(usbA, usbPick.a)) ? usbPick.a : pairOf(v)?.deviceId || 'none';
  $('uV').disabled = $('uA').disabled = !usbV.length; $('uGo').disabled = usbBusy || !usbV.length;
}
/* 瀏覽器允許後才看得到裝置名稱；問完立刻關閉，不會留著攝影機 */
async function usbFind() {
  if (usbBusy) return; usbBusy = true; $('uFind').disabled = $('uGo').disabled = true; uSay('請在 Chrome 的詢問視窗按「允許」。');
  const once = async (c) => (await navigator.mediaDevices.getUserMedia(c)).getTracks().forEach((t) => t.stop()); let err = null;
  try { await once({ video: true, audio: true }); } catch (e) { err = e; if (e.name !== 'NotAllowedError') { for (const c of [{ video: true }, { audio: true }]) { try { await once(c); } catch (x) { if (c.video) err = x; } } } }
  usbBusy = false; $('uFind').disabled = false; await usbList(); REC.devices();
  if (!usbV.length) return uSay(USBERR[err?.name] || '沒有偵測到裝置，請確認擷取卡已接上。', 'e');
  uSay(usbV.some((d) => CAPV.test(d.label)) ? '已找到擷取裝置，按「開始顯示」。' : '沒有看到名稱像擷取卡的裝置，請自行選擇影像來源。', 'ok');
}
async function usbStart() {
  if (state !== 'wait' || usbBusy || !$('uV').value) return;
  const v = usbV.find((d) => d.deviceId === $('uV').value), a = usbA.find((d) => d.deviceId === $('uA').value); let useA = a;
  if (a && !CAPA.test(a.label) && !(v && CAPV.test(v.label) && a.groupId && a.groupId === v.groupId)) {
    const y = await REC.ask('「' + a.label + '」看起來是一般麥克風。它的聲音會從喇叭播出，可能產生尖叫聲。要播出嗎？', '仍要播出', '只顯示畫面'); if (y === null) return; if (!y) useA = null;
  }
  if (state === 'wait') { uSay('正在開啟裝置…'); usbOpen(v, useA); }
}
/* again：中斷後自動恢復，失敗就等下一次 */
async function usbOpen(v, useA, again = false) {
  const from = state; usbBusy = true; $('uGo').disabled = true; let vs, as = null, warn = '';
  const get = (c) => navigator.mediaDevices.getUserMedia(c), stopAll = () => [vs, as].forEach((s) => s?.getTracks().forEach((t) => t.stop()));
  try { vs = await get(usbWant(v.deviceId)); }
  catch (e) { usbBusy = false; if (again) return; await usbList(); return uSay(USBERR[e.name] || '無法開啟這個裝置，請重新插拔後再試。', 'e'); }
  /* 這是節目聲音，不是人聲：關掉降噪、回音消除與自動音量，避免音樂失真 */
  if (useA) try { as = await get({ audio: { deviceId: { exact: useA.deviceId }, echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: { ideal: 2 } } }); } catch (e) { warn = '聲音裝置無法使用，目前只有畫面。'; }
  usbBusy = false; $('uGo').disabled = false;
  if (state !== from) { stopAll(); return uSay(''); }                 /* 開啟期間有人掃碼連線，讓給掃碼投影 */
  const u = usb = { vs, as, v, a: as ? useA : null, want: useA }; if (!again) keepPick(); state = 'usb'; uSay(''); $('hold').hidden = true; holdEnd = 0;
  $('live').srcObject = vs; $('live').play().catch(() => {}); if (as) { $('uSnd').srcObject = as; $('uSnd').play().catch(() => toast('聲音沒有播出，請點一下畫面。')); }
  $('who').textContent = 'USB 輸入'; $('bEnd').textContent = '結束顯示'; show('live'); panel('stage'); REC.usb(u); if (warn) toast(warn); else if (again) toast('USB 輸入已恢復。');
  vs.getVideoTracks()[0].onended = () => { if (usb === u) usbLost(u); };
  usbEar(u); usbSpec(u, !warn && !again);
  clearTimeout(usbT); usbT = setTimeout(() => { if (usb === u && !$('live').videoWidth) toast('還沒收到畫面，請確認手機已接上 HDMI 轉接器並解鎖。'); }, 5000);
  navigator.wakeLock?.request('screen').then((w) => { if (usb === u) wake = w; else w.release(); }).catch(() => {});
}
/* 顯示實際收到的規格；擷取卡不支援所選解析度時說明 */
async function usbSpec(u, tell) {
  const v = $('live'); $('uR2').hidden = false; $('uSpec').hidden = true; for (let i = 0; i < 50 && usb === u && !v.videoWidth; i++) await new Promise((r) => setTimeout(r, 100)); if (usb !== u || state !== 'usb' || !v.videoWidth) return;
  const s = u.vs.getVideoTracks()[0].getSettings(), w = v.videoWidth, h = v.videoHeight, t = w + ' × ' + h + (s.frameRate ? '，每秒 ' + Math.round(s.frameRate) + ' 格' : ''), want = USBRES[usbR()][1];
  $('uSpec').textContent = t; $('uSpec').hidden = false; if (tell) toast((usbR() !== 'max' && h < want ? '這個裝置沒有提供 ' + want + 'p，已改用最接近的規格。' : '') + '實際收到 ' + t + '。');
}
/* 顯示中切換解析度：重新開啟影像，聲音與錄影不中斷；失敗就退回原本的設定 */
async function usbSetRes(r) {
  const was = usbR(); usbPick.r = r; const sync = () => { $('uR').value = $('uR2').value = usbR(); }; sync(); if (state !== 'usb') return keepPick(); if (usbBusy || was === r) { usbPick.r = was; return sync(); }
  const u = usb; usbBusy = true; $('uR2').disabled = true; still(); const o = u.vs.getVideoTracks()[0]; o.onended = null; o.stop(); let s = null, bad = false;
  try { s = await navigator.mediaDevices.getUserMedia(usbWant(u.v.deviceId)); } catch { bad = true; usbPick.r = was; try { s = await navigator.mediaDevices.getUserMedia(usbWant(u.v.deviceId)); } catch {} }
  usbBusy = false; $('uR2').disabled = false; sync(); if (usb !== u || state !== 'usb') return s?.getTracks().forEach((t) => t.stop());
  if (!s) return usbLost(u); u.vs = s; s.getVideoTracks()[0].onended = () => { if (usb === u) usbLost(u); }; $('live').srcObject = s; $('live').play().catch(() => {}); show('live'); keepPick(); if (bad) toast('無法切換解析度，已維持原本的設定。'); usbSpec(u, !bad);
}
function usbEar(u) { const t = u.as?.getAudioTracks()[0]; if (t) t.onended = () => { if (usb === u) { u.a = null; REC.usb(u); toast('USB 聲音已中斷，畫面會繼續，接回後自動恢復。'); } }; }
/* 拔線或鬆脫：保留最後畫面，等裝置接回 */
function usbLost(u) {
  if (state !== 'usb') return; state = 'uhold'; clearTimeout(usbT); still(); for (const s of [u.vs, u.as]) s?.getTracks().forEach((t) => { t.onended = null; t.stop(); });
  $('uSpec').hidden = $('uR2').hidden = true; $('live').srcObject = null; $('uSnd').srcObject = null; REC.usb(null); toast(''); holdEnd = Date.now() + SC_CONFIG.KEEP_SECONDS * 1000; usbTry = Date.now() + 1500; holdUi('USB 輸入已中斷，等待接回', '請接回擷取卡或轉接器，會自動繼續顯示。');
}
async function usbTick() {
  if (usbBusy || Date.now() < usbTry) return; const u = usb;
  if (state === 'uhold') { usbTry = Date.now() + 2000; const l = await navigator.mediaDevices.enumerateDevices().catch(() => []); if (state === 'uhold' && !usbBusy && l.some((d) => d.kind === 'videoinput' && d.deviceId === u.v.deviceId)) usbOpen(u.v, u.want, true); }
  else if (state === 'usb' && u.want && !u.a) {
    usbTry = Date.now() + 3000; const l = await navigator.mediaDevices.enumerateDevices().catch(() => []); if (usb !== u || state !== 'usb' || !l.some((d) => d.kind === 'audioinput' && d.deviceId === u.want.deviceId)) return;
    try { const s = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: { exact: u.want.deviceId }, echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: { ideal: 2 } } }); if (usb !== u || state !== 'usb') return s.getTracks().forEach((t) => t.stop()); u.as = s; u.a = u.want; $('uSnd').srcObject = s; $('uSnd').play().catch(() => {}); usbEar(u); REC.usb(u); toast('USB 聲音已恢復。'); } catch {}
  }
}
function endUsb(msg, cls = '') {
  if (state !== 'usb' && state !== 'uhold') return; const u = usb; usb = null; clearTimeout(usbT); $('hold').hidden = true; holdEnd = 0; state = 'end';
  for (const s of [u.vs, u.as]) s?.getTracks().forEach((t) => { t.onended = null; t.stop(); });
  $('uSpec').hidden = $('uR2').hidden = true; $('live').srcObject = null; $('uSnd').srcObject = null; $('bEnd').textContent = '結束投影'; REC.usb(null); wake?.release().catch(() => {}); wake = null;
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  newQr(); usbList(); uSay(msg, cls);
}
$('uR').value = $('uR2').value = usbR(); $('uR').onchange = () => usbSetRes($('uR').value); $('uR2').onchange = () => usbSetRes($('uR2').value);
$('uFind').onclick = usbFind; $('uGo').onclick = usbStart; $('uA').onchange = keepPick;
$('uV').onchange = () => { $('uA').value = pairOf(usbV.find((d) => d.deviceId === $('uV').value))?.deviceId || 'none'; keepPick(); };
navigator.mediaDevices?.addEventListener('devicechange', () => usbList()); usbList(false);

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
$('bEnd').onclick = async () => {
  if (state === 'usb' || state === 'uhold') return endUsb('已結束顯示。');
  if (await REC.ask('要結束投影嗎？結束後，手機要重新掃碼才能再投影。', '結束投影', '繼續投影')) finish('已結束投影。');
};
$('hEnd').onclick = () => endHold(state === 'uhold' ? '已結束顯示。' : '已結束投影。');
$('bFull').onclick = () => document.fullscreenElement ? document.exitFullscreen() : $('stage').requestFullscreen().catch(() => toast('無法切換全螢幕。'));
document.addEventListener('fullscreenchange', () => { $('bFull').textContent = document.fullscreenElement ? '離開全螢幕' : '全螢幕'; });
$('bOpen').onclick = () => { if (pendingUrl) window.open(pendingUrl, '_blank', 'noopener,noreferrer'); hideUrl(); tx({ k: 'opened' }); };
$('bSkip').onclick = () => { hideUrl(); tx({ k: 'skipped' }); };
window.addEventListener('beforeunload', (e) => { if (['live', 'usb', 'hold', 'back', 'uhold'].includes(state)) e.preventDefault(); });
window.addEventListener('pagehide', () => { tx({ k: 'bye' }); sig.close(); pc && pc.close(); });
window.addEventListener('online', () => sig.kick());
/* 切到其他分頁時瀏覽器會取消「保持螢幕開啟」，回來時補上 */
document.addEventListener('visibilitychange', () => { if (document.hidden) return; sig.kick(); if (['live', 'usb', 'hold', 'back', 'uhold'].includes(state) && (!wake || wake.released)) navigator.wakeLock?.request('screen').then((w) => { wake = w; }).catch(() => {}); });

window.addEventListener('sc-mic-off', () => tx({ k: 'micoff' }));
window.addEventListener('sc-rec', (e) => tx({ k: 'rec', on: e.detail }));

/* ── 啟動 ── */
$('ver').textContent = '版本 ' + VERSION; SC.fontSeg($('fs'));
base = (EXT && checkBase(readBase())) || checkBase(DEFAULT) || '';
sig = new SC.Signal(SC.randId()); sig.onmessage = onSignal;
sig.onstate = (on) => { $('sig').textContent = on ? '配對服務已連線' : '配對服務離線，重試中'; $('sig').classList.toggle('on', on); };
sig.connect().catch(() => { $('sig').textContent = '配對服務離線，重試中'; });
base ? newQr() : showSet();
