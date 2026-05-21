# Luke Castellan Bot v2 — Setup Guide

## What's New in v2
- 📸 **Photo support** — send him pics, he reacts in character
- 👤 **Persona command** — tell Luke about yourself properly
- 📖 **Lorebook** — add your own canon in-universe facts
- 🆓 **Free API** — switched to Google Gemini (free tier, includes vision)
- 🇧🇷 **São Paulo timezone** — proactive texts fire at your local time

---

## Step 1: Create Your Telegram Bot

1. Open Telegram, search for **@BotFather**
2. Send `/newbot`
3. Give it a name (e.g. `Luke`) and a username
4. BotFather gives you a **token** — copy it. That's your `TELEGRAM_TOKEN`.

---

## Step 2: Get Your Free Gemini API Key

1. Go to [aistudio.google.com/apikey](https://aistudio.google.com/apikey)
2. Sign in with a Google account
3. Click **Create API Key**
4. Copy it. That's your `GEMINI_API_KEY`.

Gemini has a **free tier** (no credit card needed): 1,500 requests/day with `gemini-2.0-flash`.

---

## Step 3: Deploy on Railway

1. Go to [railway.app](https://railway.app) and sign up (free tier works)
2. Push this folder to a GitHub repo → **New Project → Deploy from GitHub repo**
3. In Railway → **Variables**, add:
   ```
   TELEGRAM_TOKEN=your_token
   GEMINI_API_KEY=your_key
   YOUR_CHAT_ID=       ← leave blank for now
   TZ=America/Sao_Paulo
   ```
4. Deploy. Railway will run `npm start`.

**Getting YOUR_CHAT_ID:**
- Once deployed, message your bot `/start` on Telegram
- The bot replies with your chat ID
- Add it to Railway Variables → auto-redeploys

---

## Step 4: Run Locally (for testing)

```bash
npm install
cp .env.example .env
# Edit .env with your keys
npm start
```

---

## Commands

| Command | What it does |
|---|---|
| `/start` | Shows your chat ID |
| `/memory` | Shows what Luke remembers about you |
| `/persona` | View your current persona |
| `/persona name YourName` | Set your name |
| `/persona details [info]` | Set your persona details (replaces all) |
| `/persona add [info]` | Append to existing persona details |
| `/persona clear` | Clear persona details |
| `/lorebook` | List all lorebook entries |
| `/lorebook add [entry]` | Add a canon in-universe fact |
| `/lorebook remove [number]` | Remove entry by number |
| `/lorebook clear` | Wipe all lorebook entries |

---

## How to Use /persona

Tell Luke about you! This goes into his system prompt so he always knows.

```
/persona name Sofia
/persona details 19 years old, studying medicine, Brazilian, introverted,
loves horror movies, has a cat named Nyx, hates mornings
```

Or add things over time:
```
/persona add recently failed an exam and is stressed about it
/persona add her favorite color is green
```

---

## How to Use /lorebook

Set in-universe canon facts that Luke treats as absolute truth.

```
/lorebook add Thalia is back at camp full time and is dating Reyna
/lorebook add There's a new prophecy and a quest is being planned
/lorebook add Nico just got his own cabin (Hades cabin)
/lorebook add Annabeth left for college in San Francisco but visits camp
```

---

## Sending Photos

Just send any photo in the chat — with or without a caption. Luke will react naturally in character.

---

## Proactive Message Schedule (São Paulo time)

| Message | Time | Frequency |
|---|---|---|
| Morning text | 9:00 AM | Every day |
| Random check-in | 2pm, 5pm, or 8pm | ~40% chance each slot |
| Late night text | 11:00 PM | ~25% chance |

Luke still thinks he's texting from Camp Half-Blood — the timezone only affects *when* messages fire on your clock.

---

## Costs

- **Railway**: Free tier (500 hours/month)
- **Gemini API**: Free (1,500 req/day on `gemini-2.0-flash`)
- **Telegram Bot API**: Free

Effectively **$0/month** for personal use.
