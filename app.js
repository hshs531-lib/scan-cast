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
/* 手機網頁：讀 QR code 參數 → 請求連線 → 點對點傳送相機、照片、影片、網址 */
const $ = (id) => document.getElementById(id);
const WHY = {
  expired: ['QR code 已過期', '請掃描電腦上新的 QR code。'],
  used: ['QR code 已經用過', '每個 QR code 只能用一次，請掃描電腦上新的 QR code。'],
  ver: ['版本不一致', '請把電腦上的「掃碼投影」擴充功能更新到最新版，再重新掃碼。'],
  fake: ['無法確認電腦身分', '為了安全已停止連線，請重新掃描電腦上的 QR code。'],
  unknown: ['QR code 無效', '請重新掃描電腦上的 QR code。'],
  busy: ['電腦正在使用中', '請等目前的投影結束後再掃描。'],
  denied: ['電腦端拒絕連線', '需要對方按「允許」才能投影，請重新掃碼。'],
  timeout: ['電腦端沒有回應', '對方沒有在時間內按「允許」，請重新掃碼。'],
  gone: ['找不到電腦', '電腦的接收頁可能已關閉，請重新開啟後再掃碼。'],
  offline: ['無法連到配對服務', '請確認手機可以上網，再重新掃碼。'],
  p2p: ['無法直接連線', '這個 Wi-Fi 可能禁止裝置互連。請開啟手機熱點，讓電腦連上熱點後再掃碼。'],
  late: ['沒有接回投影', '等待時間已過，或電腦已結束投影。請重新掃描電腦上的 QR code。'],
  end: ['投影已結束', '要再投影，請重新掃描電腦上的 QR code。'],
  noqr: ['請掃描 QR code', '在電腦的 Chrome 開啟「掃碼投影」，再用手機相機掃描畫面上的 QR code。'],
  old: ['瀏覽器不支援', '請改用 Safari 或 Chrome 開啟，並更新到最新版本。']
};
const ERR = { codec: '這台電腦無法播放這個影片格式，請改用 MP4（H.264）影片。', type: '不支援這種檔案格式。', size: '檔案太大，無法傳送。', broken: '傳送不完整，請再試一次。', image: '電腦無法顯示這張照片。', url: '網址格式不正確。', play: '電腦沒有自動播放，請在電腦上按播放鍵。' };
let pc, dc, sig, live = false, done = false, vTx, aTx, cam = null, mic = null, facing = 'environment', camBusy = false, job = null, seq = 0, photos = [], at = 0, thumbUrl = '', dur = 0, seeking = false, wake = null, connT, dropT;

function info(t, m, spin = false) { $('iT').textContent = t; $('iM').textContent = m; $('spin').hidden = !spin; $('iC').hidden = true; $('iB').hidden = true; $('pInfo').hidden = false; $('pLive').hidden = true; }
function stop(why) {
  if (done) return; done = true; live = false; clearTimeout(connT); clearTimeout(dropT); clearTimeout(retryT); $('lv').close(); keep = null; saveKeep(); try { sessionStorage.removeItem('sc-snd'); } catch {}
  stopCam(); micOff(false); job = null; unplug();
  wake?.release().catch(() => {}); info(...WHY[why]);
}
const say = (t, c = '') => { $('msg').textContent = t; $('msg').className = 'msg ' + c; };
const tx = (o) => { if (dc && dc.readyState === 'open') dc.send(JSON.stringify(o)); };
function device() {
  const u = navigator.userAgent;
  if (/iPhone|iPod/.test(u)) return 'iphone';
  if (/iPad/.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1)) return 'ipad';
  if (/Android/.test(u)) return /Mobile/.test(u) ? 'phone' : 'tablet';
  return 'other';
}

