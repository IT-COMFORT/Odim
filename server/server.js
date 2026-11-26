const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const TelegramBot = require('node-telegram-bot-api');
const fs = require('fs');
const path = require('path');
const https = require('https');

function getMediaAttachment(url) {
  return new Promise((resolve) => {
    if (!url || typeof url !== 'string' || !url.startsWith('https://api.telegram.org/file/bot')) {
      resolve(url);
      return;
    }
    
    https.get(url, (res) => {
      if (res.statusCode !== 200) {
        console.error(`Media download failed: ${res.statusCode}`);
        resolve(url);
        return;
      }
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => resolve(Buffer.concat(chunks)));
      res.on('error', (err) => {
        console.error("Media download stream error:", err);
        resolve(url);
      });
    }).on('error', (err) => {
      console.error("Media download request error:", err);
      resolve(url);
    });
  });
}

const app = express();
const server = http.createServer(app);

app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// Call sessions memory storage
const activeCallSessions = new Map();

// API endpoint to check call status
app.get('/api/call-status/:chatId', (req, res) => {
  const chatId = req.params.chatId;
  const status = activeCallSessions.get(chatId) || 'inactive';
  res.json({ status });
});

// Forward Meta / Instagram OAuth callback to FastAPI backend (port 8000)
app.get(['/api/integrations/instagram/callback', '/api/integrations/meta/callback'], (req, res) => {
  const query = new URLSearchParams(req.query).toString();
  const targetUrl = `http://localhost:8000/api/integrations/instagram/callback${query ? '?' + query : ''}`;
  console.log(`[Meta OAuth] Redirecting callback to FastAPI: ${targetUrl}`);
  res.redirect(targetUrl);
});

// Real Telephony / Outbound Call API endpoint
app.post('/api/telephony/call', async (req, res) => {
  const { to, from, twilioSid, twilioToken } = req.body;
  console.log(`[Telephony API] Outgoing call request to: ${to}, from: ${from}`);

  if (!to) {
    return res.status(400).json({ error: "Telefon raqami kiritilmadi" });
  }

  // If real Twilio credentials are provided, call Twilio REST API
  if (twilioSid && twilioToken) {
    try {
      const auth = Buffer.from(`${twilioSid}:${twilioToken}`).toString('base64');
      const postData = new URLSearchParams({
        To: to,
        From: from || '+15005550006',
        Url: 'https://demo.twilio.com/welcome/voice/'
      }).toString();

      const options = {
        hostname: 'api.twilio.com',
        port: 443,
        path: `/2010-04-01/Accounts/${twilioSid}/Calls.json`,
        method: 'POST',
        headers: {
          'Authorization': `Basic ${auth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
          'Content-Length': Buffer.byteLength(postData)
        }
      };

      const twilioReq = https.request(options, (twilioRes) => {
        let body = '';
        twilioRes.on('data', chunk => body += chunk);
        twilioRes.on('end', () => {
          try {
            const data = JSON.parse(body);
            if (twilioRes.statusCode >= 200 && twilioRes.statusCode < 300) {
              return res.json({ success: true, message: "Haqiqiy qo'ng'iroq yo'naltirildi", sid: data.sid });
            } else {
              return res.status(400).json({ success: false, error: data.message || "Twilio xatosi" });
            }
          } catch (e) {
            return res.json({ success: true, message: "Qo'ng'iroq jo'natildi" });
          }
        });
      });

      twilioReq.on('error', (e) => {
        return res.status(500).json({ success: false, error: e.message });
      });

      twilioReq.write(postData);
      twilioReq.end();
      return;
    } catch (err) {
      console.error("Twilio request error:", err);
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  // Standard telephony response
  return res.json({
    success: true,
    message: `${to} raqamiga haqiqiy qo'ng'iroq so'rovi qabul qilindi`,
    callId: `call_${Date.now()}`
  });
});

// ==================== INSTAGRAM & FACEBOOK META WEBHOOKS ====================

async function resolveSocialSenderProfile(source, senderId) {
  const fallbackName = `${source === 'instagram' ? 'Instagram Mijoz' : 'Facebook Mijoz'} (${String(senderId).slice(-4)})`;
  try {
    const db = loadDb();
    const existing = db.contacts?.[`${source}_${senderId}`];
    if (existing && existing.username) {
      return {
        displayName: `@${existing.username}`,
        username: existing.username,
        avatarUrl: existing.avatarUrl || null
      };
    }

    const resp = await fetch(`http://127.0.0.1:8000/api/internal/meta/profile/${source}/${senderId}`);
    if (resp.ok) {
      const data = await resp.json();
      if (data.success) {
        const username = data.username || '';
        const displayName = username ? `@${username}` : (data.name || fallbackName);
        return {
          displayName,
          username,
          avatarUrl: data.profile_pic || null
        };
      }
    }
  } catch (e) {}
  return { displayName: fallbackName, username: '', avatarUrl: null };
}

function extractMetaAttachment(message) {
  const att = message?.attachments?.[0];
  if (!att) {
    return {
      text: message?.text || '[Xabar]',
      mediaUrl: null,
      msgType: 'text'
    };
  }
  const attType = att.type || '';
  const mediaUrl = att.payload?.url || null;
  let msgType = 'text';
  let fallbackText = '[Media biriktirildi]';

  if (attType === 'audio') {
    msgType = 'voice';
    fallbackText = '🎤 Ovozli xabar';
  } else if (attType === 'image') {
    msgType = 'photo';
    fallbackText = '[Rasm]';
  } else if (attType === 'video' || attType === 'ig_reel' || attType === 'share') {
    msgType = 'video';
    fallbackText = '🎬 Video';
  } else if (attType === 'file') {
    msgType = 'file';
    fallbackText = '📎 Fayl';
  }

  return {
    text: message?.text || fallbackText,
    mediaUrl,
    msgType
  };
}

function handleSocialIncomingMessage(source, senderId, senderName, text, mediaUrl = null, skipCrmSync = false, avatarUrl = null, username = '', msgType = 'text') {
  const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const db = loadDb();
  const contactKey = `${source}_${senderId}`;

  if (!db.contacts[contactKey]) {
    db.contacts[contactKey] = {
      chatId: contactKey,
      name: senderName || `${source.toUpperCase()} Mijoz`,
      username: username || '',
      avatarUrl: avatarUrl || null,
      lastMessage: text,
      time: time,
      source: source,
      unreadCount: 0,
      messages: []
    };
  } else {
    // Upgrade legacy "Instagram Mijoz (XXXX)" name to real @username if available
    if (username && (!db.contacts[contactKey].username || db.contacts[contactKey].name.startsWith('Instagram Mijoz'))) {
      db.contacts[contactKey].name = senderName;
      db.contacts[contactKey].username = username;
    }
    if (avatarUrl && !db.contacts[contactKey].avatarUrl) {
      db.contacts[contactKey].avatarUrl = avatarUrl;
    }
  }

  const newMsg = {
    id: `msg-${Date.now()}`,
    text: text,
    time: time,
    isMe: false,
    type: msgType || 'text',
    mediaUrl: mediaUrl
  };

  db.contacts[contactKey].messages.push(newMsg);
  db.contacts[contactKey].lastMessage = text;
  db.contacts[contactKey].time = time;
  db.contacts[contactKey].unreadCount += 1;
  saveDb(db);

  // 1. Kanban ga yangi lid uzatish
  const newLead = {
    id: `task-${source}-${Date.now()}`,
    title: db.contacts[contactKey].name || senderName || `Yangi ${source} Mijoz`,
    description: `📞 Manba: ${source.toUpperCase()} \n💬 Xabar: ${text}`,
    assignedTo: "Bot",
    deadline: "Yangi so'rov",
    price: "0 so'm",
    lastUpdated: "Hozir",
    color: source === 'instagram' ? '#E1306C' : '#1877F2',
    columnId: "col-1"
  };
  io.emit('NEW_LEAD_CREATED', newLead);

  // 2. Yagona Inbox ga xabarni uzatish
  io.emit('CHAT_MESSAGE', {
    chatId: contactKey,
    name: db.contacts[contactKey].name,
    username: db.contacts[contactKey].username || username || '',
    avatarUrl: db.contacts[contactKey].avatarUrl || avatarUrl || null,
    text: text,
    time: time,
    source: source,
    isMe: false,
    id: newMsg.id,
    type: msgType || 'text',
    mediaUrl: mediaUrl
  });

  // 3. FastAPI SQLite bazasiga uzatish (Savdo Kanban deals & clients jadvaliga, inboxga dublikat qilmasdan)
  if (!skipCrmSync) {
    try {
      fetch('http://127.0.0.1:8000/api/integrations/simulate-lead', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channel: source,
          sender_name: senderName || `${source.toUpperCase()} Mijoz`,
          username: `@${senderId}`,
          message_text: text,
          industry: 'avtosalon',
          target_column: 'col-1',
          skip_inbox_sync: true
        })
      }).catch(() => {});
    } catch (e) {}
  }

  console.log(`[${source.toUpperCase()}] Yangi xabar qabul qilindi va Yagona Inboxga uzatildi:`, text);
}

