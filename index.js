// ============================================================
//  MESSENGER × GEMINI BOT — index.js (Clean Rewrite)
//  Stack: Node.js + Express + Google Gemini 1.5 Flash
// ============================================================
 
const express = require("express");
const fetch = require("node-fetch");
const { buildSystemPrompt } = require("./systemPrompt");
const { productContext } = require("./productContext");
 
const app = express();
app.use(express.json());
 
// ── ENV VARS ─────────────────────────────────────────────────
const PAGE_ACCESS_TOKEN = (process.env.PAGE_ACCESS_TOKEN || "").replace(/['"]/g, "").trim();
const VERIFY_TOKEN      = (process.env.VERIFY_TOKEN      || "").replace(/['"]/g, "").trim();
const apiKey            = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "").replace(/['"]/g, "").trim();
const PORT              = process.env.PORT || 3000;
 
// ── In-memory conversation history per user ──────────────────
const conversationHistory = new Map();
const MAX_HISTORY_TURNS = 10;
 
// ── 1. HEALTH CHECK ──────────────────────────────────────────
app.get("/", (req, res) => {
  res.status(200).send("Bot is running OK");
});
 
// ── 2. WEBHOOK VERIFICATION (GET) ────────────────────────────
app.get("/webhook", (req, res) => {
  const mode      = req.query["hub.mode"];
  const token     = req.query["hub.verify_token"];
  const challenge = req.query["hub.challenge"];
 
  if (mode === "subscribe" && token === VERIFY_TOKEN) {
    console.log("Webhook verified by Facebook");
    return res.status(200).send(challenge);
  }
 
  console.error("Webhook verification failed - token mismatch");
  return res.sendStatus(403);
});
 
// ── 3. RECEIVE MESSAGES (POST) ───────────────────────────────
app.post("/webhook", (req, res) => {
  const body = req.body;
 
  // Respond to Facebook IMMEDIATELY to prevent retries and duplicate messages
  res.status(200).send("EVENT_RECEIVED");
 
  // Ignore non-page events silently
  if (body.object !== "page") return;
 
  body.entry.forEach(function (entry) {
    const messaging_events = entry.messaging;
 
    messaging_events.forEach(function (webhook_event) {
      // Ignore echo messages to prevent infinite loops
      if (webhook_event.message && webhook_event.message.is_echo) return;
 
      // Only handle real text messages
      if (webhook_event.message && webhook_event.message.text) {
        handleMessage(webhook_event);
      }
    });
  });
});
 
// ── 4. CORE MESSAGE HANDLER ──────────────────────────────────
async function handleMessage(event) {
  const senderId   = event.sender.id;
  const userMessage = event.message.text || "";
 
  console.log("Message from " + senderId + ": " + userMessage);
 
  await sendTypingOn(senderId);
 
  try {
    if (!conversationHistory.has(senderId)) {
      conversationHistory.set(senderId, []);
    }
    const history = conversationHistory.get(senderId);
 
    history.push({
      role: "user",
      parts: [{ text: userMessage }],
    });
 
    // استدعاء Gemini وانتظار الرد
    const reply = await callGemini(history);
 
    // التأكد من أن الرد ليس فارغاً أو غير معرف قبل استخدامه
    if (reply && typeof reply === "string") {
      history.push({
        role: "model",
        parts: [{ text: reply }],
      });
 
      // تقليص التاريخ إذا تجاوز الحد الأقصى (كل turn = رسالتان: user + model)
      if (history.length > MAX_HISTORY_TURNS * 2) {
        history.splice(0, 2);
      }
 
      await sendMessage(senderId, reply);
      console.log("Reply sent to " + senderId);
    } else {
      // في حال حدث خطأ في الرد، نرسل رسالة بديلة ولا نضيفها للتاريخ
      await sendMessage(senderId, "واش راك خويا؟ ما فهمتكش مليح، تقدر تعاود؟");
    }
  } catch (error) {
    console.error("handleMessage error:", error.message);
    await sendMessage(senderId, "اسمحلي خويا، كاين ضغط صغير، عاود ابعثلي واش كنت تقول.");
  }
}
 
// ── 5. CALL GEMINI 1.5 FLASH ─────────────────────────────────
async function callGemini(history) {
  const systemPrompt = buildSystemPrompt(productContext);
 
  const url =
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=" +
    apiKey;
 
  const payload = {
    system_instruction: {
      parts: [{ text: systemPrompt }],
    },
    contents: history,
    generationConfig: {
      temperature: 0.85,
      maxOutputTokens: 400,
      topP: 0.9,
    },
    safetySettings: [
      { category: "HARM_CATEGORY_HARASSMENT", threshold: "BLOCK_NONE" },
      { category: "HARM_CATEGORY_HATE_SPEECH", threshold: "BLOCK_NONE" },
    ],
  };
 
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
 
  if (!response.ok) {
    const errBody = await response.text();
    throw new Error("Gemini API error " + response.status + ": " + errBody);
  }
 
  const data = await response.json();
 
  const text =
    data &&
    data.candidates &&
    data.candidates[0] &&
    data.candidates[0].content &&
    data.candidates[0].content.parts &&
    data.candidates[0].content.parts[0] &&
    data.candidates[0].content.parts[0].text;
 
  if (!text) throw new Error("Empty response from Gemini");
  return text.trim();
}
 
// ── 6. SEND TEXT MESSAGE ─────────────────────────────────────
async function sendMessage(recipientId, text) {
  const chunks = splitMessage(text, 1900);
  for (let i = 0; i < chunks.length; i++) {
    await sendRaw(recipientId, { text: chunks[i] });
    if (chunks.length > 1) await sleep(400);
  }
}
 
// ── 7. SEND TYPING INDICATOR ─────────────────────────────────
async function sendTypingOn(recipientId) {
  await sendRaw(recipientId, null, "typing_on");
}
 
// ── 8. LOW-LEVEL MESSENGER API CALL ──────────────────────────
async function sendRaw(recipientId, message, senderAction) {
  const body = { recipient: { id: recipientId } };
  if (senderAction) body.sender_action = senderAction;
  if (message)       body.message       = message;
 
  const response = await fetch(
    "https://graph.facebook.com/v19.0/me/messages?access_token=" + PAGE_ACCESS_TOKEN,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  );
 
  if (!response.ok) {
    const err = await response.text();
    console.error("Messenger send error: " + err);
  }
}
 
// ── HELPERS ───────────────────────────────────────────────────
function splitMessage(text, maxLen) {
  if (text.length <= maxLen) return [text];
  const chunks = [];
  let i = 0;
  while (i < text.length) {
    chunks.push(text.slice(i, i + maxLen));
    i += maxLen;
  }
  return chunks;
}
 
function sleep(ms) {
  return new Promise(function (resolve) {
    setTimeout(resolve, ms);
  });
}
 
// ── START SERVER ──────────────────────────────────────────────
app.listen(PORT, function () {
  console.log("Bot server running on port " + PORT);
});