/* ── 連線 ── */
/* keep：電腦給的一次性接回憑證，只存在這個分頁；中斷後 2 分鐘內可自動接回，不用重新掃碼 */
let keep = null, had = {}, back = false, backT = 0, retryT = 0, att = 0, gone = false;
const KEY = 'sc-keep';
function saveKeep() { try { if (keep) sessionStorage.setItem(KEY, JSON.stringify({ ...keep, cam: !!(cam || camLost), facing, mic: mic ? micFrom : '', at: Date.now() })); else sessionStorage.removeItem(KEY); } catch {} }
function readKeep() { try { const o = JSON.parse(sessionStorage.getItem(KEY) || 'null'); return o && Date.now() - o.at < SC_CONFIG.KEEP_SECONDS * 1000 && good(o) ? o : null; } catch { return null; } }
const good = (o) => /^sc[0-9a-f]{32}z$/.test(o.p) && /^[\w-]{11}$/.test(o.t) && /^[\w-]{22}$/.test(o.k);
function unplug() { att++; clearTimeout(connT); clearTimeout(dropT); sig && sig.close(); if (pc) { pc.onconnectionstatechange = null; if (dc) dc.onclose = dc.onmessage = null; pc.close(); } }
/* 連線中斷：有憑證就自動接回，沒有就結束 */
function lost() {
  if (done || !live) return; live = false; saveKeep(); unplug(); endJob(job?.id); micAns?.(null);
  if (!keep) return stop('end'); back = true; backT = Date.now() + SC_CONFIG.KEEP_SECONDS * 1000; retry();
}
function retry() {
  if (done || live || gone) return; if (Date.now() > backT) return stop('late');
  info('連線中斷', '正在自動接回，請停留在這一頁…', true); $('iB').hidden = false; connect(keep);
}
/* 接回時的失敗多半是暫時的，稍後再試；憑證無效才停止 */
function fail(why) { if (!back) return stop(why); if (['unknown', 'expired', 'used', 'denied', 'fake'].includes(why)) return stop('late'); unplug(); clearTimeout(retryT); retryT = setTimeout(retry, 2500); }
async function start() {
  const h = new URLSearchParams(location.hash.slice(1)), o = { p: h.get('p') || '', t: h.get('t') || '', k: h.get('k') || '' };
  if (location.hash) history.replaceState(null, '', location.pathname);          /* 金鑰不留在網址列與瀏覽紀錄 */
  if (h.get('v') && h.get('v') !== '2') return stop('ver');
  const old = !h.get('v') && readKeep();
  if (!old && (!h.get('v') || !good(o))) return stop('noqr');
  if (!window.RTCPeerConnection || !window.crypto?.subtle) return stop('old');
  if (old) { keep = { p: old.p, t: old.t, k: old.k }; had = { cam: old.cam, mic: old.mic }; facing = old.facing === 'user' ? 'user' : 'environment'; back = true; backT = old.at + SC_CONFIG.KEEP_SECONDS * 1000; return retry(); }
  info('連線中', '正在通知電腦…', true); connect(o);
}
async function connect({ p, t, k }) {
  unplug(); const n = att, mine = () => n === att && !done; trusted = false;
  sig = new SC.Signal(SC.randId());
  pc = SC.newPc();
  dc = pc.createDataChannel('sc', { ordered: true }); dc.binaryType = 'arraybuffer';
  dc.onmessage = (e) => greet(e, k, t); dc.onclose = () => mine() && (live ? lost() : fail('end'));
  pc.onconnectionstatechange = () => {
    if (!mine()) return; const s = pc.connectionState; clearTimeout(dropT);
    if (s === 'failed') live ? lost() : fail('p2p');
    else if (s === 'disconnected') { say('連線不穩定，正在等待恢復…', 'e'); dropT = setTimeout(() => mine() && (live ? lost() : fail('end')), 10000); }
    else if (s === 'connected' && live) say('連線已恢復。', 'ok');
  };
  try {
    await pc.setLocalDescription(await pc.createOffer());
    await Promise.all([SC.waitIce(pc), sig.connect()]);
  } catch { return mine() && fail('offline'); }
  if (!mine()) return;
  const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 10000).padStart(4, '0');
  let answered = false; const cid = 'dc_' + SC.rand(9);
  sig.onmessage = async (m) => {
    if (!mine() || answered || m.src !== p) return;
    if (m.type === 'EXPIRE') return fail('gone');
    if (m.type !== 'ANSWER' || m.payload?.connectionId !== cid || typeof m.payload.sdp?.sdp !== 'string') return;
    answered = true;
    try {
      if (!back) info('連線中', '電腦已回應，正在建立直接連線…', true);
      connT = setTimeout(() => { if (mine() && !live) fail('p2p'); }, SC_CONFIG.CONNECT_SECONDS * 1000);
      await pc.setRemoteDescription({ type: 'answer', sdp: m.payload.sdp.sdp });
    } catch { mine() && fail('p2p'); }
  };
  const box = await SC.seal(k, 'offer|' + t, { fp: SC.finger(pc.localDescription.sdp), dev: device(), code });
  if (!mine()) return;
  if (!sig.send('OFFER', p, SC.offerOf(pc, cid, { v: 2, t, ...box }))) return fail('offline');
  if (!back) { info('等待電腦按「允許」', '請確認電腦顯示的數字與下面相同。', true); $('iC').textContent = code; $('iC').hidden = false; }
  setTimeout(() => { if (mine() && !answered) fail('timeout'); }, (back ? 12 : SC_CONFIG.ASK_SECONDS + 10) * 1000);
}
/* 接通後先確認電腦有 QR code 的金鑰、指紋也相符，才加上影音軌；確認前不送出任何內容 */
let trusted = false;
async function greet(e, k, t) {
  if (live) return onData(e);
  let m; try { m = JSON.parse(e.data); } catch { return; }
  if (m.k === 'reject') return fail(['expired', 'used', 'unknown', 'busy', 'denied', 'timeout'].includes(m.why) ? m.why : 'unknown');
  try {
    if (m.k === 'hello' && !trusted) {
      const b = await SC.open(k, 'answer|' + t, m);
      if (!b.fp || b.fp !== SC.finger(pc.remoteDescription.sdp)) throw 0;
      trusted = true;
      vTx = pc.addTransceiver('video', { direction: 'sendonly' }).sender;
      aTx = pc.addTransceiver('audio', { direction: 'sendonly' }).sender;
      await pc.setLocalDescription(await pc.createOffer());
      tx({ k: 'sdp', sdp: pc.localDescription.sdp });
    } else if (m.k === 'sdp' && trusted) await pc.setRemoteDescription({ type: 'answer', sdp: m.sdp });
    else if (m.k === 'ready' && trusted) ready();
  } catch { fail('fake'); }
}
async function ready() {
  if (live || done) return; const was = back;
  live = true; back = false; clearTimeout(connT); sig.close(); $('pInfo').hidden = true; $('pLive').hidden = false; keepAwake(); guard();
  if (!was) return;
  /* 接回後恢復原本的相機與麥克風 */
  say('已接回電腦。', 'ok'); const h = had, m = micFrom || h.mic; had = {};
  if (cam?.readyState === 'live') await showCam(cam); else if (cam || camLost || h.cam) { camLost = false; await startCam(); }
  if (live && mic?.readyState === 'live') await micBack(); else if (live && m) { micOff(false); micStart(m); }
}
/* ── 防止誤觸離開：返回時先詢問；重新整理與關閉分頁由瀏覽器提醒（iPhone、iPad 不一定會出現）── */
function guard() { if (live && !history.state?.sc) try { history.pushState({ sc: 1 }, ''); } catch {} }
function askLeave() { if (!live || $('lv').open) return; $('lv').showModal(); }
function bye() { tx({ k: 'bye' }); const p = pc; pc = null; setTimeout(() => p?.close(), 300); stop('end'); }
$('lvY').onclick = () => { $('lv').close(); if (live) bye(); }; $('lvN').onclick = () => { $('lv').close(); guard(); };
$('iB').onclick = () => stop('end');
document.addEventListener('pointerdown', guard, true);          /* Chrome 會略過沒有操作就加入的返回紀錄，點過畫面後再補一次 */
window.addEventListener('popstate', () => { if (!live || location.hash.length > 1) return; guard(); askLeave(); });
window.addEventListener('beforeunload', (e) => { if (live && location.hash.length < 2) e.preventDefault(); });
window.addEventListener('online', () => { if (back && !live && !done) { clearTimeout(retryT); retry(); } });
const keepAwake = () => navigator.wakeLock?.request('screen').then((w) => { wake = w; }).catch(() => {});
/* 切到其他 App、來電或鎖屏：通知電腦；回來時檢查連線與相機 */
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if (live) { saveKeep(); tx({ k: 'away', on: true }); } return; }
  if (back && !live && !done) { clearTimeout(retryT); return retry(); }
  if (!live) return; keepAwake(); $('pv').play().catch(() => {});
  if (pc.connectionState !== 'connected' || dc.readyState !== 'open') return lost();
  tx({ k: 'away', on: false }); setTimeout(() => { if (live && !document.hidden && (camLost || (cam && (cam.muted || cam.readyState === 'ended')))) { camLost = false; startCam(); } }, 800);
});