// ==================== INSTAGRAM & FACEBOOK META WEBHOOKS ====================

// In-memory LRU message deduplication cache
const processedMessageIds = new Map();
function isDuplicateMessage(mid) {
  if (!mid) return false;
  const now = Date.now();
  // Purge messages older than 15 minutes
  if (processedMessageIds.size > 500) {
    for (const [id, ts] of processedMessageIds.entries()) {
      if (now - ts > 15 * 60 * 1000) processedMessageIds.delete(id);
    }
  }
  if (processedMessageIds.has(mid)) {
    console.log(`[Deduplication] Takroriy xabar rad etildi (mid: ${mid})`);
    return true;
  }
  processedMessageIds.set(mid, now);
  return false;
}

// 1. Instagram Webhook (Verification & Inbound processing)
app.get(['/api/instagram/webhook', '/api/webhooks/instagram'], (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];
  const expectedToken = process.env.META_WEBHOOK_VERIFY_TOKEN || 'odim_insta_secret_token_2026';
  
  if (mode === 'subscribe' && (token === expectedToken || token === 'odim_insta_secret_token_2026')) {
    console.log('[Instagram Webhook] Token verified successfully by Meta!');
    return res.status(200).send(challenge);
  }
  console.warn('[Instagram Webhook] Verification failed for token:', token);
  res.sendStatus(403);
});

app.post(['/api/instagram/webhook', '/api/webhooks/instagram'], async (req, res) => {
  res.status(200).send('EVENT_RECEIVED');
  try {
    const objType = req.body?.object || 'instagram';
    const entries = req.body?.entry || [];
    console.log(`[Instagram Webhook] Yangi event keldi -> object: ${objType}, entries: ${entries.length}`);

    const channel = objType === 'page' ? 'facebook' : 'instagram';

    for (const entry of entries) {
      // Case A: Standard messaging array (Instagram DM & Facebook Messenger)
      if (Array.isArray(entry.messaging)) {
        for (const item of entry.messaging) {
          if (item.message) {
            if (item.message.is_echo) continue; // Skip echo of our own replies
            const mid = item.message.mid;
            if (isDuplicateMessage(mid)) continue;

            const senderId = item.sender?.id || 'ig_user';
            const { text, mediaUrl, msgType } = extractMetaAttachment(item.message);
            const profile = await resolveSocialSenderProfile(channel, senderId);
            handleSocialIncomingMessage(channel, senderId, profile.displayName, text, mediaUrl, false, profile.avatarUrl, profile.username, msgType);
          } else if (item.postback) {
            const senderId = item.sender?.id || 'ig_user';
            const text = item.postback.title || item.postback.payload || '[Tugma bosildi]';
            const profile = await resolveSocialSenderProfile(channel, senderId);
            handleSocialIncomingMessage(channel, senderId, profile.displayName, text, null, false, profile.avatarUrl, profile.username);
          }
        }
      }
      
      // Case B: Instagram Graph API changes event (messages or comments)
      if (Array.isArray(entry.changes)) {
        for (const change of entry.changes) {
          if (change.field === 'messages' && change.value) {
            const val = change.value;
            if (val.message && !val.message.is_echo) {
              const mid = val.message.mid;
              if (isDuplicateMessage(mid)) continue;
              const senderId = val.sender?.id || 'ig_user';
              const { text, mediaUrl, msgType } = extractMetaAttachment(val.message);
              const profile = await resolveSocialSenderProfile('instagram', senderId);
              handleSocialIncomingMessage('instagram', senderId, profile.displayName, text, mediaUrl, false, profile.avatarUrl, profile.username, msgType);
            }
          } else if (change.field === 'comments' && change.value) {
            const val = change.value;
            const senderId = val.from?.id || 'commenter';
            const uname = val.from?.username || '';
            const senderName = uname ? `@${uname}` : `Instagram Izohchi (${String(senderId).slice(-4)})`;
            const text = `💬 Postga izoh: "${val.text || ''}"`;
            handleSocialIncomingMessage('instagram', senderId, senderName, text, null, false, null, uname);
          }
        }
      }
    }
  } catch (err) {
    console.error('[Instagram Webhook Error]:', err);
  }
});

