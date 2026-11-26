import express from 'express';
import { WebSocketServer } from 'ws';
import { TelegramClient } from 'telegram';
import { StringSession } from 'telegram/sessions';
import { NewMessage } from 'telegram/events';

const API_ID = parseInt(process.env.API_ID);
const API_HASH = process.env.API_HASH;
const SESSION_STRING = process.env.SESSION_STRING;
const TARGET_BOT = process.env.TARGET_BOT; // يوزرنيم البوت مثل @MyBot

if (!API_ID || !API_HASH || !SESSION_STRING || !TARGET_BOT) {
    console.error('❌ تأكد من إضافة المتغيرات: API_ID, API_HASH, SESSION_STRING, TARGET_BOT');
    process.exit(1);
}

const client = new TelegramClient(new StringSession(SESSION_STRING), API_ID, API_HASH, {
    connectionRetries: 5,
});

const app = express();
const server = app.listen(process.env.PORT || 3000, '0.0.0.0', () => console.log('✅ الخادم يعمل'));
const wss = new WebSocketServer({ server });

// دالة الواجهة المدمجة
const htmlUI = `
<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>واجهة البوت بالجلسة</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: system-ui, sans-serif; background: #0f172a; display: flex; justify-content: center; align-items: center; min-height: 100vh; padding: 16px; }
    .container { width: 100%; max-width: 480px; background: #1e293b; border-radius: 16px; overflow: hidden; display: flex; flex-direction: column; height: 80vh; }
    .header { background: #0ea5e9; color: #fff; padding: 16px; font-weight: bold; text-align: center; }
    #chat { flex: 1; overflow-y: auto; padding: 16px; display: flex; flex-direction: column; gap: 8px; }
    .msg { max-width: 80%; padding: 10px 14px; border-radius: 14px; font-size: 14px; word-wrap: break-word; }
    .msg.user { align-self: flex-start; background: #0ea5e9; color: #fff; border-bottom-right-radius: 4px; }
    .msg.bot { align-self: flex-end; background: #334155; color: #e2e8f0; border-bottom-left-radius: 4px; }
    .input-bar { display: flex; padding: 10px; gap: 8px; background: #0f172a; }
    #input { flex: 1; padding: 12px; border-radius: 10px; border: none; background: #1e293b; color: #fff; outline: none; }
    #send { padding: 12px 20px; border: none; border-radius: 10px; background: #0ea5e9; color: #fff; cursor: pointer; }
    #send:hover { background: #0284c7; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">🤖 محادثة البوت (بجلسة)</div>
    <div id="chat"></div>
    <div class="input-bar">
      <input id="input" type="text" placeholder="اكتب رسالتك..." autocomplete="off">
      <button id="send">إرسال</button>
    </div>
  </div>
  <script>
    const ws = new WebSocket((location.protocol === 'https:' ? 'wss' : 'ws') + '://' + location.host);
    const chat = document.getElementById('chat');
    const input = document.getElementById('input');
    
    ws.onmessage = (e) => {
      const d = JSON.parse(e.data);
      if (d.type === 'incoming') add(d.text, 'bot');
      if (d.type === 'error') alert(d.text);
    };
    
    function add(text, type) {
      const div = document.createElement('div');
      div.className = 'msg ' + type;
      div.textContent = text;
      chat.appendChild(div);
      chat.scrollTop = chat.scrollHeight;
    }
    
    function send() {
      const text = input.value.trim();
      if (!text) return;
      add(text, 'user');
      ws.send(JSON.stringify({ text }));
      input.value = '';
    }
    
    document.getElementById('send').onclick = send;
    input.onkeydown = (e) => e.key === 'Enter' && send();
  </script>
</body>
</html>
`;

app.get('/', (req, res) => res.send(htmlUI));

(async () => {
    console.log("Connecting to Telegram...");
    await client.connect();
    console.log("✅ متصل بتلجرام.");

    client.addEventHandler(async (event) => {
        const message = event.message;
        if (message && message.text && message.sender && message.sender.username === TARGET_BOT.replace('@', '')) {
            const payload = JSON.stringify({ type: 'incoming', text: message.text });
            wss.clients.forEach(c => c.readyState === 1 && c.send(payload));
        }
    }, new NewMessage({}));
})();

wss.on('connection', (ws) => {
    ws.on('message', async (data) => {
        try {
            const { text } = JSON.parse(data.toString());
            if (!text || !text.trim()) return;
            await client.sendMessage(TARGET_BOT, { message: text });
        } catch (err) {
            console.error('Send error:', err);
            ws.send(JSON.stringify({ type: 'error', text: 'فشل الإرسال' }));
        }
    });
});