function onData(e) {
  let m; try { m = JSON.parse(e.data); } catch { return; }
  switch (m.k) {
    case 'keep': { const o = { p: m.p, t: m.t, k: m.key }; if (good(o)) { keep = o; saveKeep(); tx({ k: 'kept' }); } break; }
    case 'bye': stop('end'); break;
    case 'got': if (job && job.id === m.id) { $('xB').style.width = m.pct + '%'; } break;
    case 'shown': endJob(m.id); say(m.kind === 'video' ? '影片已在電腦播放。' : '照片已投影。', 'ok'); if (m.kind === 'video') $('vidCtl').hidden = false; break;
    case 'time': dur = m.d; if (!job && !cam) $('vidCtl').hidden = false; if (!seeking) $('seek').value = dur ? m.t / dur * 1000 : 0; $('vT').textContent = SC.clock(m.t) + ' / ' + SC.clock(dur); $('bPlay').textContent = m.p ? '播放' : '暫停'; $('bPlay').dataset.p = m.p ? '1' : ''; break;
    case 'err': if (m.id) endJob(m.id); say(ERR[m.c] || '發生錯誤，請再試一次。', 'e'); break;
    case 'micok': case 'micno': micAns?.(m.k === 'micok'); break;
    case 'micoff': if (mic) { micOff(false); say('電腦已改用其他麥克風，手機停止收音。'); } break;
    case 'rec': $('recOn').hidden = !m.on; break;
    case 'opened': say('電腦已開啟網址。', 'ok'); break;
    case 'skipped': say('電腦端略過了這個網址。'); break;
  }
}