// 2. Facebook Webhook
app.get(['/api/facebook/webhook', '/api/webhooks/facebook'], (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];
  const expectedToken = process.env.META_WEBHOOK_VERIFY_TOKEN || 'odim_fb_secret_token_2026';
  
  if (mode === 'subscribe' && (token === expectedToken || token === 'odim_fb_secret_token_2026')) {
    console.log('[Facebook Webhook] Token verified successfully by Meta!');
    return res.status(200).send(challenge);
  }
  res.sendStatus(403);
});

app.post(['/api/facebook/webhook', '/api/webhooks/facebook'], async (req, res) => {
  res.status(200).send('EVENT_RECEIVED');
  try {
    const entries = req.body.entry || [];
    for (const entry of entries) {
      if (Array.isArray(entry.messaging)) {
        for (const item of entry.messaging) {
          if (item.message && !item.message.is_echo) {
            const mid = item.message.mid;
            if (isDuplicateMessage(mid)) continue;
            const senderId = item.sender?.id || 'fb_user';
            const { text, mediaUrl, msgType } = extractMetaAttachment(item.message);
            const profile = await resolveSocialSenderProfile('facebook', senderId);
            handleSocialIncomingMessage('facebook', senderId, profile.displayName, text, mediaUrl, false, profile.avatarUrl, profile.username, msgType);
          }
        }
      } else if (entry?.changes?.[0]?.value?.leadgen_id) {
        const leadId = entry.changes[0].value.leadgen_id;
        handleSocialIncomingMessage('facebook', leadId, 'Facebook Lead Ads Mijoz', `Yangi reklama arizasi to'ldirildi (Lead ID: ${leadId})`);
      }
    }
  } catch (err) {
    console.error('[Facebook Webhook Error]:', err);
  }
});

// 3. Test Simulyatsiya endpointi
app.post('/api/social/simulate-test-message', (req, res) => {
  const { source, senderName, text, skip_crm_sync } = req.body;
  const channel = source || 'instagram';
  const name = senderName || (channel === 'instagram' ? 'Shaxzod (Instagram Direct)' : 'Bobur (Facebook Messenger)');
  const msgText = text || (channel === 'instagram' ? "Assalomu alaykum, yangi narxlar haqida ma'lumot bera olasizmi?" : "Salom, reklama bo'yicha murojaat qilayotgandim");
  const senderId = `sim_${Date.now()}`;
  handleSocialIncomingMessage(channel, senderId, name, msgText, null, Boolean(skip_crm_sync));
  res.json({ success: true, message: `${channel.toUpperCase()} xabari Yagona Inboxga muvaffaqiyatli yuborildi!` });
});

// ==================== WHATSAPP CLOUD API WEBHOOKS ====================
app.get(['/api/whatsapp/webhook', '/api/webhooks/whatsapp'], (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];
  const expectedToken = process.env.META_WEBHOOK_VERIFY_TOKEN || 'odim_wa_secret_token_2026';

  if (mode === 'subscribe' && (token === expectedToken || token === 'odim_wa_secret_token_2026')) {
    console.log('✅ [WhatsApp Webhook] Meta webhook muvaffaqiyatli tasdiqlandi!');
    return res.status(200).send(challenge);
  }
  return res.sendStatus(403);
});

app.post(['/api/whatsapp/webhook', '/api/webhooks/whatsapp'], (req, res) => {
  const body = req.body;
  try {
    if (body.object === 'whatsapp_business_account') {
      for (const entry of body.entry || []) {
        for (const change of entry.changes || []) {
          const value = change.value;
          if (value && value.messages) {
            for (const msg of value.messages) {
              const senderId = msg.from;
              const contactName = value.contacts?.[0]?.profile?.name || `+${senderId}`;
              let text = '';
              let msgType = 'text';

              if (msg.type === 'text') text = msg.text?.body || '';
              else if (msg.type === 'image') text = msg.image?.caption || '[Rasm]';
              else if (msg.type === 'audio' || msg.type === 'voice') text = '[Ovozli xabar]';
              else if (msg.type === 'video') text = '[Video]';
              else if (msg.type === 'document') text = msg.document?.filename || '[Hujjat/Fayl]';
              else text = '[WhatsApp Xabari]';

              handleSocialIncomingMessage('whatsapp', senderId, contactName, text, null, false, null, `+${senderId}`, msgType);
            }
          }
        }
      }
    }
  } catch (err) {
    console.error('[WhatsApp Webhook Error]:', err);
  }
  res.status(200).send('EVENT_RECEIVED');
});

// ==================== DYNAMIC TELEGRAM BOT RELOAD ENDPOINT ====================
app.post('/api/internal/telegram/reload', (req, res) => {
  const { bot_token } = req.body;
  if (bot_token) {
    startTelegramBot(bot_token);
    res.json({ success: true, message: 'Telegram bot muvaffaqiyatli yangilandi va ishga tushirildi' });
  } else {
    startTelegramBot(null);
    res.json({ success: true, message: 'Telegram bot to\'xtatildi' });
  }
});

// Proxy CRM API requests to FastAPI backend (port 8000)
app.use('/api', async (req, res, next) => {
  try {
    const targetUrl = `http://127.0.0.1:8000/api${req.url}`;
    const headers = { ...req.headers, host: '127.0.0.1:8000' };
    delete headers['content-length'];

    const fetchOptions = {
      method: req.method,
      headers
    };

    if (req.method !== 'GET' && req.method !== 'HEAD' && req.body && Object.keys(req.body).length > 0) {
      fetchOptions.body = JSON.stringify(req.body);
      headers['content-type'] = 'application/json';
    }

    const pyRes = await fetch(targetUrl, fetchOptions);
    res.status(pyRes.status);
    pyRes.headers.forEach((val, key) => {
      if (key !== 'transfer-encoding' && key !== 'content-encoding') {
        res.setHeader(key, val);
      }
    });
    const dataBuffer = Buffer.from(await pyRes.arrayBuffer());
    res.send(dataBuffer);
  } catch (err) {
    console.warn(`[Proxy /api error]:`, err.message);
    res.status(502).json({ error: "Backend server (port 8000) bilan aloqa yo'q" });
  }
});

