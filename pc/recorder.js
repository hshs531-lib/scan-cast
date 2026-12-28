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
/* 螢幕錄影：範圍、聲音、暫停、截圖、暫存與儲存。影片只存在這台電腦，不上傳 */
const REC = (() => {
  const $ = (id) => document.getElementById(id);
  const KEY = 'sc-rec', DEF = { src: 'screen', mic: 'auto', micVol: 100, pc: true, pcVol: 100, noise: true, count: true, cursor: true, fps: '30', q: 'm', res: '1080', cam: true, camId: '', camShape: 'c', camSize: 'm', camPos: 'br', camXY: null, mirror: true, area: null };
  const RATE = { l: 2.5e6, m: 5e6, h: 10e6 }, SLICE = 1000;
  const V = ['avc1.640033,mp4a.40.2', 'avc1.4D0033,mp4a.40.2', 'avc1.42E033,mp4a.40.2', 'avc1.640033,opus', 'avc1.4D0033,opus', 'avc1.42E033,opus'].map((c) => 'video/mp4;codecs=' + c).concat('video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus');
  const A = ['audio/mp4;codecs=mp4a.40.2', 'audio/webm;codecs=opus'];
  let S = { ...DEF }, state = 'idle', disp = null, ctx = null, dest = null, gMic = null, gPc = null, tickOut = null, ready = false, mr = null, cur = null, t0 = 0, acc = 0, countT = 0, countStop = null, stream = null, restarts = 0, unsaved = 0, hintT = 0; const seen = new Set();
  const saveCfg = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
  const say = (t, c = '') => { $('rMsg').textContent = t; $('rMsg').className = 'msg ' + c; clearTimeout(hintT); $('hMsg').textContent = t; $('hMsg').hidden = !t || !$('rPanel').hidden; if (t) hintT = setTimeout(() => { $('hMsg').hidden = true; }, 10000); };   /* 面板收合時改在頁首顯示 */
  const two = (n) => String(n).padStart(2, '0');
  const stamp = (d = new Date()) => d.getFullYear() + two(d.getMonth() + 1) + two(d.getDate()) + '_' + two(d.getHours()) + two(d.getMinutes()) + two(d.getSeconds());
  const pick = (list) => list.find((t) => MediaRecorder.isTypeSupported(t));
  /* 除了格式，還要確認編碼器真的能處理這個尺寸，否則可能只錄到聲音 */
  async function pickVideo(s) {
    const width = Math.max(2, (s.width || 1920) & ~1), height = Math.max(2, (s.height || 1080) & ~1);
    for (const t of V) {
      if (!MediaRecorder.isTypeSupported(t)) continue;
      if (!t.includes('mp4') || !window.VideoEncoder) return t;
      try { if ((await VideoEncoder.isConfigSupported({ codec: t.match(/codecs=([^,]+)/)[1], width, height, bitrate: RATE[S.q], framerate: +S.fps })).supported) return t; } catch {}
    }
    return 'video/webm';
  }
  const active = () => state !== 'idle';
  const seconds = () => (acc + (state === 'rec' ? Date.now() - t0 : 0)) / 1000;

  /* ── 暫存：每秒寫一段到瀏覽器私有空間，當機或誤關也找得回來 ── */
  const root = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('rec', { create: true });
  const put = async (dir, name, data) => { const w = await (await dir.getFileHandle(name, { create: true })).createWritable(); try { await w.write(data); } finally { await w.close(); } };
  async function newFile(mime) {
    /* 先標記使用中再建立資料夾，否則「找回錄影」可能把剛開始的錄影當成殘留資料刪掉 */
    const id = stamp() + '_' + SC.rand(3); let release = null; seen.add(id); await new Promise((ok) => { navigator.locks.request('sc-rec-' + id, () => new Promise((r) => { release = r; ok(); })); });
    const dir = await (await root()).getDirectoryHandle(id, { create: true });
    const f = { id, dir, mime: mime.split(';')[0], n: 0, size: 0, q: Promise.resolve(), bad: null, release };
    await put(dir, 'meta.json', JSON.stringify({ mime: f.mime, at: Date.now() }));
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
    if (!window.showDirectoryPicker) return say('這個瀏覽器不支援指定資料夾，錄完請按「儲存」。', 'e'); $('rDirN').hidden = false;
    try { dir = await window.showDirectoryPicker({ id: 'sc-rec', mode: 'readwrite', startIn: 'videos' }); await idb((s) => s.put(dir, 'dir')); dirUi(); $('rDirN').hidden = true; say('之後錄完會自動存到「' + dir.name + '」。', 'ok'); }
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
      const all = [], list = []; for await (const x of (await root()).entries()) list.push(x);
      const held = new Set((await navigator.locks.query()).held.map((l) => l.name));   /* 先列資料夾再查使用中，順序不能對調 */
      for (const [id, d] of list) if (d.kind === 'directory' && !seen.has(id) && !held.has('sc-rec-' + id)) all.push([id, d]);
      for (const [id, d] of all) {
        let m; try { m = JSON.parse(await (await (await d.getFileHandle('meta.json')).getFile()).text()); } catch { await drop(id); continue; }
        const f = await assemble(d, m.mime); if (!f.size) { await drop(id); continue; }
        result(id, d, m.mime, f.size, '上次還沒儲存');
      }
      if (all.length && $('rList').children.length) { openPanel(true); say('找到上次還沒儲存的錄影，請儲存或刪除。'); }
    } catch (e) { console.warn('recover', e.name); }
  }

  /* ── 收音：同一時間只用一個來源（電腦、攝影機或手機的麥克風），避免尖叫聲 ── */
  let mix = null, gRoute = null, mic = null, micSeq = 0, testing = false, testT = 0, levelT = 0, heard = 0, warned = false, pcAn = null, spk = false, mics = [], cams = [], askNow = null, askKind = '', pcHeard = 0, pcWarned = false, pcEver = false;
  const phone = { stream: null, on: false, sel: false }, QUIET = 5000, MICQ = '請確認有沒有接好或被靜音。';
  /* 靜音提醒：聲音恢復後自動收起，同一則訊息裡的其他提醒保留 */
  let quiet = null;
  function sayQuiet(text, rest = '') { warned = true; quiet = { text, all: text + rest, rest }; say(text + rest, 'e'); }
  function unquiet() { if (!quiet) return; const q = quiet; quiet = null; if ($('rMsg').textContent === q.all) say(q.rest || '麥克風有聲音了。', q.rest ? 'e' : 'ok'); }
  /* 換喇叭、藍牙斷線時瀏覽器可能暫停音訊處理，錄影中要立刻恢復 */
  let spaceLow = '', micLost = '', camLost = '', awake = null;
  const context = () => { if (!ctx) { ctx = new AudioContext(); ctx.onstatechange = () => { if (active() && ctx.state !== 'running' && ctx.state !== 'closed') ctx.resume().catch(() => {}); }; } ctx.resume().catch(() => {}); return ctx; };
  const choice = () => phone.sel ? (phone.on ? 'phone' : 'none') : S.mic === 'none' || !mics.length ? 'none' : S.mic;
  const MICERR = { NotFoundError: '找不到麥克風，請確認已接上。', NotAllowedError: '沒有麥克風權限，請按網址列左側的圖示允許麥克風。', NotReadableError: '麥克風被其他程式占用，請先關閉那個程式。' };
  const analyser = (n) => { const a = ctx.createAnalyser(); a.fftSize = 16384; n.connect(a); return a; };
  /* 手機或 USB 輸入的聲音若已從喇叭播出、又在錄電腦聲音，就不再直接錄一次，避免重複 */
  let usbIn = null;                                                    /* 正在顯示的 USB 輸入，由接收頁通知 */
  const sameDev = (t, d) => { const s = t?.getSettings?.() || {}; return !!d && (s.deviceId === d.deviceId || (s.deviceId === 'default' && !!d.groupId && s.groupId === d.groupId)); };
  const usbMic = () => mic?.kind === 'pc' && sameDev(mic.stream.getAudioTracks()[0], usbIn?.a);
  const route = () => { if (gRoute) gRoute.gain.value = gPc && ((mic?.kind === 'phone' && spk) || usbMic()) ? 0 : 1; };
  function usb(u) { usbIn = u; route(); }
  function closeMic() {
    micSeq++; if (!mic) return; const m = mic; mic = null;
    if (m.kind !== 'phone') m.stream.getTracks().forEach((t) => { t.onended = null; t.stop(); });
    m.src.disconnect(); gMic?.disconnect(); gRoute?.disconnect(); gMic = gRoute = null;
  }
  async function openMic() {
    closeMic(); const seq = micSeq; let k = choice(); if (k === 'none') { ui(); return false; }
    let s = phone.stream;
    if (k !== 'phone') {
      const get = (id) => navigator.mediaDevices.getUserMedia({ audio: { deviceId: id ? { exact: id } : undefined, echoCancellation: true, noiseSuppression: S.noise, autoGainControl: S.noise } });
      try { s = await get(k === 'auto' ? '' : k); } catch (e) { if (e.name !== 'OverconstrainedError') throw e; k = 'auto'; s = await get(''); }
      if (seq !== micSeq) { s.getTracks().forEach((t) => t.stop()); return false; }          /* 等待時已改選其他來源 */
      s.getTracks()[0].onended = () => { if (mic?.stream === s) { micLost = s.getAudioTracks()[0].label; closeMic(); ui(); say('麥克風已中斷，目前沒有收音。' + (active() ? '接回同一支會自動恢復。' : ''), 'e'); } };
    }
    const c = context(), src = c.createMediaStreamSource(s); gMic = c.createGain(); gMic.gain.value = S.micVol / 100; gRoute = c.createGain();
    src.connect(gMic); gMic.connect(gRoute); if (mix) gRoute.connect(mix);
    mic = { kind: k === 'phone' ? 'phone' : 'pc', stream: s, src, an: analyser(gMic), label: k === 'phone' ? '手機麥克風' : s.getAudioTracks()[0].label };
    heard = Date.now(); warned = false; route(); levels(); await devices(); ui(); return true;
  }
  /* 音量條：電腦麥克風、手機麥克風與電腦聲音共用 */
  const buf = new Float32Array(16384);
  function peak(an, n) { an.getFloatTimeDomainData(buf); let m = 0; for (let i = buf.length - n; i < buf.length; i++) m = Math.max(m, Math.abs(buf[i])); return m; }
  function levels() {
    clearInterval(levelT); let top = 0, at = 0;
    levelT = setInterval(() => {
      if (!mic && !pcAn) { clearInterval(levelT); show('rMeter', 0); show('rPcMeter', 0); $('rMicS').textContent = $('rPcS').textContent = ''; return; }
      const now = Date.now(); let micA = '', pcA = ''; const tell = () => { if (micA) sayQuiet(micA + (pcA ? '' : '錄影仍在繼續。'), pcA && pcA + '錄影仍在繼續。'); else if (pcA) { if (quiet && $('rMsg').textContent === quiet.all) sayQuiet(quiet.text, pcA + '錄影仍在繼續。'); else say(pcA + '錄影仍在繼續。', 'e'); } };
      if (pcAn) {
        show('rPcMeter', peak(pcAn, 4096)); if (peak(pcAn, 16384) >= 0.001) { pcHeard = now; pcWarned = false; pcEver = true; }
        const ok = now - pcHeard < 1200; $('rPcS').textContent = ok ? '有聲音' : '沒有聲音'; $('rPcS').className = 'mst ' + (ok ? 'ok' : 'e');
        if (state === 'rec' && gPc && !pcWarned && now - pcHeard > 10000) { pcWarned = true; pcA = '電腦聲音已經 10 秒沒有訊號。如果正在播放聲音，請檢查電腦是否靜音，或聲音是否從其他裝置播出。'; }
      } else { show('rPcMeter', 0); $('rPcS').textContent = ''; }
      if (!mic) { show('rMeter', 0); $('rMicS').textContent = ''; return tell(); }
      const p = peak(mic.an, 4096), all = peak(mic.an, 16384); show('rMeter', p);
      if (all >= 0.004) { heard = now; warned = false; unquiet(); } if (all > top || now - at > 1200) { top = all; at = now; }
      const s = top < 0.004 ? '沒有聲音' : top >= 0.97 ? '太大聲' : '音量正常'; $('rMicS').textContent = s; $('rMicS').className = 'mst ' + (s === '音量正常' ? 'ok' : 'e');
      if (state === 'rec' && !warned && now - heard > QUIET) micA = '麥克風已經 5 秒沒有聲音，' + MICQ;
      tell();
    }, 100);
    function show(id, v) { $(id).style.width = Math.min(100, Math.sqrt(v) * 100) + '%'; }
  }
  /* 裝置清單：標示哪一支麥克風來自攝影機 */
  async function devices() {
    let l = []; try { l = await navigator.mediaDevices.enumerateDevices(); } catch {}
    const had = mics.length; mics = l.filter((d) => d.kind === 'audioinput'); cams = l.filter((d) => d.kind === 'videoinput');
    const g = new Set(cams.map((d) => d.groupId).filter(Boolean)), real = mics.filter((d) => d.deviceId && d.label && !['default', 'communications'].includes(d.deviceId)), isCam = (d) => g.has(d.groupId);
    const m = $('rMicId'), none = !mics.length;
    m.replaceChildren(new Option(none ? '這台電腦沒有麥克風' : '不使用麥克風', 'none')); if (!none) m.append(new Option('電腦預設麥克風', 'auto')); for (const d of real) m.append(new Option(d.label + (isCam(d) ? '（來自攝影機）' : ''), d.deviceId));
    const p = new Option(phone.stream ? '手機麥克風' : '手機麥克風（手機連線後才能選）', 'phone'); p.disabled = !phone.stream; m.append(p);
    m.value = phone.sel ? 'phone' : none ? 'none' : S.mic; if (m.selectedIndex < 0) m.value = 'auto';
    const camMic = real.some(isCam), two = real.length > 1;
    $('rMicN').textContent = none && !phone.sel ? '仍可錄畫面和電腦聲音。接上麥克風會自動出現，也可以改用手機收音。' : camMic && two ? '只用這一支，不用攝影機的，避免回音。' : two ? '同時只用一支，避免回音。' : '';
    const c = $('rCamId'); c.replaceChildren(new Option(cams.length ? '預設攝影機' : '這台電腦沒有攝影機', '')); for (const d of cams) if (d.deviceId && d.label) c.append(new Option(d.label, d.deviceId)); c.value = S.camId; if (c.selectedIndex < 0) c.value = '';
    if (!had && mics.length && ready) say('已偵測到麥克風。', 'ok'); ui(); recall();
  }
  /* 錄影中被拔掉的麥克風、攝影機，接回同一支就自動恢復 */
  async function recall() {
    if (state !== 'rec' && state !== 'pause') { micLost = camLost = ''; return; }
    const a = micLost, v = camLost;
    if (a && (mic || S.mic === 'none' || phone.sel)) micLost = '';
    else if (a && mics.some((d) => d.label && a.endsWith(d.label))) { micLost = ''; if (await useMic()) say('麥克風已恢復收音。', 'ok'); }
    if (v && (cam || !S.cam)) camLost = '';
    else if (v && cams.some((d) => d.label === v)) { camLost = ''; try { await openCam(); if (active() && cam) { cam.tick = tickOut; say('攝影機已恢復。', 'ok'); } else closeCam(); ui(); } catch {} }
  }
  /* 錄影時保持螢幕開啟；切換分頁後會被取消，回來時補上 */
  function stayAwake() { if (active() && !document.hidden && (!awake || awake.released)) navigator.wakeLock?.request('screen').then((w) => { if (active()) awake = w; else w.release(); }).catch(() => {}); else if (!active() && awake) { awake.release().catch(() => {}); awake = null; } }
  async function useMic() { try { return await openMic(); } catch (e) { closeMic(); ui(); say(MICERR[e.name] || '無法使用麥克風，請換一支再試。', 'e'); return false; } }

  /* 測試麥克風：最多 60 秒，結束就關閉 */
  function endTest() { clearTimeout(testT); if (!testing) return; testing = false; if (!active()) { closeMic(); } ui(); }
  async function testMic() {
    if (testing) return endTest(); if (choice() === 'none') return say(phone.sel ? '請先在手機的「麥克風」按「開始收音」。' : '請先選擇要使用的麥克風。', 'e');
    testing = true; ui(); if (!(await useMic())) return endTest(); say('請對著麥克風說話，看音量條有沒有動。', 'ok'); testT = setTimeout(endTest, 60000);
  }
  async function tryMic() {
    if (active()) return; const was = testing; if (!mic) { if (choice() === 'none') return say('請先選擇要使用的麥克風。', 'e'); testing = true; ui(); if (!(await useMic())) return endTest(); }
    $('rTry').disabled = true; clearTimeout(testT); const d = ctx.createMediaStreamDestination(); gMic.connect(d); const m = new MediaRecorder(d.stream), p = [];
    m.ondataavailable = (e) => p.push(e.data); m.start(); say('正在錄 3 秒，請說話…', 'ok'); await new Promise((r) => setTimeout(r, 3000)); await new Promise((r) => { m.onstop = r; m.stop(); });
    endTest(); const a = new Audio(URL.createObjectURL(new Blob(p, { type: m.mimeType }))); say('正在播放剛才的聲音…', 'ok');                 /* 先關麥克風再播放，避免回音 */
    a.onended = a.onerror = () => { URL.revokeObjectURL(a.src); $('rTry').disabled = active(); say('聽得清楚就可以開始錄影。', 'ok'); }; a.play().catch(() => a.onerror());
  }
  /* 測試電腦聲音 */
  function tone(sec = 1.2) { const c = context(), t = c.currentTime + 0.05, g = c.createGain(); g.gain.value = 0.2; g.connect(c.destination); [440, 660].forEach((f, i) => { const o = c.createOscillator(); o.frequency.value = f; o.connect(g); o.start(t + i * sec / 2); o.stop(t + (i + 1) * sec / 2 - 0.05); }); }
  function playTone() { tone(); say('正在播放測試音。沒聽到的話，請檢查喇叭、音量或輸出裝置。', 'ok'); }
  async function testPc() {
    if (active()) return; let s; $('rPcT').disabled = true;
    try { s = await navigator.mediaDevices.getDisplayMedia({ video: { displaySurface: 'monitor' }, audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }, systemAudio: 'include', monitorTypeSurfaces: 'include' }); }
    catch (e) { $('rPcT').disabled = false; return say(e.name === 'NotAllowedError' ? '已取消測試。' : '無法測試，請換一個範圍再試。', ''); }
    try {
      const a = s.getAudioTracks()[0]; if (!a) return say('沒有收到聲音：沒有打開「分享時包含系統音訊」，或這個範圍不支援聲音。請選「整個螢幕畫面」並打開後再測。', 'e');
      const c = context(), n = c.createMediaStreamSource(new MediaStream([a])); pcAn = analyser(n); levels(); let top = 0; tone(2);
      for (let i = 0; i < 25; i++) { await new Promise((r) => setTimeout(r, 100)); top = Math.max(top, peak(pcAn, 8192)); } n.disconnect();
      say(top > 0.004 ? '可以錄到電腦聲音。' : '有分享音訊，但沒有收到聲音。請檢查電腦是否靜音，或輸出裝置是否正確。', top > 0.004 ? 'ok' : 'e');
    } finally { pcAn = null; s.getTracks().forEach((t) => t.stop()); $('rPcT').disabled = false; }
  }

  /* 詢問視窗：全螢幕時也看得到 */
  /* 回傳 true＝確定，false＝另一個選項，null＝按 Esc 關閉 */
  function ask(text, yes, no = '取消', kind = '') { askNow?.(null); askKind = kind; $('rAskN').textContent = no; return new Promise((r) => { const d = $('rAsk'); $('rAskT').textContent = text; $('rAskY').textContent = yes; askNow = (v) => { askNow = null; d.close(); r(v); }; $('rAskY').onclick = () => askNow?.(true); $('rAskN').onclick = () => askNow?.(false); d.oncancel = (e) => { e.preventDefault(); askNow?.(null); }; d.showModal(); }); }

  /* ── 手機當麥克風：由接收頁呼叫 ── */
  async function phoneAsk() {
    if (phone.sel) return true;
    if (mic && !(await ask('手機要開啟麥克風。電腦正在使用「' + mic.label + '」，同時使用兩個會產生回音。要改用手機麥克風嗎？', '改用手機', '取消', 'phone'))) return false;
    if (!phone.stream) return false; phone.sel = true; closeMic(); devices(); return true;
  }
  async function phoneOn() { phone.on = true; if (phone.sel && (active() || testing)) { await useMic(); if (active()) say('已改用手機麥克風收音。', 'ok'); } devices(); }
  function phoneOff() {
    const was = phone.sel; phone.on = false; if (mic?.kind === 'phone') closeMic(); if (testing && was) endTest();
    if (was && active()) say('手機麥克風已關閉，目前沒有收音。要改用電腦麥克風，請在錄影面板選擇。', 'e'); else phone.sel = false;
    devices();
  }
  function phoneStream(s) { phone.stream = s; $('spk').srcObject = s; $('spk').muted = !spk; if (s) $('spk').play().catch(() => {}); else { if (askKind === 'phone') askNow?.(false); phoneOff(); speaker(false); } devices(); }
  function speaker(on) { spk = on; $('spk').muted = !on; $('rSpk').checked = on; route(); }

  /* ── 攝影機小視窗 ── */
  let cam = null, camSeq = 0, preview = false, posUi = () => {};
  const CAMERR = { NotFoundError: '找不到攝影機', NotAllowedError: '沒有攝影機權限', NotReadableError: '攝影機被其他程式占用', UsbInUse: '唯一的攝影機正在當作 USB 輸入' };
  function closeCam() { camSeq++; if (cam) { cam.track.onended = null; cam.track.stop(); cam.last?.close(); } cam = null; $('rCamV').srcObject = null; }
  async function openCam() {
    if (cam) return true; const seq = ++camSeq, get = (id) => navigator.mediaDevices.getUserMedia({ video: { deviceId: id ? { exact: id } : undefined, width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } } });
    let s; try { s = await get(S.camId); } catch (e) { if (e.name !== 'OverconstrainedError') throw e; s = await get(''); }
    /* 小視窗不要用到正在顯示的擷取卡，改用另一支攝影機；沒有其他攝影機就不顯示 */
    if (sameDev(s.getVideoTracks()[0], usbIn?.v)) {
      const o = (await navigator.mediaDevices.enumerateDevices()).find((d) => d.kind === 'videoinput' && d.deviceId && d.deviceId !== usbIn?.v.deviceId); s.getTracks().forEach((t) => t.stop()); if (!o) throw { name: 'UsbInUse' }; s = await get(o.deviceId);
    }
    const t = s.getVideoTracks()[0]; if (seq !== camSeq) { t.stop(); return false; }
    const c = cam = { track: t, last: null, tick: null }; $('rCamV').srcObject = s; $('rCamV').play().catch(() => {});
    t.onended = () => { if (cam === c) { camLost = t.label; closeCam(); ui(); say('攝影機已中斷，錄影會繼續，但沒有攝影機畫面。接回同一支會自動恢復。', 'e'); } };
    if (window.MediaStreamTrackProcessor) (async () => { const r = new MediaStreamTrackProcessor({ track: t }).readable.getReader(); for (;;) { const { value, done } = await r.read(); if (done) break; if (cam !== c) { value.close(); r.cancel().catch(() => {}); break; } c.last?.close(); c.last = value; c.tick?.(); } })().catch(() => {});
    await devices(); return true;
  }
  async function togglePreview() { if (preview) { preview = false; if (!active()) closeCam(); return ui(); } try { preview = await openCam(); } catch (e) { say((CAMERR[e.name] || '無法使用攝影機') + '，不影響錄影。', 'e'); } ui(); }
  /* 小視窗在畫面上的位置：四個角落，或拖曳到的位置（記錄可移動範圍內的比例，換大小或畫面尺寸都不會超出） */
  function camAt(W, H) {
    const m = Math.min(W, H), d = Math.round(m * { s: .2, m: .28, l: .38 }[S.camSize]), p = Math.round(m * .03);
    if (S.camPos === 'xy') return [Math.round(S.camXY.x * (W - d)), Math.round(S.camXY.y * (H - d)), d];
    return [S.camPos[1] === 'r' ? W - d - p : p, S.camPos[0] === 'b' ? H - d - p : p, d];
  }
  const clamp = (n) => Math.min(1, Math.max(0, n));
  /* 放在 (x, y)：靠近角落就對齊到角落 */
  function camTo(x, y, W, H, snap = true) {
    const d = camAt(W, H)[2], m = Math.min(W, H), p = m * .03, near = m * .05, a = W - d, b = H - d; x = clamp(x / a) * a; y = clamp(y / b) * b;
    const h = Math.abs(x - p) < near ? 'l' : Math.abs(x - (a - p)) < near ? 'r' : '', v = Math.abs(y - p) < near ? 't' : Math.abs(y - (b - p)) < near ? 'b' : '';
    if (snap && h && v) { S.camPos = v + h; S.camXY = null; } else { S.camPos = 'xy'; S.camXY = { x: x / a, y: y / b }; } posUi(); ui();
  }
  /* 拖曳小視窗：縮小版螢幕與錄影預覽共用；rect 回傳畫面實際顯示的範圍 */
  function dragCam(el, rect) {
    let g = null; const hit = (e) => { const r = rect(); if (!r || !S.cam) return null; const [x, y, d] = camAt(r.w, r.h), X = e.clientX - r.l, Y = e.clientY - r.t; return X >= x && Y >= y && X <= x + d && Y <= y + d ? [X - x, Y - y] : null; };
    el.addEventListener('pointerdown', (e) => { if (e.button || g) return; const h = hit(e); if (!h) return; g = { id: e.pointerId, h, x: e.clientX, y: e.clientY, on: false }; el.setPointerCapture(e.pointerId); e.preventDefault(); });
    el.addEventListener('pointermove', (e) => {
      if (!g) { el.style.cursor = hit(e) ? 'grab' : ''; return; } if (e.pointerId !== g.id) return; const r = rect(); if (!r) return;
      if (!g.on && Math.hypot(e.clientX - g.x, e.clientY - g.y) < 3) return; g.on = true; el.style.cursor = 'grabbing'; camTo(e.clientX - r.l - g.h[0], e.clientY - r.t - g.h[1], r.w, r.h);
    });
    const end = (e) => { if (!g || e.pointerId !== g.id) return; if (g.on) saveCfg(); g = null; el.style.cursor = ''; }; for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(n, end);
  }
  function drawCam(cx, W, H) {
    const f = cam?.last; if (!f || !S.cam) return;
    const [x, y, d] = camAt(W, H), w = f.displayWidth, h = f.displayHeight, k = Math.min(w, h);
    cx.save(); cx.beginPath(); if (S.camShape === 'c') cx.arc(x + d / 2, y + d / 2, d / 2, 0, Math.PI * 2); else cx.roundRect(x, y, d, d, d * .08);
    cx.save(); cx.clip(); if (S.mirror) { cx.translate(2 * x + d, 0); cx.scale(-1, 1); } cx.drawImage(f, (w - k) / 2, (h - k) / 2, k, k, x, y, d, d); cx.restore();
    cx.lineWidth = Math.max(2, d * .02); cx.strokeStyle = '#FFFDF9'; cx.stroke(); cx.restore();
  }

  /* ── 開始、暫停、停止 ── */
  function options() {
    const v = { frameRate: { ideal: +S.fps, max: +S.fps }, cursor: S.cursor ? 'always' : 'never' };
    if (S.res !== '0' && S.src !== 'area') { v.height = { max: +S.res }; v.width = { max: Math.round(S.res * 16 / 9) }; }
    const surf = { tab: 'browser', window: 'window', screen: 'monitor', area: 'monitor', audio: 'monitor' }[S.src]; v.displaySurface = surf;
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
     不可直接轉送原始畫格，裁切過的畫格編碼器會收不到。
     有攝影機時，由攝影機的畫格推動輸出，螢幕靜止或切到其他視窗時小視窗也會持續更新 */
  function fixed(track) {
    if (!window.MediaStreamTrackProcessor || !window.MediaStreamTrackGenerator) return track;
    const g = new MediaStreamTrackGenerator({ kind: 'video' }), out = g.writable.getWriter(), gap = 1000 / S.fps - 6; let W = 0, H = 0, base = null, bx = null, cv = null, cx = null, last = 0, over = false;
    const emit = () => {
      const now = performance.now(); if (over || !W || (cam && now - last < gap)) return; if (out.desiredSize <= 0) return; last = now;
      cx.drawImage(base, 0, 0); drawCam(cx, W, H); out.write(new VideoFrame(cv, { timestamp: Math.round(now * 1000) })).catch(() => { over = true; });
    };
    tickOut = emit; if (cam) cam.tick = emit;
    /* 螢幕靜止時每秒至少補一格，影片長度才正確；剛開始的 4 秒補快一點，第一段才能及早寫入 */
    const born = performance.now(), beat = setInterval(() => { const n = performance.now(); if (over) clearInterval(beat); else if (n - last > (n - born < 4000 ? 200 : 900)) emit(); }, 250);
    (async () => {
      const r = new MediaStreamTrackProcessor({ track }).readable.getReader();
      for (;;) {
        const { value: f, done } = await r.read(); if (done) break;
        const w = f.displayWidth, h = f.displayHeight;
        if (!W) { if (area) [W, H] = [outSize(area).width, outSize(area).height]; else { W = Math.max(2, w & ~1); H = Math.max(2, h & ~1); } base = new OffscreenCanvas(W, H); bx = base.getContext('2d', { alpha: false }); cv = new OffscreenCanvas(W, H); cx = cv.getContext('2d', { alpha: false }); }
        const k = Math.min(W / w, H / h); bx.fillStyle = '#000'; bx.fillRect(0, 0, W, H); if (area) bx.drawImage(f, area.x, area.y, area.w, area.h, 0, 0, W, H); else bx.drawImage(f, (W - w * k) / 2, (H - h * k) / 2, w * k, h * k); f.close(); emit();
      }
      over = true; out.close().catch(() => {});
    })().catch(() => { over = true; });
    return g;
  }
  /* ── 自選範圍：Chrome 不能直接在桌面上畫框，所以先在螢幕截圖上選，錄影時每格只取這一塊 ── */
  let area = null; const MIN = 160;
  /* 輸出尺寸：長邊與短邊都不超過解析度上限，直式也適用 */
  function outSize(a) { const c = +S.res, k = c ? Math.min(1, Math.round(c * 16 / 9) / Math.max(a.w, a.h), c / Math.min(a.w, a.h)) : 1, e = (n) => Math.max(2, Math.round(n * k / 2) * 2); return { width: e(a.w), height: e(a.h) }; }
  function fit(r, W, H) { const e = (n, m) => Math.min(m & ~1, Math.max(Math.min(MIN, m & ~1), Math.round(n / 2) * 2)), w = e(r.w, W), h = e(r.h, H); return { x: Math.round(Math.min(Math.max(0, r.x), W - w)), y: Math.round(Math.min(Math.max(0, r.y), H - h)), w, h }; }
  async function pickArea(track) {
    const t = track.clone(), rd = new MediaStreamTrackProcessor({ track: t }).readable.getReader(), d = $('aDlg'), box = $('aBox'), cv = $('aCv'), sel = $('aSel'); let last = null, over = false, got, W = 0, H = 0, a = null, drag = null;
    const first = new Promise((ok) => { got = ok; setTimeout(() => ok(false), 6000); });
    (async () => { for (;;) { const { value, done } = await rd.read(); if (done || over) { value?.close(); break; } last?.close(); last = value; got(true); } })().catch(() => {});
    const msg = (x, c = '') => { $('aMsg').textContent = x; $('aMsg').className = 'msg ' + c; };
    const place = (keep) => { sel.style.left = a.x / W * 100 + '%'; sel.style.top = a.y / H * 100 + '%'; sel.style.width = a.w / W * 100 + '%'; sel.style.height = a.h / H * 100 + '%'; if (!keep) { $('aW').value = a.w; $('aH').value = a.h; } };
    const size = () => { box.style.width = Math.floor(Math.min(d.clientWidth - 40, innerHeight * .56 * W / H)) + 'px'; box.style.aspectRatio = W + '/' + H; };
    const draw = () => {
      const nw = last.displayWidth, nh = last.displayHeight, same = nw === W && nh === H; W = cv.width = nw; H = cv.height = nh; cv.getContext('2d').drawImage(last, 0, 0); if (same) return; size();
      const o = S.area, use = o && o.W === W && o.H === H; a = fit(use ? o : { x: (W - 1280) / 2, y: (H - 720) / 2, w: 1280, h: 720 }, W, H); if (o && !use) msg('螢幕大小和上次不同，請重新選範圍。');
      $('aPre').replaceChildren(...[['', 1920, 1080], ['', 1280, 720], ['方形 ', 1080, 1080], ['直式 ', 1080, 1920], ['整個螢幕 ', W, H]].map(([n, w, h]) => { const k = Math.min(1, W / w, H / h), z = fit({ x: 0, y: 0, w: w * k, h: h * k }, W, H), b = document.createElement('button'); b.type = 'button'; b.className = 'btn ghost'; b.textContent = n + z.w + ' × ' + z.h; b.onclick = () => { a = fit({ x: a.x + (a.w - z.w) / 2, y: a.y + (a.h - z.h) / 2, w: z.w, h: z.h }, W, H); msg(''); place(); }; return b; })); place();
    };
    /* 輸入的數字先檢查，不合理就說明，不自動改掉 */
    const typed = () => { const n = (id) => /^\d{1,5}$/.test($(id).value.trim()) ? +$(id).value : NaN, w = n('aW'), h = n('aH'); if (!w || !h) return '寬和高請輸入數字。'; if (w < MIN || h < MIN) return '範圍太小，寬和高至少要 ' + MIN + '。'; if (w > W || h > H) return '超出螢幕，這個螢幕最大是 ' + W + ' × ' + H + '。'; a = fit({ ...a, w, h }, W, H); return ''; };
    const at = (e) => { const b = cv.getBoundingClientRect(); return [Math.min(W, Math.max(0, (e.clientX - b.left) / b.width * W)), Math.min(H, Math.max(0, (e.clientY - b.top) / b.height * H))]; };
    box.onpointerdown = (e) => { if (e.button) return; const [x, y] = at(e), h = e.target.dataset?.h; drag = { x, y, a: { ...a }, h: h || (e.target === sel ? 'move' : 'new') }; box.setPointerCapture(e.pointerId); e.preventDefault(); sel.focus({ preventScroll: true }); msg(''); };
    box.onpointermove = (e) => {
      if (!drag) return; const [x, y] = at(e), o = drag.a, dx = x - drag.x, dy = y - drag.y, h = drag.h;
      if (h === 'move') a = fit({ ...o, x: o.x + dx, y: o.y + dy }, W, H);
      else {
        let l = o.x, t2 = o.y, r2 = o.x + o.w, b2 = o.y + o.h; if (h === 'new') { if (Math.hypot(dx, dy) < 8) return; [l, r2] = [Math.min(x, drag.x), Math.max(x, drag.x)]; [t2, b2] = [Math.min(y, drag.y), Math.max(y, drag.y)]; }
        else { if (h.includes('w')) l = Math.min(x, r2 - MIN); if (h.includes('e')) r2 = Math.max(x, l + MIN); if (h.includes('n')) t2 = Math.min(y, b2 - MIN); if (h.includes('s')) b2 = Math.max(y, t2 + MIN); }
        a = fit({ x: l, y: t2, w: r2 - l, h: b2 - t2 }, W, H);
      }
      place();
    };
    box.onpointerup = box.onpointercancel = () => { drag = null; };
    sel.onkeydown = (e) => { const m = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!m) return; e.preventDefault(); const n = e.shiftKey ? 1 : 10; a = fit({ ...a, x: a.x + m[0] * n, y: a.y + m[1] * n }, W, H); place(); };
    $('aW').oninput = $('aH').oninput = () => { const x = typed(); msg(x, x ? 'e' : ''); if (!x) place(true); };
    try {
      if (!(await first)) throw new Error('no frame');
      d.showModal(); msg(''); draw(); addEventListener('resize', size);
      return await new Promise((ok) => {
        countStop = () => ok(null); d.oncancel = (e) => { e.preventDefault(); ok(null); }; $('aX').onclick = () => ok(null);
        $('aGo').onclick = () => { const x = typed(); if (x) return msg(x, 'e'); S.area = { ...a, W, H }; saveCfg(); ok({ ...a }); };
        $('aRe').onclick = async () => { $('aRe').disabled = true; msg('請切換到要錄的視窗，擷取後再回到這一頁。'); for (let i = 3; i > 0 && !over; i--) { $('aRe').textContent = i + ' 秒後擷取…'; await new Promise((z) => setTimeout(z, 1000)); } $('aRe').disabled = false; $('aRe').textContent = '3 秒後重新擷取'; if (!over) { draw(); msg('已重新擷取，請選擇範圍。', 'ok'); } };
      });
    } finally { over = true; countStop = null; removeEventListener('resize', size); d.close(); rd.cancel().catch(() => {}); t.stop(); last?.close(); }
  }
  function noAudio(s) {
    const k = s.getVideoTracks()[0]?.getSettings().displaySurface;
    return '沒有收到電腦聲音。' + (k === 'window' ? '單一視窗通常不能錄聲音。需要聲音時，請按「重新選擇」，改選「整個螢幕畫面」，並打開「分享時包含系統音訊」。' : k === 'browser' ? '請按「重新選擇」，並打開分享視窗下方的音訊開關。' : '請按「重新選擇」，點選螢幕後，打開下方的「分享時包含系統音訊」，再按「分享」。');
  }
  async function start() {
    if (active()) return;
    if (!navigator.mediaDevices?.getDisplayMedia || !window.MediaRecorder || !navigator.storage?.getDirectory) return say('這個瀏覽器不支援錄影，請改用最新版 Chrome 或 Edge。', 'e');
    const audioOnly = S.src === 'audio';
    if (audioOnly && choice() === 'none' && !S.pc) return say('只錄聲音時，請至少選擇麥克風或勾選電腦聲音。', 'e');
    clearTimeout(testT); testing = false; area = null; set('pick'); say(''); let warn = '';
    /* 請瀏覽器不要自動清掉暫存；空間太少時先提醒 */
    navigator.storage.persist?.().catch(() => {}); navigator.storage.estimate?.().then((e) => { if (e.quota - e.usage < 1 << 30) spaceLow = '可用空間不到 1 GB，長時間錄影可能會提早停止。'; else spaceLow = ''; }).catch(() => {});
    try {
      context(); dest = ctx.createMediaStreamDestination(); mix = ctx.createDynamicsCompressor(); mix.threshold.value = -6; mix.knee.value = 0; mix.ratio.value = 20; mix.attack.value = 0.003; mix.release.value = 0.15; mix.connect(dest);   /* 限制突然的大音量 */
      if (gRoute) gRoute.connect(mix);
      if (!audioOnly || S.pc) {
        try {
          for (;;) {                                                   /* 沒收到電腦聲音就先攔下來，避免錄完才發現 */
            disp = await navigator.mediaDevices.getDisplayMedia(options()); if (!S.pc || disp.getAudioTracks().length) break;
            const only = audioOnly && choice() === 'none', go = await ask(noAudio(disp), '重新選擇', only ? '取消錄影' : '不錄電腦聲音，繼續');
            const gone = disp.getVideoTracks()[0]?.readyState !== 'live'; if (go === false && !only && !gone) break;
            disp.getTracks().forEach((t) => t.stop()); disp = null; if (!go) throw { name: 'NotAllowedError' };
          }
        }
        catch (e) { teardown(); return say(e.name === 'NotAllowedError' ? '已取消，沒有開始錄影。' : '無法擷取畫面，請換一個範圍再試。', e.name === 'NotAllowedError' ? '' : 'e'); }
        const a = disp.getAudioTracks()[0];
        if (a) { gPc = ctx.createGain(); gPc.gain.value = S.pcVol / 100; ctx.createMediaStreamSource(new MediaStream([a])).connect(gPc); gPc.connect(mix); pcAn = analyser(gPc); route(); levels(); }
        else if (S.pc) warn = '這次不會錄到電腦聲音。';
        if (audioOnly && !a && choice() === 'none') { teardown(); return say('沒有聲音可以錄，請打開「分享時包含系統音訊」。', 'e'); }
        disp.getVideoTracks()[0].onended = () => stop('已停止分享，錄影結束。');
        if (S.src === 'area') {
          let bad = false; const p = await pickArea(disp.getVideoTracks()[0]).catch((e) => { console.warn('area', e.message); bad = true; return null; });
          if (!p) { teardown(); return say(bad ? '無法取得螢幕畫面，請再試一次。' : '已取消，沒有開始錄影。', bad ? 'e' : ''); } area = p;
        }
      }
      if (choice() !== 'none' && !mic) { try { await openMic(); } catch (e) { closeMic(); warn += (MICERR[e.name] || '無法使用麥克風。') + '這次不會錄到麥克風。'; if (audioOnly && !gPc) { teardown(); return say(MICERR[e.name] || '無法使用麥克風。', 'e'); } } }
      else if (!mic && S.mic !== 'none') warn += phone.sel ? '手機還沒開始收音，這次先不錄麥克風。' : '這台電腦沒有麥克風，只錄畫面和電腦聲音。';
      if (!audioOnly && S.cam) { try { if (!cams.length) throw { name: 'NotFoundError' }; await openCam(); } catch (e) { warn += (CAMERR[e.name] || '無法使用攝影機') + '，只錄螢幕畫面。'; } }
      await ctx.resume();
      if (S.src === 'tab') { openPanel(false); scrollTo(0, 0); await new Promise((r) => setTimeout(r, 300)); await crop(); await new Promise((r) => setTimeout(r, 300)); }   /* 面板會把投影區擠小，錄這個分頁時先收合 */
      if (S.count) { set('count'); heard = 0; quiet = null; for (countT = 3; countT > 0; countT--) { ui(); if (countT === 1 && mic && !heard) sayQuiet('倒數時麥克風沒有聲音，' + MICQ); if (await new Promise((r) => { countStop = () => r(true); setTimeout(() => r(false), 1000); })) { teardown(); quiet = null; return say('已取消，沒有開始錄影。'); } } }
      if (!disp && !audioOnly) return;                              /* 倒數時已停止分享 */
      stream = new MediaStream([...(audioOnly ? [] : [fixed(disp.getVideoTracks()[0])]), ...dest.stream.getAudioTracks()]);
      acc = 0; restarts = 0; const mute = S.count && mic && !heard; heard = pcHeard = Date.now(); warned = pcWarned = pcEver = false; await begin(audioOnly);
      if (!audioOnly) { $('rPrev').srcObject = new MediaStream(stream.getVideoTracks()); $('rPrev').play().catch(() => {}); }
      warn += spaceLow; if (mute && mic && !warned && heard <= pcHeard) sayQuiet('倒數時麥克風沒有聲音，' + MICQ, warn); else { quiet = null; say(warn, warn ? 'e' : ''); }
    } catch (e) { console.warn('rec', e.name, e.message); teardown(); say('無法開始錄影，請再試一次。', 'e'); }
  }
  async function begin(audioOnly) {
    const mime = audioOnly ? pick(A) : await pickVideo(area ? outSize(area) : disp.getVideoTracks()[0].getSettings()), f = cur = await newFile(mime), m = mr = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: RATE[S.q], audioBitsPerSecond: 128000, videoKeyFrameIntervalDuration: SLICE });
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
  /* 沒錄到電腦聲音時，在清單註明 */
  const pcNote = () => !S.pc ? '' : !gPc ? '沒有錄到電腦聲音' : !pcEver ? '電腦聲音全程沒有訊號' : '';
  async function finishFile(f, note = '') { await f.q; f.release?.(); if (f.n) return result(f.id, f.dir, f.mime, f.size, [note, pcNote()].filter(Boolean).join('，')); await drop(f.id); return null; }
  async function stop(msg = '', c = '') {
    if (state === 'count' || state === 'pick') { countStop?.(); return; }
    if (state !== 'rec' && state !== 'pause') return;
    acc = seconds() * 1000; set('save'); const m = mr, f = cur; mr = null;
    if (m && m.state !== 'inactive') await new Promise((r) => { m.onstop = r; m.onerror = r; m.stop(); });
    const lack = pcNote(); if (lack && !msg) msg = '錄影完成，但' + lack + '。';
    const auto = m ? await finishFile(f) : null; teardown(); openPanel(true); if (!m) return say(msg || '錄影已停止，請查看下方的清單。', c); await settle(auto, msg, c);
  }
  function teardown() {
    closeMic(); preview = false; closeCam(); pcAn = null; tickOut = null; mix = null; disp?.getTracks().forEach((t) => { t.onended = null; t.stop(); }); disp = null; stream?.getVideoTracks().forEach((t) => t.stop()); stream = null; gPc = null; mr = null; cur = null; countStop = null; quiet = null;
    ctx?.suspend().catch(() => {}); dest = null; $('rPrev').srcObject = null; if (!phone.on) phone.sel = false; set('idle'); devices(); if (S.src === 'tab') openPanel(true);
  }
  function pause() {
    if (!mr) return;
    if (state === 'rec') { acc = seconds() * 1000; mr.pause(); set('pause'); } else if (state === 'pause') { mr.resume(); t0 = heard = pcHeard = Date.now(); set('rec'); }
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
    stayAwake();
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
    $('rHint').hidden = busy || !S.pc; $('rHint').textContent = { tab: 'Chrome 詢問時，請保留分享視窗的音訊開關開啟，才會錄到電腦聲音。', window: '單一視窗通常錄不到聲音。需要電腦聲音時，請改選「全螢幕」。', area: '接下來請點選螢幕，並打開「分享時包含系統音訊」，再到截圖上選範圍。' }[S.src] || '接下來請點選要錄的螢幕，並打開「分享時包含系統音訊」，才會錄到電腦聲音。';
    $('rPrevBox').hidden = !on || S.src === 'audio';
    $('rTest').textContent = testing ? '停止測試' : '測試麥克風'; for (const id of ['rTest', 'rTry', 'rTone', 'rPcT']) $(id).disabled = busy; $('rTry').disabled ||= !mics.length && !phone.on;
    $('rMicU').textContent = mic ? '使用中：' + mic.label : ''; $('rCamP').textContent = preview ? '關閉預覽' : '預覽攝影機'; $('rCamP').disabled = busy || !cams.length; $('rCamBox').hidden = !cam || !(preview || busy); $('rCamV').classList.toggle('mir', S.mirror); $('rPip').className = 'pip ' + S.camPos + ' ' + S.camSize + (S.camShape === 'c' ? ' c' : ''); $('rPip').hidden = !S.cam; const xy = S.camPos === 'xy' ? S.camXY : null; $('rPip').style.cssText = xy ? `left:${xy.x * 100}%;top:${xy.y * 100}%;transform:translate(${-xy.x * 100}%,${-xy.y * 100}%)` : '';
  }
  const seg = (id, key, fn) => { const e = $(id), show = () => { for (const b of e.children) { const on = b.dataset.v === String(S[key]); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); } }; e.onclick = (x) => { const v = x.target.dataset?.v; if (!v) return; S[key] = v; saveCfg(); show(); fn?.(); }; show(); return show; };
  const chk = (id, key, fn) => { $(id).checked = S[key]; $(id).onchange = () => { S[key] = $(id).checked; saveCfg(); fn?.(); }; };
  const vol = (id, key, g) => { const show = () => { $(id + 'N').textContent = S[key] + '%'; }; $(id).value = S[key]; show(); $(id).oninput = () => { S[key] = +$(id).value; show(); const n = g(); if (n) n.gain.value = S[key] / 100; }; $(id).onchange = saveCfg; };
  function init() {
    try { const s = JSON.parse(localStorage.getItem(KEY) || '{}'); if (typeof s.mic === 'boolean') s.mic = s.mic ? s.micId || 'auto' : 'none'; for (const k in DEF) if (typeof s[k] === typeof DEF[k]) S[k] = s[k]; } catch {}
    if (!['tab', 'window', 'screen', 'area', 'audio'].includes(S.src)) S.src = 'tab'; if (S.area && !['x', 'y', 'w', 'h', 'W', 'H'].every((k) => Number.isInteger(S.area[k]))) S.area = null; if (!RATE[S.q]) S.q = 'm'; if (!['15', '30', '60'].includes(S.fps)) S.fps = '30'; if (!['0', '1080', '720'].includes(S.res)) S.res = '1080'; if (!['c', 's'].includes(S.camShape)) S.camShape = 'c'; if (!['s', 'm', 'l'].includes(S.camSize)) S.camSize = 'm'; if (S.camPos !== 'xy' || ![S.camXY?.x, S.camXY?.y].every((n) => n >= 0 && n <= 1)) { S.camXY = null; if (!['br', 'bl', 'tr', 'tl'].includes(S.camPos)) S.camPos = 'br'; }
    seg('rSrc', 'src', ui); seg('rFps', 'fps'); seg('rQ', 'q'); seg('rRes', 'res');
    chk('rPc', 'pc', ui); chk('rNoise', 'noise'); chk('rCount', 'count'); chk('rCur', 'cursor'); chk('rMir', 'mirror', ui);
    seg('rShape', 'camShape', ui); seg('rSize', 'camSize', ui); posUi = seg('rPos', 'camPos', ui);
    const inner = () => { const e = document.querySelector('.scr'), b = e.getBoundingClientRect(); return { l: b.left + e.clientLeft, t: b.top + e.clientTop, w: e.clientWidth, h: e.clientHeight }; };
    dragCam($('rPip'), inner);
    /* 錄影預覽可能有黑邊，換算成影片實際顯示的範圍 */
    dragCam($('rPrev'), () => { const v = $('rPrev'), b = v.getBoundingClientRect(), W = v.videoWidth, H = v.videoHeight; if (!W || !b.width) return null; const k = Math.min(b.width / W, b.height / H); return { l: b.left + (b.width - W * k) / 2, t: b.top + (b.height - H * k) / 2, w: W * k, h: H * k }; });
    $('rPip').onkeydown = (e) => { const m = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!m) return; e.preventDefault(); const r = inner(), n = r.h * (e.shiftKey ? .01 : .04), [x, y] = camAt(r.w, r.h); camTo(x + m[0] * n, y + m[1] * n, r.w, r.h, false); saveCfg(); };
    chk('rCam', 'cam', async () => { if (!S.cam) { preview = false; closeCam(); return ui(); } if ((state === 'rec' || state === 'pause') && S.src !== 'audio') { try { await openCam(); if (active()) { if (cam) cam.tick = tickOut; } else closeCam(); } catch (e) { say((CAMERR[e.name] || '無法使用攝影機') + '，錄影仍在繼續。', 'e'); } } ui(); });
    $('rCamId').onchange = async () => { S.camId = $('rCamId').value; saveCfg(); if (!cam) return; const t = cam.tick; closeCam(); try { await openCam(); if (cam) cam.tick = t; } catch (e) { say((CAMERR[e.name] || '無法使用攝影機') + '，請換一台再試。', 'e'); } ui(); };
    $('rCamP').onclick = togglePreview; $('rTest').onclick = testMic; $('rTry').onclick = tryMic; $('rTone').onclick = playTone; $('rPcT').onclick = testPc;
    $('rSpk').onchange = async () => { if (!$('rSpk').checked) return speaker(false); $('rSpk').checked = false; if (await ask('手機聲音從喇叭播出時，手機離喇叭太近會產生尖叫聲。請先把音量調低，並讓手機遠離喇叭。要開啟嗎？', '開啟')) speaker(true); };
    navigator.mediaDevices?.addEventListener('devicechange', devices);
    vol('rMicVol', 'micVol', () => gMic); vol('rPcVol', 'pcVol', () => gPc);
    $('rMicId').onchange = async () => {                             /* 換來源時，前一個先關閉 */
      const v = $('rMicId').value, using = active() || testing;
      if (v === 'phone') { phone.sel = true; closeMic(); if (phone.on) { if (using) await useMic(); } else { if (testing) endTest(); say('請在手機的「麥克風」按「開始收音」。'); } return devices(); }
      const from = phone.sel; phone.sel = false; if (from) { phone.on = false; window.dispatchEvent(new Event('sc-mic-off')); } S.mic = v; saveCfg();
      if (using) { if (choice() === 'none') { closeMic(); endTest(); } else if (!(await useMic())) endTest(); } devices();
    };
    $('bRec').onclick = () => { openPanel($('rPanel').hidden); if (!$('rPanel').hidden) askDir(); }; $('rDirB').onclick = chooseDir; $('rDirX').onclick = clearDir;
    dirUi(); idb((s) => s.get('dir')).then((d) => { if (d) { dir = d; dirUi(); } }).catch(() => {}); $('rClose').onclick = () => { endTest(); if (preview) togglePreview(); openPanel(false); };
    $('rGo').onclick = () => state === 'idle' ? start() : stop(); $('rPause').onclick = $('hPause').onclick = pause; $('hStop').onclick = () => stop(); $('rShot').onclick = shot;
    document.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || !['F2', 'F3', 'F6'].includes(e.key)) return; e.preventDefault(); if (e.repeat) return;
      if (e.key === 'F2') { if (state === 'idle') { openPanel(true); start(); } else stop(); } else if (e.key === 'F3') pause(); else shot();
    });
    document.addEventListener('fullscreenchange', () => { if (S.src === 'tab' && active()) crop(); });
    document.addEventListener('visibilitychange', stayAwake);
    let mv = 0; $('stage').addEventListener('mousemove', () => { $('stage').classList.add('mv'); clearTimeout(mv); mv = setTimeout(() => $('stage').classList.remove('mv'), 2000); });
    window.addEventListener('beforeunload', (e) => { if (active() || unsaved) e.preventDefault(); });
    setInterval(() => { if (state === 'rec') ui(); }, 500); devices().then(() => { ready = true; }); ui(); recover().then(() => setTimeout(recover, 3000));   /* 剛重新整理時前一頁可能還沒完全關閉，稍後再找一次 */
  }
  init();
  return { get on() { return state === 'rec' || state === 'pause'; }, phoneAsk, phoneOn, phoneOff, phoneStream, ask, usb, devices };
})();
