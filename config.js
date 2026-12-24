/* ============================================================
   KONFIGURASI APLIKASI — hanya file ini yang perlu Anda ubah.
   Jangan taruh sandi / kunci rahasia di sini (file ini publik).
   ============================================================ */
window.APP_CONFIG = {
  IS_PREVIEW: false,          // true = mode uji lokal (data demo, tanpa server)
  GAS_API_URL: "https://script.google.com/macros/s/AKfycbz4RgrtJZCElMTe7MqQ4Qg_FfHxgeKjALhS-yqE4ZB79UeSo62LwRSIrQW7Mq82d2I/exec",             // URL Web App Google Apps Script (berakhiran /exec)
  OWNER_WHATSAPP: "6281317251051",                                  // nomor WhatsApp Owner, format 62xxxxxxxxxx
  GOOGLE_OAUTH_CLIENT_ID: "",                              // opsional: OAuth Client ID Google Cloud
  DISABLE_SW: false                                        // true = matikan cache offline (service worker)
};