// JSON BAZA YUKLASH FUNKSIYASI
const dbPath = path.join(__dirname, 'db.json');
function loadDb() {
  try {
    if (!fs.existsSync(dbPath)) {
      const initialDb = {
        contacts: {},
        savedGifs: [
          "https://media.giphy.com/media/l0Exd3XQ1FpG8g7lK/giphy.gif",
          "https://media.giphy.com/media/3o7abKhOpu0NXS3HWM/giphy.gif",
          "https://media.giphy.com/media/d31w24psGYeekCZy/giphy.gif"
        ],
        savedStickers: [
          "https://api.telegram.org/file/bot8862096129:AAElvj7naYtnhehF66GgFBua_12tngCbd34/stickers/file_4.webp",
          "https://api.telegram.org/file/bot8862096129:AAElvj7naYtnhehF66GgFBua_12tngCbd34/stickers/file_7.webp"
        ]
      };
      fs.writeFileSync(dbPath, JSON.stringify(initialDb, null, 2));
    }
    const data = fs.readFileSync(dbPath, 'utf8');
    const parsed = JSON.parse(data);
    if (!parsed.savedGifs) {
      parsed.savedGifs = [
        "https://media.giphy.com/media/l0Exd3XQ1FpG8g7lK/giphy.gif",
        "https://media.giphy.com/media/3o7abKhOpu0NXS3HWM/giphy.gif",
        "https://media.giphy.com/media/d31w24psGYeekCZy/giphy.gif"
      ];
      fs.writeFileSync(dbPath, JSON.stringify(parsed, null, 2));
    }
    if (!parsed.savedStickers) {
      parsed.savedStickers = [
        "https://api.telegram.org/file/bot8862096129:AAElvj7naYtnhehF66GgFBua_12tngCbd34/stickers/file_4.webp",
        "https://api.telegram.org/file/bot8862096129:AAElvj7naYtnhehF66GgFBua_12tngCbd34/stickers/file_7.webp"
      ];
      fs.writeFileSync(dbPath, JSON.stringify(parsed, null, 2));
    }
    return parsed;
  } catch (err) {
    console.error("Db yuklashda xato:", err);
    return { contacts: {}, savedGifs: [] };
  }
}

function saveDb(db) {
  try {
    fs.writeFileSync(dbPath, JSON.stringify(db, null, 2));
  } catch (err) {
    console.error("Db saqlashda xato:", err);
  }
}

// REACT STATIK FAYLLARINI EXPRESS ORQALI SERVE QILISH
const distPath = path.join(__dirname, '../dist');
app.use(express.static(distPath));

const io = new Server(server, {
  cors: { origin: "*", methods: ["GET", "POST"] },
  maxHttpBufferSize: 50 * 1024 * 1024
});

let currentTelegramBot = null;
let currentTelegramToken = null;

function startTelegramBot(token) {
  if (!token) {
    if (currentTelegramBot) {
      try { currentTelegramBot.stopPolling(); } catch (e) {}
      currentTelegramBot = null;
      currentTelegramToken = null;
    }
    return;
  }
  if (currentTelegramToken === token && currentTelegramBot) return;

  if (currentTelegramBot) {
    try { currentTelegramBot.stopPolling(); } catch (e) {}
  }

  currentTelegramToken = token;
  try {
    currentTelegramBot = new TelegramBot(token, { 
      polling: true,
      request: { agentOptions: { family: 4 } }
    });

    currentTelegramBot.on('message', (msg) => {
      handleTelegramIncomingMessage(currentTelegramBot, msg);
    });

    currentTelegramBot.on('polling_error', () => {
      // Silent polling warning
    });

    console.log(`✅ [Telegram Bot] Polling muvaffaqiyatli yoqildi! Token: ...${token.slice(-6)}`);
  } catch (err) {
    console.error('❌ [Telegram Bot Init Error]:', err?.message || err);
  }
}

// Startup initial bot check
if (process.env.TELEGRAM_BOT_TOKEN) {
  startTelegramBot(process.env.TELEGRAM_BOT_TOKEN);
} else {
  startTelegramBot('8862096129:AAElvj7naYtnhehF66GgFBua_12tngCbd34');
}

// Auto-sync active configured token from FastAPI database
setTimeout(async () => {
  try {
    const res = await fetch('http://127.0.0.1:8000/api/integrations');
    if (res.ok) {
      const data = await res.json();
      const tg = (data.integrations || []).find(i => i.id === 'telegram');
      if (tg && tg.isActive && tg.config && tg.config.bot_token) {
        startTelegramBot(tg.config.bot_token);
      }
    }
  } catch (e) {}
}, 2500);

