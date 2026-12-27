/** 版本紀錄 掃碼投影 
 * 版本：20261227_v4
 *
 * ── 近 5 版更新概要 ──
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
 * 20261227_v2（2026-12-27）
 *   ・修正無法配對：改用 PeerJS 公用服務接受的標準訊息格式
 *   ・QR code 金鑰改用來驗證兩端身分與連線指紋，不符就停止連線
 *   ・拒絕連線時短暫接通，只傳送拒絕原因
 *   ・新舊版本混用時提示更新擴充功能
 * 20261227_v1（2026-12-27）
 *   ・新增 Chrome 擴充功能接收頁：產生一次性、5 分鐘到期的 QR code
 *   ・電腦端按允許才連線，兩端顯示相同的 4 位數字供核對
 *   ・可投影相機（含麥克風、切換鏡頭）、照片（可多選）、影片（含聲音、遙控播放）與網址
 *   ・影音以 WebRTC 點對點直傳，不使用中繼；無法直連時提示改用手機熱點
 *   ・配對資料以 QR code 內的金鑰加密，配對服務看不到內容
 */
/* 螢幕錄影：範圍、聲音、暫停、截圖、暫存與儲存。影片只存在這台電腦，不上傳 */
const REC = (() => {
  const $ = (id) => document.getElementById(id);
  const KEY = 'sc-rec', DEF = { src: 'screen', mic: true, micId: '', micVol: 100, pc: true, pcVol: 100, noise: true, count: true, cursor: true, fps: '30', q: 'm', res: '1080' };
  const RATE = { l: 2.5e6, m: 5e6, h: 10e6 }, SLICE = 3000;
  const V = ['avc1.640033,mp4a.40.2', 'avc1.4D0033,mp4a.40.2', 'avc1.42E033,mp4a.40.2', 'avc1.640033,opus', 'avc1.4D0033,opus', 'avc1.42E033,opus'].map((c) => 'video/mp4;codecs=' + c).concat('video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus');
  const A = ['audio/mp4;codecs=mp4a.40.2', 'audio/webm;codecs=opus'];
  let S = { ...DEF }, state = 'idle', disp = null, micS = null, ctx = null, dest = null, gMic = null, gPc = null, meter = null, meterT = 0, mr = null, cur = null, t0 = 0, acc = 0, countT = 0, countStop = null, stream = null, restarts = 0, unsaved = 0, hintT = 0; const seen = new Set();
  const saveCfg = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
  const say = (t, c = '') => { $('rMsg').textContent = t; $('rMsg').className = 'msg ' + c; clearTimeout(hintT); $('hMsg').textContent = t; $('hMsg').hidden = !t || !$('rPanel').hidden; if (t) hintT = setTimeout(() => { $('hMsg').hidden = true; }, 10000); };   /* 面板收合時改在頁首顯示 */
  const two = (n) => String(n).padStart(2, '0');
  const stamp = (d = new Date()) => d.getFullYear() + two(d.getMonth() + 1) + two(d.getDate()) + '_' + two(d.getHours()) + two(d.getMinutes()) + two(d.getSeconds());
  const pick = (list) => list.find((t) => MediaRecorder.isTypeSupported(t));
  /* 除了格式，還要確認編碼器真的能處理這個尺寸，否則可能只錄到聲音 */
  async function pickVideo(track) {
    const s = track.getSettings(), width = Math.max(2, (s.width || 1920) & ~1), height = Math.max(2, (s.height || 1080) & ~1);
    for (const t of V) {
      if (!MediaRecorder.isTypeSupported(t)) continue;
      if (!t.includes('mp4') || !window.VideoEncoder) return t;
      try { if ((await VideoEncoder.isConfigSupported({ codec: t.match(/codecs=([^,]+)/)[1], width, height, bitrate: RATE[S.q], framerate: +S.fps })).supported) return t; } catch {}
    }
    return 'video/webm';
  }
  const active = () => state !== 'idle';
  const seconds = () => (acc + (state === 'rec' ? Date.now() - t0 : 0)) / 1000;

  /* ── 暫存：每 3 秒寫一段到瀏覽器私有空間，當機或誤關也找得回來 ── */
  const root = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('rec', { create: true });
  const put = async (dir, name, data) => { const w = await (await dir.getFileHandle(name, { create: true })).createWritable(); try { await w.write(data); } finally { await w.close(); } };
  async function newFile(mime) {
    const id = stamp() + '_' + SC.rand(3), dir = await (await root()).getDirectoryHandle(id, { create: true });
    const f = { id, dir, mime: mime.split(';')[0], n: 0, size: 0, q: Promise.resolve(), bad: null };
    await put(dir, 'meta.json', JSON.stringify({ mime: f.mime, at: Date.now() }));
    f.release = null; navigator.locks.request('sc-rec-' + id, () => new Promise((r) => { f.release = r; }));
    return f;
  }
  const add = (f, blob) => { if (!blob.size) return; f.q = f.q.then(async () => { if (f.bad) return; try { await put(f.dir, String(f.n).padStart(6, '0'), blob); f.n++; f.size += blob.size; } catch (e) { f.bad = e; stop('磁碟空間不足，已停止錄影，前面錄到的內容仍保留。', 'e'); } }); };
  async function assemble(dir, mime) {
    const names = []; for await (const [n, h] of dir.entries()) if (/^\d{6}$/.test(n)) names.push([n, h]);
    names.sort((a, b) => a[0] < b[0] ? -1 : 1);
    return new Blob(await Promise.all(names.map(([, h]) => h.getFile())), { type: mime });
  }
  const drop = async (id) => { try { await (await root()).removeEntry(id, { recursive: true }); } catch {} };

  /* ── 固定存放資料夾：只記住使用者自己選的資料夾，寫入前一律確認權限 ── */
  let dir = null;
  const idb = (fn) => new Promise((ok, no) => { const q = indexedDB.open('sc-rec', 1); q.onupgradeneeded = () => q.result.createObjectStore('kv'); q.onerror = () => no(q.error); q.onsuccess = () => { const t = q.result.transaction('kv', 'readwrite'), x = fn(t.objectStore('kv')); t.oncomplete = () => { q.result.close(); ok(x?.result); }; t.onerror = () => no(t.error); }; });
  const allowed = async () => { try { return !!dir && await dir.queryPermission({ mode: 'readwrite' }) === 'granted'; } catch { return false; } };
  function dirUi() { $('rDir').textContent = dir ? '自動存到「' + dir.name + '」' : '每次錄完再選位置'; $('rDirX').hidden = !dir; $('rDirB').textContent = dir ? '更換' : '指定資料夾'; }
  async function chooseDir() {
    if (!window.showDirectoryPicker) return say('這個瀏覽器不支援指定資料夾，錄完請按「儲存」。', 'e');
    try { dir = await window.showDirectoryPicker({ id: 'sc-rec', mode: 'readwrite', startIn: 'videos' }); await idb((s) => s.put(dir, 'dir')); dirUi(); say('之後錄完會自動存到「' + dir.name + '」。', 'ok'); }
    catch (e) { if (e.name !== 'AbortError') say('無法使用這個資料夾，請換一個再試。', 'e'); }
  }
  async function clearDir() { dir = null; dirUi(); await idb((s) => s.delete('dir')).catch(() => {}); say('已改回每次錄完再選位置。'); }
  /* 重新開啟頁面後，Chrome 可能要再確認一次權限；趁按下「錄影」時詢問 */
  const askDir = async () => { try { if (dir && !(await allowed())) await dir.requestPermission({ mode: 'readwrite' }); } catch {} };
  async function freeName(name) { const i = name.lastIndexOf('.'); for (let n = 1; ; n++) { const x = n === 1 ? name : name.slice(0, i) + '_' + n + name.slice(i); try { await dir.getFileHandle(x); } catch (e) { if (e.name === 'NotFoundError') return x; throw e; } } }

  /* ── 完成的錄影：儲存或刪除後，暫存就清掉 ── */
  function result(id, tmp, mime, size, note = '') {
    const audio = mime.startsWith('audio'), ext = mime.includes('mp4') ? (audio ? 'm4a' : 'mp4') : 'webm', name = '掃碼投影_' + id.slice(0, 15) + '.' + ext;
    unsaved++; seen.add(id);
    const li = document.createElement('li'), info = document.createElement('div'), b1 = document.createElement('button'), b2 = document.createElement('button'), v = document.createElement(audio ? 'audio' : 'video');
    const b = document.createElement('b'); b.textContent = name; const s = document.createElement('span'); s.className = 'note'; s.textContent = '　' + SC.size(size) + (note ? '　' + note : ''); info.append(b, s);
    v.controls = true; v.preload = 'metadata'; let url = '';
    v.onloadedmetadata = () => { if (!audio && !v.videoWidth) s.textContent += '　沒有錄到畫面，請把畫質或解析度調低再試'; };
    assemble(tmp, mime).then((f) => { url = URL.createObjectURL(f); v.src = url; });
    b1.type = b2.type = 'button'; b1.className = 'btn'; b1.textContent = '儲存'; b2.className = 'btn danger'; b2.textContent = '刪除';
    const done = async () => { v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); li.remove(); unsaved--; await drop(id); $('rOut').hidden = !$('rList').children.length; };
    b1.onclick = async () => {
      b1.disabled = b2.disabled = true;
      try {
        const f = await assemble(tmp, mime);
        if (window.showSaveFilePicker) {
          const h = await window.showSaveFilePicker({ suggestedName: name, ...(dir ? { startIn: dir } : {}), types: [{ description: audio ? '聲音' : '影片', accept: { [mime]: ['.' + ext] } }] });
          b1.textContent = '儲存中…'; await f.stream().pipeTo(await h.createWritable()); await done(); say('已儲存：' + h.name, 'ok');
        } else { save(f, name); b1.disabled = b2.disabled = false; say('已交給瀏覽器下載。確認檔案完整後，再按刪除清掉暫存。', 'ok'); }
      } catch (e) { b1.textContent = '儲存'; b1.disabled = b2.disabled = false; say(e.name === 'AbortError' ? '還沒有儲存，影片仍保留在這裡。' : '儲存失敗，影片仍保留在這裡，請換一個位置再試。', e.name === 'AbortError' ? '' : 'e'); }
    };
    b2.onclick = () => { if (b2.dataset.sure) return done().then(() => say('已刪除這段錄影。')); b2.dataset.sure = '1'; b2.textContent = '再按一次確定刪除'; setTimeout(() => { delete b2.dataset.sure; b2.textContent = '刪除'; }, 4000); };
    const acts = document.createElement('div'); acts.className = 'acts'; acts.append(b1, b2); li.append(info, v, acts); $('rList').prepend(li); $('rOut').hidden = false;
    return async () => {                                             /* 自動存到指定資料夾；失敗就留在清單 */
      b1.disabled = b2.disabled = true; b1.textContent = '儲存中…'; let x = '';
      try { x = await freeName(name); const f = await assemble(tmp, mime), w = await (await dir.getFileHandle(x, { create: true })).createWritable(); await f.stream().pipeTo(w); }
      catch (e) { b1.textContent = '儲存'; b1.disabled = b2.disabled = false; throw e; }
      await done(); return x;
    };
  }
  async function settle(auto, msg, c) {
    if (!auto) return say(msg || '沒有錄到內容。', c);
    if (!dir) return say((msg ? msg + ' ' : '錄影完成，') + '請按下方的「儲存」選擇存放位置。', c || 'ok');
    const n = dir.name; if (!(await allowed())) return say('錄影完成，但 Chrome 還沒允許寫入「' + n + '」，請按下方的「儲存」。', 'e');
    say('錄影完成，正在存到「' + n + '」，請不要關閉頁面…', 'ok');
    try { const x = await auto(); say((msg ? msg + ' ' : '') + '已存到「' + n + '」：' + x, c || 'ok'); } catch (e) { console.info('auto', e.name); say('無法存到「' + n + '」，影片仍保留在下方，請按「儲存」。', 'e'); }
  }
  function save(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
  async function recover() {
    try {
      const held = new Set((await navigator.locks.query()).held.map((l) => l.name)), all = [];
      for await (const [id, d] of (await root()).entries()) if (d.kind === 'directory' && !seen.has(id) && !held.has('sc-rec-' + id)) all.push([id, d]);
      for (const [id, d] of all) {
        let m; try { m = JSON.parse(await (await (await d.getFileHandle('meta.json')).getFile()).text()); } catch { await drop(id); continue; }
        const f = await assemble(d, m.mime); if (!f.size) { await drop(id); continue; }
        result(id, d, m.mime, f.size, '上次還沒儲存');
      }
      if (all.length && $('rList').children.length) { openPanel(true); say('找到上次還沒儲存的錄影，請儲存或刪除。'); }
    } catch (e) { console.warn('recover', e.name); }
  }

  /* ── 聲音混音 ── */
  async function getMic() {
    const s = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: S.micId ? { exact: S.micId } : undefined, noiseSuppression: S.noise, echoCancellation: false, autoGainControl: S.noise } });
    micS?.getTracks().forEach((t) => t.stop()); micS = s; gMic?.disconnect();
    gMic = ctx.createGain(); gMic.gain.value = S.micVol / 100; ctx.createMediaStreamSource(s).connect(gMic); gMic.connect(dest);
    meter = ctx.createAnalyser(); meter.fftSize = 512; gMic.connect(meter);
    clearInterval(meterT); const d = new Uint8Array(512);
    meterT = setInterval(() => { meter.getByteTimeDomainData(d); let m = 0; for (const x of d) m = Math.max(m, Math.abs(x - 128)); $('rMeter').style.width = Math.min(100, m / 1.1) + '%'; }, 100);
    devices();
  }
  function dropMic() { clearInterval(meterT); $('rMeter').style.width = '0'; micS?.getTracks().forEach((t) => t.stop()); micS = null; gMic?.disconnect(); gMic = null; }
  async function devices() {
    try {
      const l = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput' && d.deviceId && !['default', 'communications'].includes(d.deviceId));
      const s = $('rMicId'); s.replaceChildren(new Option('預設麥克風', '')); for (const d of l) if (d.label) s.append(new Option(d.label, d.deviceId));
      s.value = S.micId; if (s.selectedIndex < 0) { s.value = ''; }
    } catch {}
  }

  /* ── 開始、暫停、停止 ── */
  function options() {
    const v = { frameRate: { ideal: +S.fps, max: +S.fps }, cursor: S.cursor ? 'always' : 'never' };
    if (S.res !== '0') { v.height = { max: +S.res }; v.width = { max: Math.round(S.res * 16 / 9) }; }
    const surf = { tab: 'browser', window: 'window', screen: 'monitor', audio: 'monitor' }[S.src]; v.displaySurface = surf;
    const o = { video: v, audio: S.pc ? { echoCancellation: false, noiseSuppression: false, autoGainControl: false } : false, systemAudio: S.pc ? 'include' : 'exclude', surfaceSwitching: 'exclude' };
    if (S.src === 'tab') { o.preferCurrentTab = true; o.selfBrowserSurface = 'include'; } else o.monitorTypeSurfaces = 'include';
    return o;
  }
  /* 錄這個分頁時只取投影區，不錄到按鈕；全螢幕時改取整頁 */
  async function crop() {
    const t = disp?.getVideoTracks()[0]; if (!t?.cropTo || !window.CropTarget) return;
    try { await t.cropTo(document.fullscreenElement ? null : await CropTarget.fromElement(document.querySelector('main'))); } catch {}
  }
  /* MP4 不能在錄製中途改變尺寸，否則畫面會損壞：以第一格為準，每格都重畫成固定尺寸，大小不同時等比縮放並補黑邊。
     不可直接轉送原始畫格，裁切過的畫格編碼器會收不到 */
  function fixed(track) {
    if (!window.MediaStreamTrackProcessor || !window.MediaStreamTrackGenerator) return track;
    const g = new MediaStreamTrackGenerator({ kind: 'video' }); let W = 0, H = 0, cv = null, cx = null;
    const ts = new TransformStream({ transform(f, c) {
      const w = f.displayWidth, h = f.displayHeight; if (!W) { W = Math.max(2, w & ~1); H = Math.max(2, h & ~1); }
      if (!cv) { cv = new OffscreenCanvas(W, H); cx = cv.getContext('2d', { alpha: false }); }
      const k = Math.min(W / w, H / h); cx.fillStyle = '#000'; cx.fillRect(0, 0, W, H); cx.drawImage(f, (W - w * k) / 2, (H - h * k) / 2, w * k, h * k);
      const n = new VideoFrame(cv, { timestamp: f.timestamp }); f.close(); c.enqueue(n);
    } });
    new MediaStreamTrackProcessor({ track }).readable.pipeThrough(ts).pipeTo(g.writable).catch(() => {});
    return g;
  }
  async function start() {
    if (active()) return;
    if (!navigator.mediaDevices?.getDisplayMedia || !window.MediaRecorder || !navigator.storage?.getDirectory) return say('這個瀏覽器不支援錄影，請改用最新版 Chrome 或 Edge。', 'e');
    const audioOnly = S.src === 'audio';
    if (audioOnly && !S.mic && !S.pc) return say('只錄聲音時，請至少勾選麥克風或電腦聲音。', 'e');
    set('pick'); say(''); let warn = '';
    try {
      ctx = new AudioContext(); dest = ctx.createMediaStreamDestination();
      if (!audioOnly || S.pc) {
        try { disp = await navigator.mediaDevices.getDisplayMedia(options()); }
        catch (e) { teardown(); return say(e.name === 'NotAllowedError' ? '已取消，沒有開始錄影。' : '無法擷取畫面，請換一個範圍再試。', e.name === 'NotAllowedError' ? '' : 'e'); }
        const a = disp.getAudioTracks()[0];
        if (a) { gPc = ctx.createGain(); gPc.gain.value = S.pcVol / 100; ctx.createMediaStreamSource(new MediaStream([a])).connect(gPc); gPc.connect(dest); }
        else if (S.pc) warn = '沒有錄到電腦聲音：下次分享時請勾選「同時分享音訊」。';
        if (audioOnly && !a && !S.mic) { teardown(); return say('沒有聲音可以錄，分享時請勾選「同時分享音訊」。', 'e'); }
        disp.getVideoTracks()[0].onended = () => stop('已停止分享，錄影結束。');
      }
      if (S.mic) { try { await getMic(); } catch (e) { warn += (warn ? '' : '') + '無法使用麥克風，這次不會錄到麥克風。'; if (audioOnly && !gPc) { teardown(); return say('無法使用麥克風，請在瀏覽器允許後再試。', 'e'); } } }
      await ctx.resume();
      if (S.src === 'tab') { openPanel(false); scrollTo(0, 0); await new Promise((r) => setTimeout(r, 300)); await crop(); await new Promise((r) => setTimeout(r, 300)); }   /* 面板會把投影區擠小，錄這個分頁時先收合 */
      if (S.count) { set('count'); for (countT = 3; countT > 0; countT--) { ui(); if (await new Promise((r) => { countStop = () => r(true); setTimeout(() => r(false), 1000); })) { teardown(); return say('已取消，沒有開始錄影。'); } } }
      if (!disp && !audioOnly) return;                              /* 倒數時已停止分享 */
      stream = new MediaStream([...(audioOnly ? [] : [fixed(disp.getVideoTracks()[0])]), ...dest.stream.getAudioTracks()]);
      acc = 0; restarts = 0; await begin(audioOnly);
      if (!audioOnly) { $('rPrev').srcObject = new MediaStream(disp.getVideoTracks()); $('rPrev').play().catch(() => {}); }
      say(warn, warn ? 'e' : '');
    } catch (e) { console.warn('rec', e.name, e.message); teardown(); say('無法開始錄影，請再試一次。', 'e'); }
  }
  async function begin(audioOnly) {
    const mime = audioOnly ? pick(A) : await pickVideo(disp.getVideoTracks()[0]), f = cur = await newFile(mime), m = mr = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: RATE[S.q], audioBitsPerSecond: 128000, videoKeyFrameIntervalDuration: 2000 });
    m.ondataavailable = (e) => add(f, e.data);
    m.onerror = () => { if (m === mr) part(audioOnly, true); };            /* 錄製中途出錯：收好前一段，接著錄下一段 */
    m.onstop = () => { if (m === mr && (state === 'rec' || state === 'pause')) part(audioOnly); };
    m.start(SLICE); t0 = Date.now(); set('rec');
  }
  let parting = false;
  async function part(audioOnly, failed) {
    if (parting) return; parting = true; const f = cur, m = mr; mr = null; acc = seconds() * 1000; t0 = Date.now();
    try {
      if (failed) await new Promise((r) => { m.onstop = r; setTimeout(r, 1500); });      /* 等最後一段資料寫完 */
      else if (m.state !== 'inactive') await new Promise((r) => { m.onstop = r; m.onerror = null; m.stop(); });
      const auto = await finishFile(f, '前一段'); if (auto && await allowed()) auto().catch(() => {});
      if (++restarts > 20) return stop('錄影多次中斷，已停止。前面的內容都有保留。', 'e');
      if (state === 'rec' || state === 'pause') { const was = state; await begin(audioOnly); if (was === 'pause') pause(); say('錄影曾短暫中斷，已自動接著錄下一段，前一段已保留。'); }
    } catch { stop('錄影中斷，前面的內容已保留。', 'e'); } finally { parting = false; }
  }
  async function finishFile(f, note) { await f.q; f.release?.(); if (f.n) return result(f.id, f.dir, f.mime, f.size, note); await drop(f.id); return null; }
  async function stop(msg = '', c = '') {
    if (state === 'count' || state === 'pick') { countStop?.(); return; }
    if (state !== 'rec' && state !== 'pause') return;
    acc = seconds() * 1000; set('save'); const m = mr, f = cur; mr = null;
    if (m && m.state !== 'inactive') await new Promise((r) => { m.onstop = r; m.onerror = r; m.stop(); });
    const auto = m ? await finishFile(f) : null; teardown(); openPanel(true); if (!m) return say(msg || '錄影已停止，請查看下方的清單。', c); await settle(auto, msg, c);
  }
  function teardown() {
    dropMic(); disp?.getTracks().forEach((t) => { t.onended = null; t.stop(); }); disp = null; stream?.getVideoTracks().forEach((t) => t.stop()); stream = null; gPc = null; mr = null; cur = null; countStop = null;
    ctx?.close().catch(() => {}); ctx = null; dest = null; $('rPrev').srcObject = null; set('idle'); if (S.src === 'tab') openPanel(true);
  }
  function pause() {
    if (!mr) return;
    if (state === 'rec') { acc = seconds() * 1000; mr.pause(); set('pause'); } else if (state === 'pause') { mr.resume(); t0 = Date.now(); set('rec'); }
  }

  /* ── 截圖：錄影中取錄到的畫面，沒錄影時取投影的原始畫面 ── */
  function shot() {
    const el = active() && S.src !== 'audio' && $('rPrev').videoWidth ? $('rPrev') : ['live', 'photo', 'clip'].map($).find((e) => !$('stage').hidden && !e.hidden && (e.videoWidth || e.naturalWidth));
    if (!el) return say('目前沒有可以截圖的畫面，請先投影或開始錄影。', 'e');
    const c = document.createElement('canvas'); c.width = el.videoWidth || el.naturalWidth; c.height = el.videoHeight || el.naturalHeight; c.getContext('2d').drawImage(el, 0, 0);
    c.toBlob((b) => { if (!b) return say('截圖失敗，請再試一次。', 'e'); const n = '掃碼投影_截圖_' + stamp() + '.png'; save(b, n); say('已截圖：' + n, 'ok'); }, 'image/png');
  }

  /* ── 介面 ── */
  function openPanel(on) { $('rPanel').hidden = !on; $('bRec').setAttribute('aria-expanded', on); document.body.classList.toggle('panel', on); }
  function set(s) {
    const was = state; state = s; ui(); const on = (x) => x === 'rec' || x === 'pause';
    if (on(was) !== on(s)) { document.body.classList.toggle('recording', on(s)); window.dispatchEvent(new CustomEvent('sc-rec', { detail: on(s) })); }
  }
  function ui() {
    const on = state === 'rec' || state === 'pause', busy = active();
    $('rGo').textContent = { idle: '開始錄影', pick: '請選擇要錄的範圍…', count: '倒數 ' + countT + '（按這裡取消）', rec: '停止錄影', pause: '停止錄影', save: '整理中…' }[state];
    $('rGo').disabled = state === 'pick' || state === 'save'; $('rGo').classList.toggle('danger', on);
    for (const id of ['rPause', 'hPause']) { $(id).textContent = state === 'pause' ? '繼續' : '暫停'; $(id).hidden = !on; } $('hStop').hidden = !on;
    $('rTime').hidden = !on && state !== 'count'; $('rTime').classList.toggle('on', state === 'rec');
    $('rTime').textContent = state === 'count' ? '倒數 ' + countT : (state === 'pause' ? '已暫停 ' : '錄影中 ') + SC.clock(seconds());
    for (const e of $('rPanel').querySelectorAll('[data-lock] button,[data-lock] input,[data-lock] select')) e.disabled = busy;
    $('bRec').disabled = busy && S.src === 'tab';
    $('rPrevBox').hidden = !on || S.src === 'audio';
  }
  const seg = (id, key) => { const e = $(id), show = () => { for (const b of e.children) { const on = b.dataset.v === String(S[key]); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); } }; e.onclick = (x) => { const v = x.target.dataset?.v; if (!v) return; S[key] = v; saveCfg(); show(); }; show(); };
  const chk = (id, key, fn) => { $(id).checked = S[key]; $(id).onchange = () => { S[key] = $(id).checked; saveCfg(); fn?.(); }; };
  const vol = (id, key, g) => { const show = () => { $(id + 'N').textContent = S[key] + '%'; }; $(id).value = S[key]; show(); $(id).oninput = () => { S[key] = +$(id).value; show(); const n = g(); if (n) n.gain.value = S[key] / 100; }; $(id).onchange = saveCfg; };
  function init() {
    try { const s = JSON.parse(localStorage.getItem(KEY) || '{}'); for (const k in DEF) if (typeof s[k] === typeof DEF[k]) S[k] = s[k]; } catch {}
    if (!['tab', 'window', 'screen', 'audio'].includes(S.src)) S.src = 'tab'; if (!RATE[S.q]) S.q = 'm'; if (!['15', '30', '60'].includes(S.fps)) S.fps = '30'; if (!['0', '1080', '720'].includes(S.res)) S.res = '1080';
    seg('rSrc', 'src'); seg('rFps', 'fps'); seg('rQ', 'q'); seg('rRes', 'res');
    chk('rMic', 'mic', async () => {                                 /* 錄影中也可以開關麥克風 */
      if (state !== 'rec' && state !== 'pause') return;
      if (!S.mic) return dropMic(); $('rMic').disabled = true; try { await getMic(); if (!active()) dropMic(); } catch { S.mic = $('rMic').checked = false; saveCfg(); say('無法使用麥克風，請在瀏覽器允許後再試。', 'e'); } $('rMic').disabled = false;
    });
    chk('rPc', 'pc'); chk('rNoise', 'noise'); chk('rCount', 'count'); chk('rCur', 'cursor');
    vol('rMicVol', 'micVol', () => gMic); vol('rPcVol', 'pcVol', () => gPc);
    $('rMicId').onchange = () => { S.micId = $('rMicId').value; saveCfg(); };
    $('bRec').onclick = () => { openPanel($('rPanel').hidden); if (!$('rPanel').hidden) askDir(); }; $('rDirB').onclick = chooseDir; $('rDirX').onclick = clearDir;
    dirUi(); idb((s) => s.get('dir')).then((d) => { if (d) { dir = d; dirUi(); } }).catch(() => {}); $('rClose').onclick = () => openPanel(false);
    $('rGo').onclick = () => state === 'idle' ? start() : stop(); $('rPause').onclick = $('hPause').onclick = pause; $('hStop').onclick = () => stop(); $('rShot').onclick = shot;
    document.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || !['F2', 'F3', 'F6'].includes(e.key)) return; e.preventDefault(); if (e.repeat) return;
      if (e.key === 'F2') { if (state === 'idle') { openPanel(true); start(); } else stop(); } else if (e.key === 'F3') pause(); else shot();
    });
    document.addEventListener('fullscreenchange', () => { if (S.src === 'tab' && active()) crop(); });
    let mv = 0; $('stage').addEventListener('mousemove', () => { $('stage').classList.add('mv'); clearTimeout(mv); mv = setTimeout(() => $('stage').classList.remove('mv'), 2000); });
    window.addEventListener('beforeunload', (e) => { if (active() || unsaved) e.preventDefault(); });
    setInterval(() => { if (state === 'rec') ui(); }, 500); devices(); ui(); recover().then(() => setTimeout(recover, 3000));   /* 剛重新整理時前一頁可能還沒完全關閉，稍後再找一次 */
  }
  init();
  return { get on() { return state === 'rec' || state === 'pause'; } };
})();
