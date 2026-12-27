/** 版本紀錄 掃碼投影 
 * 版本：20261227_v2
 *
 * ── 近 5 版更新概要 ──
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
/* 連線設定：extension 與 phone-web 兩份必須完全相同 */
const SC_CONFIG = {
  SIGNAL_URL: 'wss://0.peerjs.com/peerjs',
  SIGNAL_KEY: 'peerjs',
  /* 只用 STUN 找出彼此位址；刻意不設定 TURN，內容不會經過中繼伺服器 */
  ICE_SERVERS: [{ urls: 'stun:stun.l.google.com:19302' }],
  QR_MINUTES: 5,
  ASK_SECONDS: 60,
  CONNECT_SECONDS: 20,
  MAX_PHOTO: 30 * 1024 * 1024,
  MAX_VIDEO: 1024 * 1024 * 1024
};