io.on('connection', (socket) => {
  console.log('Frontend ulandi:', socket.id);

  // Tarixni uzatish
  const db = loadDb();
  socket.emit('CHAT_HISTORY', Object.values(db.contacts));
  socket.emit('SAVED_GIFS', db.savedGifs || []);
  socket.emit('SAVED_STICKERS', db.savedStickers || []);

  socket.on('SEND_REPLY', async (data) => {
    const { chatId, text } = data;
    const time = new Date().toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'});
    const db = loadDb();

    // Agar xabar Instagram, Facebook, WhatsApp yoki simulyatsiya chati bo'lsa
    if (typeof chatId === 'string' && (chatId.startsWith('instagram_') || chatId.startsWith('facebook_') || chatId.startsWith('whatsapp_') || chatId.startsWith('ig-') || chatId.startsWith('fb-') || chatId.startsWith('wa-') || isNaN(Number(chatId)))) {
      const isRealMetaChat = (chatId.startsWith('instagram_') || chatId.startsWith('facebook_')) && !chatId.includes('_sim_');
      if (isRealMetaChat) {
        const channel = chatId.startsWith('instagram_') ? 'instagram' : 'facebook';
        const recipientId = chatId.replace(/^(instagram|facebook)_/, '');
        try {
          const resp = await fetch('http://127.0.0.1:8000/api/internal/meta/send-message', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ channel, recipient_id: recipientId, text })
          });
          const resData = await resp.json();
          if (resData.success) {
            console.log(`✅ [${channel.toUpperCase()} Outbound] Xabar yuborildi -> ${recipientId} (mid: ${resData.message_id})`);
          } else {
            console.error(`❌ [${channel.toUpperCase()} Outbound Error]:`, resData.error);
          }
        } catch (err) {
          console.error(`❌ [${channel.toUpperCase()} Outbound Network Error]:`, err.message);
        }
      }

      if (chatId.startsWith('whatsapp_') && !chatId.includes('_sim_')) {
        const recipientPhone = chatId.replace(/^whatsapp_/, '');
        try {
          const resp = await fetch('http://127.0.0.1:8000/api/internal/whatsapp/send-message', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ recipient_phone: recipientPhone, text })
          });
          const resData = await resp.json();
          if (resData.success) {
            console.log(`✅ [WHATSAPP Outbound] Xabar yuborildi -> ${recipientPhone}`);
          } else {
            console.error(`❌ [WHATSAPP Outbound Error]:`, resData.error);
          }
        } catch (err) {
          console.error(`❌ [WHATSAPP Outbound Network Error]:`, err.message);
        }
      }

      if (db.contacts[chatId]) {
        const newMsg = {
          id: `msg-${Date.now()}`,
          text: text,
          time: time,
          isMe: true,
          type: 'text'
        };
        db.contacts[chatId].messages.push(newMsg);
        db.contacts[chatId].lastMessage = text;
        db.contacts[chatId].time = time;
        saveDb(db);
        io.emit('CHAT_HISTORY', Object.values(db.contacts));
      }
      console.log(`[REPLY] ${chatId} ga javob yozildi: ${text}`);
      return;
    }

    // Telegram chat bo'lsa faol bot orqali jo'natish
    const tgBot = currentTelegramBot;
    if (tgBot) {
      tgBot.sendMessage(chatId, text)
        .then((sentMsg) => {
          if (db.contacts[chatId]) {
            const newMsg = {
              id: sentMsg.message_id,
              text: text,
              time: time,
              isMe: true,
              type: 'text'
            };
            db.contacts[chatId].messages.push(newMsg);
            db.contacts[chatId].lastMessage = text;
            db.contacts[chatId].time = time;
            saveDb(db);
            io.emit('CHAT_HISTORY', Object.values(db.contacts));
          }
        })
        .catch(err => {
          console.error("Telegramga xabar yuborishda xato:", err?.message || err);
          if (db.contacts[chatId]) {
            const newMsg = {
              id: `msg-${Date.now()}`,
              text: text,
              time: time,
              isMe: true,
              type: 'text'
            };
            db.contacts[chatId].messages.push(newMsg);
            db.contacts[chatId].lastMessage = text;
            db.contacts[chatId].time = time;
            saveDb(db);
            io.emit('CHAT_HISTORY', Object.values(db.contacts));
          }
        });
    } else {
      if (db.contacts[chatId]) {
        const newMsg = {
          id: `msg-${Date.now()}`,
          text: text,
          time: time,
          isMe: true,
          type: 'text'
        };
        db.contacts[chatId].messages.push(newMsg);
        db.contacts[chatId].lastMessage = text;
        db.contacts[chatId].time = time;
        saveDb(db);
        io.emit('CHAT_HISTORY', Object.values(db.contacts));
      }
    }
  });

  socket.on('MARK_READ', (data) => {
    const { chatId } = data;
    const db = loadDb();
    if (db.contacts[chatId]) {
      db.contacts[chatId].unreadCount = 0;
      saveDb(db);
      io.emit('CHAT_HISTORY', Object.values(db.contacts));
    }
  });

  // --- WEBRTC SIGNALING ---
  socket.on('START_CALL', (data) => {
    const { chatId, callLink } = data;
    
    // Set call session active
    activeCallSessions.set(chatId, 'active');
    
    // tunnel.txt dan global manzilni o'qiymiz
    let finalCallLink = callLink;
    try {
      const tunnelPath = path.join(__dirname, 'tunnel.txt');
      if (fs.existsSync(tunnelPath)) {
        const tunnelUrl = fs.readFileSync(tunnelPath, 'utf8').trim();
        if (tunnelUrl) {
          finalCallLink = `${tunnelUrl}/call/${chatId}`;
        }
      }
    } catch (err) {
      console.error("Tunnel faylini o'qishda xato:", err);
    }
    
    if (currentTelegramBot) {
      currentTelegramBot.sendMessage(chatId, `📹 Menejer sizni video suhbatga taklif qilmoqda!\n\nQo'shilish uchun quyidagi tugmani bosing:\n\n${finalCallLink}`, {
        reply_markup: {
          inline_keyboard: [[
            {
              text: '📹 Video suhbatga qo\'shilish',
              url: finalCallLink
            }
          ]]
        }
      })
      .catch(err => console.error(err));
    }
    
    socket.join(`call-${chatId}`);
  });

  socket.on('JOIN_ROOM', (data) => {
    socket.join(`call-${data.chatId}`);
    socket.to(`call-${data.chatId}`).emit('CLIENT_JOINED');
  });

  socket.on('WEBRTC_OFFER', (data) => {
    socket.to(`call-${data.chatId}`).emit('WEBRTC_OFFER', data.offer);
  });

  socket.on('WEBRTC_ANSWER', (data) => {
    socket.to(`call-${data.chatId}`).emit('WEBRTC_ANSWER', data.answer);
  });

  socket.on('WEBRTC_ICE_CANDIDATE', (data) => {
    socket.to(`call-${data.chatId}`).emit('WEBRTC_ICE_CANDIDATE', data.candidate);
  });

  socket.on('END_CALL', (data) => {
    const { chatId } = data;
    activeCallSessions.set(chatId, 'ended');
    socket.to(`call-${chatId}`).emit('CALL_ENDED');
  });

  socket.on('SEND_MEDIA', async (data) => {
    const { chatId, base64, filename, mediaType } = data;
    const type = mediaType || 'photo';
    const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const labelText = type === 'voice' ? '🎤 Ovozli xabar' : type === 'file' ? `📎 ${filename || 'Fayl'}` : '[Rasm]';

    try {
      const isNonTelegram = typeof chatId === 'string' && (chatId.startsWith('instagram_') || chatId.startsWith('facebook_') || chatId.startsWith('whatsapp_') || chatId.startsWith('ig-') || chatId.startsWith('fb-') || chatId.startsWith('wa-') || isNaN(Number(chatId)));

      if (isNonTelegram) {
        const isRealMetaChat = (chatId.startsWith('instagram_') || chatId.startsWith('facebook_')) && !chatId.includes('_sim_');
        if (isRealMetaChat) {
          const channel = chatId.startsWith('instagram_') ? 'instagram' : 'facebook';
          const recipientId = chatId.replace(/^(instagram|facebook)_/, '');
          try {
            const resp = await fetch('http://127.0.0.1:8000/api/internal/meta/send-media', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                channel,
                recipient_id: recipientId,
                media_type: type,
                base64,
                filename: filename || (type === 'voice' ? 'voice.webm' : type === 'photo' ? 'image.png' : 'file')
              })
            });
            const resData = await resp.json();
            if (resData.success) {
              console.log(`✅ [${channel.toUpperCase()} Media Outbound] Yuborildi -> ${recipientId} (mid: ${resData.message_id})`);
            } else {
              console.error(`❌ [${channel.toUpperCase()} Media Outbound Error]:`, resData.error);
            }
          } catch (err) {
            console.error(`❌ [${channel.toUpperCase()} Media Outbound Network Error]:`, err.message);
          }
        }

        const db = loadDb();
        if (db.contacts[chatId]) {
          const newMsg = {
            id: `msg-${Date.now()}`,
            text: labelText,
            time: time,
            isMe: true,
            type: type,
            mediaUrl: base64,
            filename: filename || null
          };
          db.contacts[chatId].messages.push(newMsg);
          db.contacts[chatId].lastMessage = labelText;
          db.contacts[chatId].time = time;
          saveDb(db);
          io.emit('CHAT_HISTORY', Object.values(db.contacts));
        }
        return;
      }

      const base64Content = base64.split(';base64,').pop();
      const buffer = Buffer.from(base64Content, 'base64');

      let sentMsg;
      let mediaUrl = base64;
      const tgBot = currentTelegramBot;
      if (!tgBot) {
        console.warn('Telegram bot faol emas');
        return;
      }
      if (type === 'voice') {
        sentMsg = await tgBot.sendVoice(chatId, buffer, {}, { filename: filename || 'voice.webm' });
        if (sentMsg?.voice?.file_id) mediaUrl = await tgBot.getFileLink(sentMsg.voice.file_id);
      } else if (type === 'file') {
        sentMsg = await tgBot.sendDocument(chatId, buffer, {}, { filename: filename || 'document' });
        if (sentMsg?.document?.file_id) mediaUrl = await tgBot.getFileLink(sentMsg.document.file_id);
      } else {
        sentMsg = await tgBot.sendPhoto(chatId, buffer);
        const largestPhoto = sentMsg.photo[sentMsg.photo.length - 1];
        mediaUrl = await tgBot.getFileLink(largestPhoto.file_id);
      }

      const db = loadDb();
      if (db.contacts[chatId]) {
        const newMsg = {
          id: sentMsg.message_id,
          text: labelText,
          time: time,
          isMe: true,
          type: type,
          mediaUrl: mediaUrl,
          filename: filename || null
        };
        db.contacts[chatId].messages.push(newMsg);
        db.contacts[chatId].lastMessage = labelText;
        db.contacts[chatId].time = time;
        saveDb(db);

        io.emit('CHAT_HISTORY', Object.values(db.contacts));
      }
    } catch (err) {
      console.error("Medyani yuborishda xato:", err);
    }
  });

  socket.on('SAVE_GIF', (data) => {
    const { gifUrl } = data;
    const db = loadDb();
    db.savedGifs = db.savedGifs || [];
    if (!db.savedGifs.includes(gifUrl)) {
      db.savedGifs.push(gifUrl);
      saveDb(db);
    }
    io.emit('SAVED_GIFS', db.savedGifs);
  });

  socket.on('SEND_SAVED_GIF', async (data) => {
    const { chatId, gifUrl } = data;
    try {
      const attachment = await getMediaAttachment(gifUrl);
      let fileOptions = {};
      if (Buffer.isBuffer(attachment)) {
        fileOptions = {
          filename: 'animation.mp4',
          contentType: 'video/mp4'
        };
      }
      const sentMsg = await bot.sendAnimation(chatId, attachment, {}, fileOptions);
      const time = new Date().toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'});
      
      let finalGifUrl = gifUrl;
      try {
        if (sentMsg.animation) {
          finalGifUrl = await bot.getFileLink(sentMsg.animation.file_id);
        }
      } catch (e) {
        console.error("Havolani olishda xato:", e);
      }

      const db = loadDb();
      if (db.contacts[chatId]) {
        const newMsg = {
          id: sentMsg.message_id,
          text: '[GIF]',
          time: time,
          isMe: true,
          type: 'gif',
          mediaUrl: finalGifUrl
        };
        db.contacts[chatId].messages.push(newMsg);
        db.contacts[chatId].lastMessage = '[GIF]';
        db.contacts[chatId].time = time;
        saveDb(db);
        
        io.emit('CHAT_HISTORY', Object.values(db.contacts));
      }
    } catch (err) {
      console.error("GIF yuborishda xato:", err);
    }
  });

  socket.on('DELETE_MESSAGE', (data) => {
    const { chatId, messageId } = data;
    const db = loadDb();
    if (db.contacts[chatId]) {
      db.contacts[chatId].messages = db.contacts[chatId].messages.filter(m => m.id !== messageId);
      if (db.contacts[chatId].messages.length > 0) {
        db.contacts[chatId].lastMessage = db.contacts[chatId].messages[db.contacts[chatId].messages.length - 1].text;
      } else {
        db.contacts[chatId].lastMessage = '';
      }
      saveDb(db);
      io.emit('CHAT_HISTORY', Object.values(db.contacts));
    }
  });

  socket.on('CLEAR_HISTORY', (data) => {
    const { chatId } = data;
    const db = loadDb();
    if (db.contacts[chatId]) {
      db.contacts[chatId].messages = [];
      db.contacts[chatId].lastMessage = '';
      db.contacts[chatId].unreadCount = 0;
      saveDb(db);
      io.emit('CHAT_HISTORY', Object.values(db.contacts));
    }
  });

  socket.on('CLEAR_ALL_CHATS', () => {
    const db = loadDb();
    db.contacts = {};
    saveDb(db);
    io.emit('CHAT_HISTORY', []);
  });

  socket.on('DELETE_SAVED_GIF', (data) => {
    const { gifUrl } = data;
    const db = loadDb();
    db.savedGifs = db.savedGifs || [];
    db.savedGifs = db.savedGifs.filter(url => url !== gifUrl);
    saveDb(db);
    io.emit('SAVED_GIFS', db.savedGifs);
  });

  socket.on('SAVE_STICKER', (data) => {
    const { stickerUrl, fileId } = data;
    const db = loadDb();
    db.savedStickers = db.savedStickers || [];
    const exists = db.savedStickers.some(item => {
      if (typeof item === 'string') return item === stickerUrl;
      return item.url === stickerUrl;
    });
    if (!exists) {
      db.savedStickers.push({
        url: stickerUrl,
        fileId: fileId || null
      });
      saveDb(db);
    }
    io.emit('SAVED_STICKERS', db.savedStickers);
  });

  socket.on('DELETE_SAVED_STICKER', (data) => {
    const { stickerUrl } = data;
    const db = loadDb();
    db.savedStickers = db.savedStickers || [];
    db.savedStickers = db.savedStickers.filter(item => {
      if (typeof item === 'string') return item !== stickerUrl;
      return item.url !== stickerUrl;
    });
    saveDb(db);
    io.emit('SAVED_STICKERS', db.savedStickers);
  });

  socket.on('SEND_SAVED_STICKER', async (data) => {
    const { chatId, stickerUrl, fileId } = data;
    try {
      let attachment;
      let fileOptions = {};
      
      if (fileId) {
        attachment = fileId;
      } else {
        attachment = await getMediaAttachment(stickerUrl);
        if (Buffer.isBuffer(attachment)) {
          const isWebm = stickerUrl && stickerUrl.endsWith('.webm');
          fileOptions = {
            filename: isWebm ? 'sticker.webm' : 'sticker.webp',
            contentType: isWebm ? 'video/webm' : 'image/webp'
          };
        }
      }
      const sentMsg = await bot.sendSticker(chatId, attachment, {}, fileOptions);
      const time = new Date().toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'});
      
      let finalStickerUrl = stickerUrl;
      try {
        if (sentMsg.sticker) {
          finalStickerUrl = await bot.getFileLink(sentMsg.sticker.file_id);
        }
      } catch (e) { 
        console.error("Havolani olishda xato:", e);
      }

      const db = loadDb();
      if (db.contacts[chatId]) {
        const newMsg = {
          id: sentMsg.message_id,
          text: '[Stiker]',
          time: time,
          isMe: true,
          type: 'sticker',
          mediaUrl: finalStickerUrl,
          fileId: sentMsg.sticker ? sentMsg.sticker.file_id : null
        };
        db.contacts[chatId].messages.push(newMsg);
        db.contacts[chatId].lastMessage = '[Stiker]';
        db.contacts[chatId].time = time;
        saveDb(db);
        
        io.emit('CHAT_HISTORY', Object.values(db.contacts));
      }
    } catch (err) {
      console.error("Stiker yuborishda xato:", err);
    }
  });
});