/* ── 分頁 ── */
$('tabs').onclick = (e) => { const p = e.target.dataset.p; if (!p) return; for (const b of $('tabs').children) { b.classList.toggle('on', b.dataset.p === p); $(b.dataset.p).hidden = b.dataset.p !== p; } say(''); };

/* ── 相機 ── */
function camErr(e) { say({ NotAllowedError: '沒有使用權限，請在瀏覽器設定允許後再試。', NotFoundError: '找不到相機或麥克風。', NotReadableError: '相機正被其他 App 使用。' }[e.name] || '無法開啟相機或麥克風。', 'e'); }
let camLost = false;
async function startCam() {
  if (camBusy) return; camBusy = true; $('bCam').disabled = $('bFlip').disabled = true;
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw { name: '' };
    cam?.stop(); cam = null;                                       /* iOS 一次只能開一個鏡頭 */
    const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } } });
    const tr = s.getVideoTracks()[0];
    if (!live) return tr.stop();
    cam = tr; tr.onended = () => {                              /* 被來電或其他 App 占用：回到這一頁時自動重開，只試一次 */
      if (cam !== tr) return; const mc = micFrom === 'cam' && mic; if (mc) micFrom = 'mp'; stopCam(); if (mc) micFrom = 'cam'; camLost = true; if (live) say('相機已停止，回到這一頁會自動重新開啟。', 'e');
      if (live && !document.hidden) setTimeout(() => { if (live && camLost && !document.hidden) { camLost = false; startCam(); } }, 1500);
    };
    if ('contentHint' in tr) tr.contentHint = 'detail';
    await showCam(tr);
  } catch (e) { camLost = false; stopCam(); tx({ k: 'clear' }); camErr(e); }
  finally { camBusy = false; $('bCam').disabled = $('bFlip').disabled = false; }
}
async function showCam(tr) {
    await vTx.replaceTrack(tr);
    try { const q = vTx.getParameters(); if (q.encodings?.length) { q.encodings[0].maxBitrate = 8e6; await vTx.setParameters(q); } } catch {}
    $('pv').srcObject = new MediaStream([tr]); $('pv').hidden = false; $('bCam').hidden = true; $('camOn').hidden = false;
    cancelJob(false); $('vidCtl').hidden = true; tx({ k: 'camera' }); saveKeep(); say('相機投影中。', 'ok');
}
/* ── 麥克風：先問電腦，確認電腦沒有同時收音才開啟 ── */
let micAns = null, micFrom = '', micBusy = false, lvCtx = null, lvT = 0;
function micUi() { const on = !!mic; $('micOn').hidden = !on; $('bMic').textContent = on ? '關閉麥克風' : '開啟麥克風'; $('bMic').setAttribute('aria-pressed', on); $('bMp').textContent = on ? '停止收音' : '開始收音'; $('bMp').classList.toggle('danger', on); $('bMic').disabled = $('bMp').disabled = micBusy; }
function micOff(tell = true) { clearInterval(lvT); $('mLv').style.width = '0'; lvCtx?.close().catch(() => {}); lvCtx = null; const had = mic; mic = null; micFrom = ''; if (had) { had.onended = null; had.stop(); aTx?.replaceTrack(null).catch(() => {}); if (tell) tx({ k: 'mic', on: false }); } micUi(); }
async function micStart(from) {
  if (micBusy) return; if (mic) { micOff(); return say('已停止收音。'); }
  if (!navigator.mediaDevices?.getUserMedia) return camErr({ name: '' });
  micBusy = true; micUi(); say('正在詢問電腦…');
  const yes = await new Promise((r) => { const t = setTimeout(() => r(null), 60000); micAns = (v) => { clearTimeout(t); r(v); }; tx({ k: 'micask' }); }); micAns = null;
  if (!live) { micBusy = false; return; }
  if (!yes) { micBusy = false; micUi(); return say(yes === null ? '電腦沒有回應，請再試一次。' : '電腦正在使用自己的麥克風，沒有改用手機。', 'e'); }
  try {
    const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }), tr = s.getAudioTracks()[0];
    if (!live) { tr.stop(); micBusy = false; return; }
    mic = tr; micFrom = from; tr.onended = () => { micOff(); say('麥克風已停止。', 'e'); }; await aTx.replaceTrack(tr); tx({ k: 'mic', on: true }); saveKeep(); say('收音中。聲音會在電腦錄影時錄進影片。', 'ok');
    try { lvCtx = new (window.AudioContext || window.webkitAudioContext)(); const an = lvCtx.createAnalyser(), d = new Uint8Array(1024); an.fftSize = 1024; lvCtx.createMediaStreamSource(s).connect(an); lvT = setInterval(() => { an.getByteTimeDomainData(d); let m = 0; for (const x of d) m = Math.max(m, Math.abs(x - 128)); $('mLv').style.width = Math.min(100, Math.sqrt(m / 128) * 100) + '%'; }, 100); } catch {}
  } catch (e) { tx({ k: 'mic', on: false }); camErr(e); }
  micBusy = false; micUi();
}
/* 接回後把還開著的麥克風重新接上 */
async function micBack() {
  const yes = await new Promise((r) => { const t = setTimeout(() => r(null), 60000); micAns = (v) => { clearTimeout(t); r(v); }; tx({ k: 'micask' }); }); micAns = null;
  if (!live || !mic) return; if (!yes) { micOff(false); return say('麥克風沒有接回，請再按一次開啟。', 'e'); }
  await aTx.replaceTrack(mic); tx({ k: 'mic', on: true }); micUi();
}
function stopCam() {
  const had = !!cam; if (cam) { cam.onended = null; cam.stop(); } cam = null; if (had) vTx?.replaceTrack(null).catch(() => {});
  if (micFrom === 'cam') micOff(); $('pv').srcObject = null; $('pv').hidden = true; $('bCam').hidden = false; $('camOn').hidden = true;
}
$('bCam').onclick = startCam;
$('bFlip').onclick = () => { facing = facing === 'user' ? 'environment' : 'user'; startCam(); };
$('bCamX').onclick = () => { camLost = false; stopCam(); saveKeep(); tx({ k: 'clear' }); say('已停止相機。'); };
$('bMic').onclick = () => micStart('cam'); $('bMp').onclick = () => micStart('mp');

