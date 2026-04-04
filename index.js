// ============================================================
//  MESSENGER × GEMINI BOT — index.js (2026 - Gemini 2.5 Edition)
//  Model: Gemini 2.5 Flash (Ultra-Fast Response)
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

// ── In-memory history ────────────────────────────────────────
const conversationHistory = new Map();
const MAX_HISTORY_TURNS = 10;

app.get("/", (req, res) => res.status(200).send("Gemini 2.5 Bot is LIVE 🚀"));

// ── 2. WEBHOOK VERIFICATION ────────────────────────────
app.get("/webhook", (req, res) => {
  const mode = req.query["hub.mode"];
  const token = req.query["hub.verify_token"];
  const challenge = req.query["hub.challenge"];
  if (mode === "subscribe" && token === VERIFY_TOKEN) {
    return res.status(200).send(challenge);
  }
  res.sendStatus(403);
});

// ── 3. RECEIVE MESSAGES ───────────────────────────────
app.post("/webhook", (req, res) => {
  const body = req.body;
  res.status(200).send("EVENT_RECEIVED");
  if (body.object !== "page") return;

  body.entry.forEach(entry => {
    if (!entry.messaging) return;
    entry.messaging.forEach(event => {
      if (event.message && event.message.text && !event.message.is_echo) {
        handleMessage(event);
      }
    });
  });
});

// ── 4. CORE MESSAGE HANDLER ──────────────────────────────────
async function handleMessage(event) {
  const senderId = event.sender.id;
  const userMessage = event.message.text || "";
  console.log(`[2.5 Flash] Msg from ${senderId}: ${userMessage}`);

  await sendTypingOn(senderId);

  try {
    if (!conversationHistory.has(senderId)) conversationHistory.set(senderId, []);
    const history = conversationHistory.get(senderId);

    history.push({ role: "user", parts: [{ text: userMessage }] });

    const reply = await callGemini(history);

    if (reply) {
      history.push({ role: "model", parts: [{ text: reply }] });
      if (history.length > MAX_HISTORY_TURNS * 2) history.splice(0, 2);
      await sendMessage(senderId, reply);
    } else {
      await sendMessage(senderId, "واش راك خويا؟ ما فهمتكش مليح، تقدر تعاود؟");
    }
  } catch (error) {
    console.error("handleMessage error:", error.message);
    await sendMessage(senderId, "اسمحلي خويا، كاين ضغط صغير، عاود ابعثلي واش كنت تقول.");
  }
}

// ── 5. CALL GEMINI 2.5 FLASH ─────────────────────────────────
async function callGemini(history) {
  const systemPrompt = buildSystemPrompt(productContext);
  
  // تحديث الرابط لنسخة 2.5
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`;

  const payload = {
    system_instruction: { parts: [{ text: systemPrompt }] },
    contents: history,
    generationConfig: { 
      temperature: 0.85, 
      maxOutputTokens: 600, 
      topP: 0.95 
    }
  };

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });

    const data = await response.json();

    if (!response.ok) {
      console.error("API Error 2.5:", JSON.stringify(data));
      return null;
    }

    // استخراج النص بأمان تام (Null-Safe Extraction)
    if (data?.candidates?.[0]?.content?.parts?.[0]?.text) {
      return data.candidates[0].content.parts[0].text.trim();
    }
    
    return null;
  } catch (e) {
    console.error("Critical Fetch Error:", e.message);
    return null;
  }
}

// ── 6. MESSENGER UTILS ───────────────────────────────────────
async function sendMessage(recipientId, text) {
  const chunks = splitMessage(text, 1900);
  for (const chunk of chunks) {
    await sendRaw(recipientId, { text: chunk });
    await sleep(400);
  }
}

async function sendTypingOn(recipientId) {
  await sendRaw(recipientId, null, "typing_on");
}

async function sendRaw(recipientId, message, senderAction) {
  const body = { recipient: { id: recipientId } };
  if (senderAction) body.sender_action = senderAction;
  if (message) body.message = message;

  await fetch(`https://graph.facebook.com/v19.0/me/messages?access_token=${PAGE_ACCESS_TOKEN}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
}

function splitMessage(text, maxLen) {
  const chunks = [];
  for (let i = 0; i < text.length; i += maxLen) {
    chunks.push(text.slice(i, i + maxLen));
  }
  return chunks;
}

function sleep(ms) { return new Promise(resolve => setTimeout(resolve, ms)); }

app.listen(PORT, () => console.log(`Server running on port ${PORT} - Gemini 2.5 Flash active`));