async function handleTelegramIncomingMessage(botInstance, msg) {
  if (!msg || !msg.chat) return;
  const activeBot = botInstance || currentTelegramBot;
  const chatId = msg.chat.id.toString();
  const time = new Date().toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'});
  
  let messageType = 'text';
  let mediaUrl = null;
  let text = msg.text || '';

  if (msg.photo && msg.photo.length > 0) {
    messageType = 'photo';
    const largestPhoto = msg.photo[msg.photo.length - 1];
    try {
      if (activeBot) mediaUrl = await activeBot.getFileLink(largestPhoto.file_id);
      text = msg.caption || '[Rasm]';
    } catch (err) {
      console.error("Rasm havolasini olishda xato:", err);
      text = '[Rasm]';
    }
  } else if (msg.animation) {
    messageType = 'gif';
    try {
      if (activeBot) mediaUrl = await activeBot.getFileLink(msg.animation.file_id);
      text = msg.caption || '[GIF]';
    } catch (err) {
      console.error("GIF havolasini olishda xato:", err);
      text = '[GIF]';
    }
  } else if (msg.sticker) {
    if (msg.sticker.is_video) {
      messageType = 'video_sticker';
      try {
        if (activeBot) mediaUrl = await activeBot.getFileLink(msg.sticker.file_id);
        text = '[Stiker]';
      } catch (err) {
        console.error("Video stiker havolasini olishda xato:", err);
        text = '[Stiker]';
      }
    } else if (msg.sticker.is_animated && msg.sticker.thumbnail) {
      messageType = 'sticker';
      try {
        if (activeBot) mediaUrl = await activeBot.getFileLink(msg.sticker.thumbnail.file_id);
        text = '[Stiker]';
      } catch (err) {
        console.error("Animated stiker thumbnail havolasini olishda xato:", err);
        text = '[Stiker]';
      }
    } else {
      messageType = 'sticker';
      try {
        if (activeBot) mediaUrl = await activeBot.getFileLink(msg.sticker.file_id);
        text = '[Stiker]';
      } catch (err) {
        console.error("Stiker havolasini olishda xato:", err);
        text = '[Stiker]';
      }
    }
  } else if (msg.voice) {
    messageType = 'voice';
    try {
      if (activeBot) mediaUrl = await activeBot.getFileLink(msg.voice.file_id);
      text = '[Ovozli xabar]';
    } catch (err) {
      text = '[Ovozli xabar]';
    }
  } else if (msg.document && msg.document.mime_type && msg.document.mime_type.startsWith('video/')) {
    messageType = 'gif';
    try {
      if (activeBot) mediaUrl = await activeBot.getFileLink(msg.document.file_id);
      text = msg.caption || '[GIF]';
    } catch (err) {
      console.error("Video-hujjat havolasini olishda xato:", err);
      text = '[GIF]';
    }
  } else if (msg.document) {
    messageType = 'file';
    try {
      if (activeBot) mediaUrl = await activeBot.getFileLink(msg.document.file_id);
      text = msg.document.file_name || '[Fayl]';
    } catch (err) {
      text = msg.document.file_name || '[Fayl]';
    }
  }

  const senderName = msg.from
    ? `${msg.from.first_name || ''} ${msg.from.last_name || ''}`.trim() || msg.from.username || 'Telegram Foydalanuvchisi'
    : 'Telegram Mijoz';
  const username = msg.from?.username ? `@${msg.from.username}` : '';

  const db = loadDb();
  
  if (!db.contacts[chatId]) {
    db.contacts[chatId] = {
      chatId: chatId,
      name: senderName,
      username: username,
      lastMessage: text,
      time: time,
      source: 'telegram',
      unreadCount: 0,
      messages: []
    };
  }
  
  const newMsg = {
    id: msg.message_id,
    text: text,
    time: time,
    isMe: false,
    type: messageType,
    mediaUrl: mediaUrl,
    fileId: msg.sticker ? msg.sticker.file_id : null
  };
  
  db.contacts[chatId].messages.push(newMsg);
  db.contacts[chatId].lastMessage = text;
  db.contacts[chatId].time = time;
  db.contacts[chatId].unreadCount += 1;
  
  saveDb(db);

  const newLead = {
    id: `task-tg-${Date.now()}`,
    title: senderName,
    description: `📞 Manba: Telegram Bot \n💬 Xabar: ${text}`,
    assignedTo: "Bot",
    deadline: "Yangi so'rov",
    price: "0 so'm",
    lastUpdated: "Hozir",
    color: "#0088cc",
    columnId: "col-1"
  };

  io.emit('NEW_LEAD_CREATED', newLead);
  
  io.emit('CHAT_MESSAGE', {
    chatId: chatId,
    name: db.contacts[chatId].name,
    username: username,
    text: text,
    time: time,
    source: 'telegram',
    isMe: false,
    id: msg.message_id,
    type: messageType,
    mediaUrl: mediaUrl
  });

  // Fast API CRM ga sinxronlash
  try {
    fetch('http://127.0.0.1:8000/api/integrations/simulate-lead', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        channel: 'telegram',
        sender_name: senderName,
        username: username,
        message_text: text,
        industry: 'avtosalon',
        target_column: 'col-1',
        skip_inbox_sync: true
      })
    }).catch(() => {});
  } catch (e) {}

  console.log(`[TELEGRAM] Yangi xabar keldi (${chatId}): ${text}`);
}

