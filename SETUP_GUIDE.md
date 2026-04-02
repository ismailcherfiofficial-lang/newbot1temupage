# 🤖 Messenger × Gemini Bot — Setup Guide
## Algerian Darja AI Sales Agent

---

## 📁 File Structure

```
messenger-bot/
├── index.js           ← Main server (webhook + message handling)
├── systemPrompt.js    ← Gemini brain / personality / sales strategy
├── productContext.js  ← YOUR product info (edit this!)
├── package.json       ← Dependencies
└── .env               ← Secret keys (NEVER commit this to Git)
```

---

## STEP 1 — Get Your Gemini API Key (5 min)

1. Go to **https://aistudio.google.com/app/apikey**
2. Click **"Create API Key"**
3. Copy it — you'll need it later
4. Free tier is fine to start (60 requests/min)

---

## STEP 2 — Create Facebook App & Get Tokens (15 min)

### 2a. Create the App
1. Go to **https://developers.facebook.com/apps**
2. Click **"Create App"** → choose **"Business"** type
3. Give it a name (e.g., "SECURE1 Bot")
4. Add **"Messenger"** product from the dashboard

### 2b. Connect Your Facebook Page
1. In Messenger settings → **"Access Tokens"**
2. Select your Facebook Business Page
3. Click **"Generate Token"** → copy it (this is your `PAGE_ACCESS_TOKEN`)

### 2c. Set Your Verify Token
- Choose any random string, e.g., `secure1_bot_2024_xyz`
- You'll use this as `VERIFY_TOKEN` — write it down

### 2d. Subscribe to Message Events
In Messenger → Webhooks → **Subscribe to these fields:**
- ✅ `messages`
- ✅ `messaging_postbacks`

---

## STEP 3 — Deploy to Render (Free Hosting)

### 3a. Push code to GitHub
```bash
git init
git add .
git commit -m "Initial bot setup"
git remote add origin https://github.com/YOUR_USERNAME/messenger-bot.git
git push -u origin main
```
> ⚠️ Create a `.gitignore` file with `.env` in it before pushing!

### 3b. Deploy on Render
1. Go to **https://render.com** → Sign in with GitHub
2. **"New +"** → **"Web Service"**
3. Connect your GitHub repo
4. Settings:
   - **Environment:** `Node`
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Instance Type:** Free

### 3c. Add Environment Variables on Render
Go to your service → **"Environment"** tab → Add:

| Key | Value |
|-----|-------|
| `PAGE_ACCESS_TOKEN` | Your Facebook Page token |
| `VERIFY_TOKEN` | Your chosen verify string |
| `GEMINI_API_KEY` | Your Google AI Studio key |

After saving, Render auto-redeploys. Your URL will be:
```
https://YOUR-APP-NAME.onrender.com
```

---

## STEP 4 — Connect Webhook to Facebook

1. In Facebook Developer → Messenger → Webhooks → **"Add Callback URL"**
2. **Callback URL:** `https://YOUR-APP-NAME.onrender.com/webhook`
3. **Verify Token:** the string you chose in Step 2c
4. Click **"Verify and Save"** — if it shows ✅, you're live!

---

## STEP 5 — Test Your Bot

1. Open Facebook Messenger
2. Send a message to your Business Page
3. The bot should reply in Darja within 2-3 seconds 🎉

**Test messages to try:**
- "السلام عليكم"
- "واش عندكم شنطة؟"
- "بشحال؟"
- "واش الضمان؟"
- "حابب نطلب"

---

## STEP 6 — Customize for Your Product

Open `productContext.js` and update:
- Product name, description, features
- Price and colors
- Delivery details
- Your FAQs

Open `systemPrompt.js` and update:
- Bot's name ("سمير" → whatever you want)
- Business name
- Sales copy / persuasion lines

---

## ⚠️ Important Notes

### Render Free Tier "Sleep" Issue
Free Render services sleep after 15 min of inactivity. The first message after a sleep period takes ~30 seconds to respond. 

**Fix:** Use **UptimeRobot** (free) to ping your URL every 10 minutes:
- https://uptimerobot.com → New Monitor → HTTP → your Render URL

### Facebook App Review
For your bot to message people who **haven't** sent you a message first (outbound), you need Facebook's `pages_messaging` permission approval. For **responding to incoming messages** from ads, no review needed.

### Rate Limits
- Gemini free: 60 requests/min — plenty for starting out
- Facebook Messenger: no limits on responses to user-initiated messages

---

## 🔧 Local Testing (Optional)

Install ngrok to test locally before deploying:
```bash
npm install
# Create .env file with your keys
node index.js
# In another terminal:
ngrok http 3000
# Use the ngrok URL as your Facebook webhook temporarily
```

---

## 🚀 You're Live

Your bot will now:
1. Receive any message sent to your Page
2. Send it to Gemini with your full product context + Darja instructions
3. Get a smart, sales-focused reply
4. Send it back to the customer in seconds — 24/7, no human needed
