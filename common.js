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
/* 共用：加解密、配對服務連線、ICE。extension 與 phone-web 兩份必須完全相同 */
const VERSION = '20261227_v7';
const SC = (() => {
  const enc = new TextEncoder(), dec = new TextDecoder();
  const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const chunked = (buf) => { const a = new Uint8Array(buf); let s = ''; for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode(...a.subarray(i, i + 8192)); return btoa(s); };
  const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  const rand = (n) => b64u(crypto.getRandomValues(new Uint8Array(n)));
  const randId = () => 'sc' + Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('') + 'z';

  /* 驗證資料用 QR code 裡的一次性金鑰加密，並綁定連線指紋，配對服務無法冒充任一端 */
  const imp = (k) => crypto.subtle.importKey('raw', unb64(k), 'AES-GCM', false, ['encrypt', 'decrypt']);
  async function seal(key, aad, obj) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const c = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(aad) }, await imp(key), enc.encode(JSON.stringify(obj)));
    return { iv: b64u(iv), c: chunked(c) };
  }
  async function open(key, aad, box) {
    const p = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(box.iv), additionalData: enc.encode(aad) }, await imp(key), unb64(box.c));
    return JSON.parse(dec.decode(p));
  }

  /* 從 SDP 取出 DTLS 指紋，用來確認連到的就是對方 */
  const finger = (sdp) => [...String(sdp).matchAll(/^a=fingerprint:(\S+ \S+)\s*$/gm)].map((m) => m[1].toLowerCase()).filter((x, i, a) => a.indexOf(x) === i).sort().join('|');

  /* 配對服務（PeerServer 協定）。只轉送配對訊息，不傳影音。
     公用服務只接受 PeerJS 標準格式：payload 必須含真正的 SDP，自訂資料只能放 metadata */
  class Signal {
    constructor(id) { this.id = id; this.token = rand(9); this.onmessage = () => {}; this.onstate = () => {}; this.closed = false; this.retry = 0; }
    connect() {
      return new Promise((ok, no) => {
        if (this.closed) return no(new Error('closed'));
        const q = new URLSearchParams({ key: SC_CONFIG.SIGNAL_KEY, id: this.id, token: this.token, version: '1.5.5' });
        const ws = this.ws = new WebSocket(SC_CONFIG.SIGNAL_URL + '?' + q);
        const to = setTimeout(() => { ws.close(); no(new Error('timeout')); }, 10000);
        ws.onmessage = (e) => {
          let m; try { m = JSON.parse(e.data); } catch { return; }
          if (m.type === 'OPEN') {
            clearTimeout(to); this.retry = 0; clearInterval(this.hb);
            this.hb = setInterval(() => this.raw({ type: 'HEARTBEAT' }), 5000);
            this.onstate(true); ok();
          } else if (m.type === 'ERROR' || m.type === 'ID-TAKEN' || m.type === 'INVALID-KEY') { clearTimeout(to); no(new Error(m.type)); ws.close(); }
          else this.onmessage(m);
        };
        ws.onclose = () => {
          clearTimeout(to); clearInterval(this.hb); no(new Error('closed'));
          if (this.closed || this.ws !== ws) return;
          this.onstate(false);
          setTimeout(() => this.connect().catch(() => {}), Math.min(30000, 1000 * 2 ** this.retry++));
        };
      });
    }
    raw(o) { if (this.ws && this.ws.readyState === 1) { this.ws.send(JSON.stringify(o)); return true; } return false; }
    send(type, dst, payload) { return this.raw({ type, dst, payload }); }
    close() { this.closed = true; clearInterval(this.hb); if (this.ws) this.ws.close(); }
  }

  const offerOf = (pc, id, metadata) => ({ sdp: { type: 'offer', sdp: pc.localDescription.sdp }, type: 'data', connectionId: id, metadata, label: id, reliable: true, serialization: 'raw' });
  const answerOf = (pc, id) => ({ sdp: { type: 'answer', sdp: pc.localDescription.sdp }, type: 'data', connectionId: id });

  const waitIce = (pc, ms = 3000) => new Promise((r) => {
    if (pc.iceGatheringState === 'complete') return r();
    const t = setTimeout(r, ms);
    pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); r(); } });
  });
  const newPc = () => new RTCPeerConnection({ iceServers: SC_CONFIG.ICE_SERVERS });

  /* 網址只接受 http／https，不接受夾帶帳號密碼的網址 */
  function cleanUrl(s) {
    s = String(s || '').trim();
    if (!s || s.length > 2048) return null;
    if (!/^[a-z][a-z0-9+.-]*:/i.test(s) || /^[^/:]+\.[^/:]+:\d+/.test(s)) s = 'https://' + s;
    try {
      const u = new URL(s);
      if (!/^https?:$/.test(u.protocol) || u.username || u.password || !(u.hostname.includes('.') || u.hostname === 'localhost' || u.hostname.startsWith('['))) return null;
      return u.href;
    } catch { return null; }
  }
  const size = (n) => n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
  const clock = (s) => { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

  /* 三段字級，記在各自瀏覽器 */
  function fontSeg(el) {
    let cur = 'm'; try { cur = localStorage.getItem('sc-fs') || 'm'; } catch {}
    const set = (v) => { document.documentElement.dataset.fs = v; try { localStorage.setItem('sc-fs', v); } catch {} for (const b of el.children) { b.classList.toggle('on', b.dataset.v === v); b.setAttribute('aria-pressed', b.dataset.v === v); } };
    for (const [v, t] of [['s', '小'], ['m', '標準'], ['l', '大']]) { const b = document.createElement('button'); b.type = 'button'; b.className = 'segb'; b.dataset.v = v; b.textContent = t; b.onclick = () => set(v); el.append(b); }
    set(cur);
  }
  return { rand, randId, seal, open, finger, offerOf, answerOf, Signal, waitIce, newPc, cleanUrl, size, clock, fontSeg };
})();