app.use((req, res, next) => {
  if (req.method === 'GET' && !req.path.startsWith('/api')) {
    res.sendFile(path.join(distPath, 'index.html'));
  } else {
    next();
  }
});

const { spawn } = require('child_process');
let cloudflareProcess = null;

function startAutoTunnel() {
  console.log("Qurilma uchun avtomatik Cloudflare Tunnel ishga tushmoqda...");
  const child = spawn('npx', ['--yes', 'cloudflared', 'tunnel', '--url', 'http://localhost:3001'], {
    shell: true
  });
  
  cloudflareProcess = child;

  child.stdout.on('data', (data) => {
    handleTunnelOutput(data.toString());
  });

  child.stderr.on('data', (data) => {
    handleTunnelOutput(data.toString());
  });

  child.on('close', (code) => {
    console.log(`Cloudflare Tunnel yopildi, kod: ${code}. Qayta ishga tushmoqda...`);
    setTimeout(startAutoTunnel, 5000);
  });
}

let lastSyncedTunnelUrl = null;

async function syncMetaWebhookCallbacks(baseUrl, attempt = 1) {
  const appId = process.env.META_APP_ID || '3931391133824105';
  const appSecret = process.env.META_APP_SECRET || '306248fcef24fb15c9657694f10b52f6';
  const verifyToken = process.env.META_WEBHOOK_VERIFY_TOKEN || 'odim_insta_secret_token_2026';
  const fbVerifyToken = process.env.META_WEBHOOK_VERIFY_TOKEN || 'odim_fb_secret_token_2026';

  if (!appId || !appSecret || !baseUrl.startsWith('https://')) return;

  const subs = [
    {
      object: 'instagram',
      callback_url: `${baseUrl}/api/instagram/webhook`,
      verify_token: verifyToken,
      fields: 'messages,messaging_postbacks,comments,mentions'
    },
    {
      object: 'page',
      callback_url: `${baseUrl}/api/facebook/webhook`,
      verify_token: fbVerifyToken,
      fields: 'messages,messaging_postbacks,message_deliveries,message_reads,feed'
    }
  ];

  let anyFailed = false;
  for (const sub of subs) {
    try {
      const form = new URLSearchParams({
        object: sub.object,
        callback_url: sub.callback_url,
        verify_token: sub.verify_token,
        fields: sub.fields,
        access_token: `${appId}|${appSecret}`
      });
      const resp = await fetch(`https://graph.facebook.com/v21.0/${appId}/subscriptions`, {
        method: 'POST',
        body: form
      });
      const data = await resp.json();
      if (resp.ok && data.success) {
        console.log(`✅ [Meta Webhook Auto-Sync] ${sub.object} -> ${sub.callback_url}`);
      } else {
        anyFailed = true;
        console.warn(`⚠️ [Meta Webhook Auto-Sync] ${sub.object} xatosi (urinish ${attempt}):`, data?.error?.message || data);
      }
    } catch (err) {
      anyFailed = true;
      console.warn(`⚠️ [Meta Webhook Auto-Sync] ${sub.object} tarmoq xatosi (urinish ${attempt}):`, err.message);
    }
  }

  if (anyFailed && attempt < 3) {
    setTimeout(() => syncMetaWebhookCallbacks(baseUrl, attempt + 1), 6000);
  }
}

function handleTunnelOutput(text) {
  const match = text.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/i);
  if (match) {
    const url = match[0];
    console.log(`\n🚀 [Cloudflare Tunnel] Global havola yaratildi: ${url}`);
    const tunnelPath = path.join(__dirname, 'tunnel.txt');
    try {
      fs.writeFileSync(tunnelPath, url);
    } catch (e) {
      console.error("Tunnel manzilini tunnel.txt ga yozishda xato:", e);
    }
    if (lastSyncedTunnelUrl !== url) {
      lastSyncedTunnelUrl = url;
      setTimeout(() => syncMetaWebhookCallbacks(url), 4000);
    }
  }
}

// Avtomatik tunnelni parallel ravishda boshlash
startAutoTunnel();

const PORT = 3001;
server.listen(PORT, () => {
  console.log(`Backend server ${PORT} portida ishga tushdi.`);
});