/* ── 傳檔：照片、影片共用 ── */
function lock(on) { for (const id of ['bPic', 'bPrev', 'bNext', 'bVid', 'bCam']) $(id).disabled = on; if (!on) nav(); }
function endJob(id) { if (job && job.id === id) { job = null; $('xfer').hidden = true; lock(false); } }
function cancelJob(tell = true) { if (!job) return; const id = job.id; endJob(id); tx({ k: 'cancel' }); if (tell) say('已取消傳送。'); }
$('bCancel').onclick = () => cancelJob();
function drain() {
  return new Promise((r) => { if (dc.bufferedAmount < 1 << 20) return r(); dc.bufferedAmountLowThreshold = 512 << 10; const t = setInterval(chk, 200); function chk() { if (dc.readyState !== 'open' || dc.bufferedAmount <= 512 << 10) { clearInterval(t); dc.removeEventListener('bufferedamountlow', chk); r(); } } dc.addEventListener('bufferedamountlow', chk); });
}
async function send(blob, kind, mime) {
  camLost = false; if (cam) stopCam();
  const j = job = { id: ++seq }; lock(true);
  $('xT').textContent = '正在傳送' + (kind === 'photo' ? '照片' : '影片') + '（' + SC.size(blob.size) + '）'; $('xB').style.width = '0'; $('xfer').hidden = false; $('vidCtl').hidden = true; say('');
  try {
    tx({ k: 'file', id: j.id, kind, mime, size: blob.size });
    const n = Math.min(65536, pc.sctp?.maxMessageSize || 16384);
    for (let o = 0; o < blob.size; o += n * 16) {
      const a = await blob.slice(o, o + n * 16).arrayBuffer();
      for (let i = 0; i < a.byteLength; i += n) { await drain(); if (job !== j || dc.readyState !== 'open') return; dc.send(a.slice(i, i + n)); }
    }
    tx({ k: 'end', id: j.id });
  } catch { if (job === j) { cancelJob(false); say('讀取檔案失敗，請再試一次。', 'e'); } }
}

