// ============================================================
//  MESSENGER × GEMINI BOT — Main Server
//  Stack: Node.js + Express + Google Gemini API
// ============================================================

import express from "express";
import fetch from "node-fetch";
import { buildSystemPrompt } from "./systemPrompt.js";
import { productContext } from "./productContext.js";

const app = express();
app.use(express.json());

// ── ENV VARS (set these in Render / Railway dashboard) ──────
const {
  PAGE_ACCESS_TOKEN,   // Facebook Page Access Token
  VERIFY_TOKEN,        // Any random string you choose
  GEMINI_API_KEY,      // Google AI Studio API key
  PORT = 3000,
} = process.env;

// In-memory conversation history per user (survives restarts via Map)
// For production, swap with Redis or a DB
const conversationHistory = new Map();
const MAX_HISTORY_TURNS = 10; // Keep last 10 exchanges per user

// ── 1. WEBHOOK VERIFICATION (Facebook handshake) ────────────
app.get("/webhook", (req, res) => {
  const mode = req.query["hub.mode"];
  const token = req.query["hub.verify_token"];
  const challenge = req.query["hub.challenge"];

  if (mode === "subscribe" && token === VERIFY_TOKEN) {
    console.log("✅ Webhook verified by Facebook");
    res.status(200).send(challenge);
  } else {
    console.error("❌ Webhook verification failed");
    res.sendStatus(403);
  }
});

// ── 2. RECEIVE MESSAGES FROM MESSENGER ──────────────────────
app.post("/webhook", async (req, res) => {
  const body = req.body;
  if (body.object !== "page") return res.sendStatus(404);

  for (const entry of body.entry) {
    for (const event of entry.messaging) {
      if (event.message && !event.message.is_echo) {
        await handleMessage(event);
      }
    }
  }

  res.status(200).send("EVENT_RECEIVED");
});

// ── 3. CORE MESSAGE HANDLER ──────────────────────────────────
async function handleMessage(event) {
  const senderId = event.sender.id;
  const userMessage = event.message.text || "";
  const attachments = event.message.attachments || [];

  console.log(`📩 From ${senderId}: ${userMessage}`);

  // Show typing indicator
  await sendTypingOn(senderId);

  try {
    // Build or retrieve conversation history for this user
    if (!conversationHistory.has(senderId)) {
      conversationHistory.set(senderId, []);
    }
    const history = conversationHistory.get(senderId);

    // Add user's message to history
    history.push({
      role: "user",
      parts: [{ text: userMessage || "[أرسل مرفق]" }],
    });

    // Call Gemini
    const reply = await callGemini(history);

    // Add bot's reply to history
    history.push({
      role: "model",
      parts: [{ text: reply }],
    });

    // Trim history to avoid token overflow
    if (history.length > MAX_HISTORY_TURNS * 2) {
      history.splice(0, 2); // Remove oldest exchange
    }

    // Send reply back to Messenger
    await sendMessage(senderId, reply);

    console.log(`📤 Replied to ${senderId}: ${reply.substring(0, 80)}...`);
  } catch (err) {
    console.error("❌ Error handling message:", err.message);
    await sendMessage(
      senderId,
      "واش راك! كان فيه مشكل تقني صغير، حاول مرة أخرى 🙏"
    );
  }
}

// ── 4. CALL GEMINI API ───────────────────────────────────────
async function callGemini(history) {
  const systemPrompt = buildSystemPrompt(productContext);

const cleanKey = (process.env.GEMINI_API_KEY  process.env.GOOGLE_API_KEY  "").replace(/['"]/g, "").trim();
  const url = https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${cleanKey};

  const payload = {
    system_instruction: {
      parts: [{ text: systemPrompt }],
    },
    contents: history,
    generationConfig: {
      temperature: 0.85,       // Slightly creative but focused
      maxOutputTokens: 400,    // Keep replies concise for chat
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
    throw new Error(`Gemini API error ${response.status}: ${errBody}`);
  }

  const data = await response.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;

  if (!text) throw new Error("Empty response from Gemini");
  return text.trim();
}

// ── 5. SEND TEXT MESSAGE TO MESSENGER ───────────────────────
async function sendMessage(recipientId, text) {
  // Messenger has a 2000-char limit per bubble; split if needed
  const chunks = splitMessage(text, 1900);
  for (const chunk of chunks) {
    await sendRaw(recipientId, { text: chunk });
    if (chunks.length > 1) await sleep(400); // slight delay between bubbles
  }
}

// ── 6. SEND TYPING INDICATOR ────────────────────────────────
async function sendTypingOn(recipientId) {
  await sendRaw(recipientId, null, "typing_on");
}

// ── 7. LOW-LEVEL MESSENGER API CALL ─────────────────────────
async function sendRaw(recipientId, message, senderAction = null) {
  const body = { recipient: { id: recipientId } };
  if (senderAction) body.sender_action = senderAction;
  if (message) body.message = message;

  const response = await fetch(
    `https://graph.facebook.com/v19.0/me/messages?access_token=${PAGE_ACCESS_TOKEN}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  );

  if (!response.ok) {
    const err = await response.text();
    console.error("❌ Messenger send error:", err);
  }
}

// ── HELPERS ──────────────────────────────────────────────────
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
  return new Promise((r) => setTimeout(r, ms));
}

// ── START SERVER ─────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`🚀 Bot server running on port ${PORT}`);
  console.log(`📡 Webhook URL: https://YOUR-APP.onrender.com/webhook`);
});
