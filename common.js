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
/* 共用：加解密、配對服務連線、ICE。extension 與 phone-web 兩份必須完全相同 */
const VERSION = '20261228_v2';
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
          this.onstate(false); clearTimeout(this.rt);
          this.rt = setTimeout(() => this.connect().catch(() => {}), Math.min(30000, 1000 * 2 ** this.retry++));
        };
      });
    }
    raw(o) { if (this.ws && this.ws.readyState === 1) { this.ws.send(JSON.stringify(o)); return true; } return false; }
    send(type, dst, payload) { return this.raw({ type, dst, payload }); }
    /* 網路恢復或電腦睡醒時立刻重連；force 用在連線看似還在、其實已失效 */
    kick(force) { if (this.closed || (!force && this.ws && this.ws.readyState < 2)) return; clearTimeout(this.rt); this.retry = 0; const o = this.ws; this.ws = null; clearInterval(this.hb); if (o && o.readyState < 2) o.close(); this.onstate(false); this.connect().catch(() => {}); }
    close() { this.closed = true; clearInterval(this.hb); clearTimeout(this.rt); if (this.ws) this.ws.close(); }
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