/* ── 照片 ── */
function nav() { $('bPrev').disabled = at <= 0; $('bNext').disabled = at >= photos.length - 1; }
async function sendPhoto() {
  lock(true); const src = URL.createObjectURL(photos[at]); let blob = null;
  try {
    const im = new Image(); im.src = src; await im.decode();
    const s = Math.min(1, 2560 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(im.naturalWidth * s)); c.height = Math.max(1, Math.round(im.naturalHeight * s));
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
    blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', .9)); c.width = c.height = 0;
  } catch {}
  URL.revokeObjectURL(src);
  $('picNav').hidden = false; $('picN').textContent = (at + 1) + ' / ' + photos.length;
  if (!live) return;
  if (!blob) { lock(false); $('thumb').hidden = true; return say('無法讀取這張照片，請換一張或改用 JPG。', 'e'); }
  if (thumbUrl) URL.revokeObjectURL(thumbUrl); thumbUrl = URL.createObjectURL(blob); $('thumb').src = thumbUrl; $('thumb').hidden = false;
  send(blob, 'photo', 'image/jpeg');
}
$('bPic').onclick = () => $('fPic').click();
$('fPic').onchange = () => { const f = [...$('fPic').files]; $('fPic').value = ''; if (!f.length) return; photos = f; at = 0; sendPhoto(); };
$('bPrev').onclick = () => { if (at > 0) { at--; sendPhoto(); } };
$('bNext').onclick = () => { if (at < photos.length - 1) { at++; sendPhoto(); } };

/* ── 影片 ── */
$('bVid').onclick = () => $('fVid').click();
$('fVid').onchange = () => {
  const f = $('fVid').files[0]; $('fVid').value = ''; if (!f) return;
  const mime = { mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm' }[(f.name.split('.').pop() || '').toLowerCase()] || f.type;
  if (!['video/mp4', 'video/quicktime', 'video/webm'].includes(mime)) return say(ERR.type + '請改用 MP4、MOV 或 WebM。', 'e');
  if (!f.size) return say('這個檔案是空的。', 'e');
  if (f.size > SC_CONFIG.MAX_VIDEO) return say('影片超過 1 GB，無法傳送。', 'e');
  send(f, 'video', mime);
};
$('bPlay').onclick = () => tx({ k: $('bPlay').dataset.p ? 'play' : 'pause' });
$('seek').oninput = () => { seeking = true; $('vT').textContent = SC.clock($('seek').value / 1000 * dur) + ' / ' + SC.clock(dur); };
$('seek').onchange = () => { seeking = false; tx({ k: 'seek', s: $('seek').value / 1000 * dur }); };

/* ── 網址 ── */
$('fUrl').onsubmit = (e) => { e.preventDefault(); const u = SC.cleanUrl($('iUrl').value); if (!u) return say('請輸入正確的網址，例如 https://www.example.com', 'e'); $('iUrl').value = u; tx({ k: 'url', u }); say('已傳送，等待電腦端開啟。'); };
/* 聲音限制的提醒：按過「知道了」，同一次連線（含自動接回）不再出現 */
try { $('sndN').hidden = sessionStorage.getItem('sc-snd') === '1'; } catch {}
$('sndX').onclick = () => { $('sndN').hidden = true; try { sessionStorage.setItem('sc-snd', '1'); } catch {} };
$('bEnd').onclick = askLeave;
/* 離開網頁時馬上中斷，電腦立刻開始等待接回；用「上一頁／下一頁」回到這裡時接續 */
window.addEventListener('pagehide', () => { if (!live) return; saveKeep(); live = false; unplug(); gone = true; if (keep) { back = true; backT = Date.now() + SC_CONFIG.KEEP_SECONDS * 1000; } });
window.addEventListener('pageshow', (e) => { gone = false; if (e.persisted && back && !live && !done) { backT = Date.now() + SC_CONFIG.KEEP_SECONDS * 1000; retry(); } });
/* 開著舊分頁再次掃碼時，網址只變更 # 後面的內容，要重新載入才會連線 */
window.addEventListener('hashchange', () => { if (location.hash.length > 1) location.reload(); });
$('ver').textContent = '版本 ' + VERSION; SC.fontSeg($('fs'));
start();
