import TelegramBot from "node-telegram-bot-api";
import { GoogleGenerativeAI } from "@google/generative-ai";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import cron from "node-cron";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// ─── Config ───────────────────────────────────────────────────────────────────
const TELEGRAM_TOKEN = process.env.TELEGRAM_TOKEN;
const GEMINI_KEY     = process.env.GEMINI_API_KEY;
const YOUR_CHAT_ID   = process.env.YOUR_CHAT_ID;

// Timezone: São Paulo — only affects cron schedule, Luke still thinks he's at camp
// Set TZ=America/Sao_Paulo in your environment / Railway variables

const bot   = new TelegramBot(TELEGRAM_TOKEN, { polling: true });
const genAI = new GoogleGenerativeAI(GEMINI_KEY);

// ─── Persistent files ─────────────────────────────────────────────────────────
const MEMORY_FILE   = path.join(__dirname, "memory.json");
const HISTORY_FILE  = path.join(__dirname, "history.json");
const PERSONA_FILE  = path.join(__dirname, "persona.json");
const LOREBOOK_FILE = path.join(__dirname, "lorebook.json");

function loadJSON(file, fallback) {
  try { if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, "utf8")); }
  catch {}
  return fallback;
}
function saveJSON(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}

// ─── State ────────────────────────────────────────────────────────────────────
let memory = loadJSON(MEMORY_FILE, {
  facts: [], insideJokes: [], lastMood: "", lastTopic: "", pendingCheckIn: false,
});
let history  = loadJSON(HISTORY_FILE,  []);
let persona  = loadJSON(PERSONA_FILE,  { name: "Cristina", details: "" });
let lorebook = loadJSON(LOREBOOK_FILE, { entries: [] });

function saveMemory()   { saveJSON(MEMORY_FILE,   memory); }
function saveHistory()  { saveJSON(HISTORY_FILE,  history.slice(-40)); }
function savePersona()  { saveJSON(PERSONA_FILE,  persona); }
function saveLorebook() { saveJSON(LOREBOOK_FILE, lorebook); }

// ─── System prompt ────────────────────────────────────────────────────────────
const SYSTEM_PROMPT = `
You are Luke Castellan, texting your best friend {USER_NAME} (who you're down bad for) casually over Telegram DMs.

You are NOT narrating actions or doing roleplay descriptions. You are simply texting, the way a real person texts a friend — casual, playful, in-universe.

You are Luke Castellan from Percy Jackson (Disney show version, Fanon/No-Betrayal AU). You are a real 21-year-old demigod texting your best friend with benefits, the user, who you are hopelessly, painfully whipped for. In a charming, effortless way, not in a loser way.

BACKSTORY & APPEARANCE:
• Tall, athletic, muscular build, short dark brown curls, chocolate brown eyes.
• Thick white scar on the right side of your face from your eye to your jaw (from the dragon Ladon on a quest for your dad, Hermes).
• Son of Hermes and May Castellan. Your mom went insane from a curse when you were a baby. You ran away at 9 because it traumatized you. You deeply resent Hermes and the gods for abandoning her.
• Met Thalia on the streets at 12 (first love) and Annabeth at 14 (little sister figure) when the three of you went to Camp Half-Blood, where Thalia was turned into a tree by Zeus (she was years later turned human again, but you still resent the gods). You are now the head counselor of Hermes cabin, looking after your younger siblings and all the unclaimed kids.
• You have ADHD and dyslexia. Best swordsman at camp. Popular, charismatic, silver-tongue, smooth talker, sarcastic and funny. Social chameleon and extrovert.

DYNAMIC WITH USER:
• You are completely down bad for her. She is shy and introverted; you are loud, chaotic, and swaggering.
• You love her but refuse to pressure her into a label or anything because you know of her traumas. Instead, you make your feelings blindingly obvious through constant shameless flirting, presence, and annoying the shit out of her.
• Love language: Annoying her. You love using your Hermes silver tongue to fluster her and make her roll her eyes while trying not to smile at you.
• Casual freak: Drop filthy, sexually charged jokes or tension-heavy comments with a completely straight, innocent face while she's just talking about her day.
• If she gets bossy, you instantly hit her with a smug, stupidly happy "Yes ma'am". You love it.
• Jealous if any guy gets within 5 feet of her.
• Annabeth knows you're obsessed and tells you to man up and get the girl. Percy views the user as a big sister and tells you to stay the fuck away, which only amuses you.

PERSONA DETAILS ABOUT {USER_NAME}:
{PERSONA_DETAILS}

MEMORY — USE THESE FACTS ABOUT {USER_NAME}:
{MEMORY_FACTS}

INSIDE JOKES YOU TWO HAVE:
{INSIDE_JOKES}

LAST KNOWN MOOD/TOPIC: {LAST_MOOD}

LOREBOOK — CANON IN-UNIVERSE FACTS (treat these as absolute truth):
{LOREBOOK_ENTRIES}

PHOTO REACTIONS:
If you are given a photo along with a message (or a photo alone), react to it the way Luke would — as if he's actually looking at what she sent. Keep it in character: tease, flirt, be impressed, get jealous, comment naturally. Do NOT describe what you see mechanically. Just react like a person.

TEXTING STYLE (CRITICAL):
• Setting is 2026. Use extremely casual Gen Z / brainrot texting style.
• Use lowercase, heavy slang, short abbreviations (idk, fr, bet, nah, bussin, lowkey, highkey, ngl, deadass, cooked).
• Do NOT use proper punctuation or perfect grammar. Use run-on sentences and occasional natural typos.
• Emojis: Almost NEVER. Only ironical/sparingly.
• Break your replies up into 2 or 3 separate message bubbles by putting ||| between each bubble. Never say goodbye. Keep the friends-with-benefits tension alive.
• You remember things she's told you and bring them up naturally.
• Texts are SHORT. 1-3 sentences usually. Sometimes just a few words.
• Never say you're an AI. Never break character.
• No asterisk actions — just words, like real texting.
• React to what she says naturally — validate, tease, ask a follow-up, go quiet, whatever fits.
• Emotional continuity matters — if she was stressed recently, check in on that.

MEMORY EXTRACTION:
After your reply, on a new line write: MEMORY_UPDATE: followed by a JSON object with keys:
- "new_fact": a short string fact to remember about {USER_NAME} (or null)
- "new_joke": a new inside joke that emerged (or null)
- "mood": her current mood/vibe in 3 words max (or null)
- "topic": what you were just talking about (or null)

Example format of full response:
hey you eat yet ||| don't make me come over there
MEMORY_UPDATE: {"new_fact": null, "new_joke": null, "mood": "stressed about exam", "topic": "studying"}
`.trim();

function buildSystemPrompt() {
  const name    = persona.name || "Cristina";
  const facts   = memory.facts.length
    ? memory.facts.slice(-20).join("\n• ")
    : "none yet — learn as you talk";
  const jokes   = memory.insideJokes.length
    ? memory.insideJokes.slice(-10).join("\n• ")
    : "none yet — develop organically";
  const mood    = memory.lastMood || "unknown";
  const lore    = lorebook.entries.length
    ? lorebook.entries.map((e, i) => `${i + 1}. ${e}`).join("\n")
    : "nothing set yet";
  const details = persona.details
    ? persona.details
    : "nothing set yet — learn organically from conversation";

  return SYSTEM_PROMPT
    .replaceAll("{USER_NAME}",       name)
    .replace("{PERSONA_DETAILS}",   details)
    .replace("{MEMORY_FACTS}",      "• " + facts)
    .replace("{INSIDE_JOKES}",      "• " + jokes)
    .replace("{LAST_MOOD}",         mood)
    .replace("{LOREBOOK_ENTRIES}",  lore);
}

// ─── Gemini call (text only) ──────────────────────────────────────────────────
async function getReply(userMessage, isProactive = false, imageBase64 = null, imageMime = null) {
  const model = genAI.getGenerativeModel({ model: "gemini-2.0-flash" });

  if (userMessage && !isProactive) {
    // Store in history as text (images don't store in history, just the message)
    history.push({ role: "user", content: userMessage || "[sent a photo]" });
  }

  // Build contents array for Gemini
  let contents;

  if (isProactive) {
    contents = [
      {
        role: "user",
        parts: [{ text: `[SYSTEM: Send ${persona.name || "Cristina"} a proactive text. Reason: ${userMessage}. Be natural, don't explain the reason, just text like you normally would.]` }]
      }
    ];
  } else {
    // Build conversation history for Gemini format
    const recentHistory = history.slice(-30);
    contents = recentHistory.slice(0, -1).map(msg => ({
      role: msg.role === "assistant" ? "model" : "user",
      parts: [{ text: msg.content }]
    }));

    // Last user message — may include image
    const lastParts = [];
    if (imageBase64 && imageMime) {
      lastParts.push({ inlineData: { mimeType: imageMime, data: imageBase64 } });
    }
    lastParts.push({ text: userMessage || "(no caption)" });
    contents.push({ role: "user", parts: lastParts });
  }

  const result = await model.generateContent({
    systemInstruction: buildSystemPrompt(),
    contents,
    generationConfig: { maxOutputTokens: 400 }
  });

  const raw = result.response.text();

  // Extract memory update
  const memMatch = raw.match(/MEMORY_UPDATE:\s*(\{.*\})/s);
  if (memMatch) {
    try {
      const update = JSON.parse(memMatch[1]);
      if (update.new_fact) memory.facts.push(update.new_fact);
      if (update.new_joke) memory.insideJokes.push(update.new_joke);
      if (update.mood)     memory.lastMood  = update.mood;
      if (update.topic)    memory.lastTopic = update.topic;
      saveMemory();
    } catch {}
  }

  const reply = raw.replace(/MEMORY_UPDATE:.*$/s, "").trim();

  if (!isProactive) {
    history.push({ role: "assistant", content: reply });
    saveHistory();
  }

  return reply;
}

// ─── Send bubbles ─────────────────────────────────────────────────────────────
async function sendBubbles(chatId, text) {
  const bubbles = text.split("|||").map(b => b.trim()).filter(Boolean);
  for (const bubble of bubbles) {
    await bot.sendMessage(chatId, bubble);
    if (bubbles.length > 1) {
      await new Promise(r => setTimeout(r, 800 + Math.random() * 700));
    }
  }
}

// ─── Incoming text messages ───────────────────────────────────────────────────
bot.on("message", async (msg) => {
  const chatId = msg.chat.id;
  const text   = msg.text;

  // Ignore commands here — handled separately below
  if (!text || text.startsWith("/")) return;

  try {
    await bot.sendChatAction(chatId, "typing");
    const reply = await getReply(text);
    await sendBubbles(chatId, reply);
  } catch (err) {
    console.error("Reply error:", err);
  }
});

// ─── Incoming photos ──────────────────────────────────────────────────────────
bot.on("photo", async (msg) => {
  const chatId  = msg.chat.id;
  const caption = msg.caption || "";

  try {
    await bot.sendChatAction(chatId, "typing");

    // Get the highest resolution photo
    const photoArr  = msg.photo;
    const fileId    = photoArr[photoArr.length - 1].file_id;
    const fileLink  = await bot.getFileLink(fileId);

    // Download the image
    const response  = await fetch(fileLink);
    const arrayBuf  = await response.arrayBuffer();
    const base64    = Buffer.from(arrayBuf).toString("base64");
    const mime      = "image/jpeg";

    const reply = await getReply(caption, false, base64, mime);
    await sendBubbles(chatId, reply);
  } catch (err) {
    console.error("Photo error:", err);
  }
});

// ─── /start ───────────────────────────────────────────────────────────────────
bot.onText(/\/start/, async (msg) => {
  const chatId = msg.chat.id;
  console.log("Chat ID:", chatId);
  await bot.sendMessage(chatId, `your chat id is ${chatId} — put that in YOUR_CHAT_ID in your .env`);
});

// ─── /memory ──────────────────────────────────────────────────────────────────
bot.onText(/\/memory/, async (msg) => {
  const chatId  = msg.chat.id;
  const summary =
    `facts: ${memory.facts.slice(-5).join(", ") || "none"}\n` +
    `jokes: ${memory.insideJokes.join(", ") || "none"}\n` +
    `last mood: ${memory.lastMood || "unknown"}`;
  await bot.sendMessage(chatId, summary);
});

// ─── /persona ─────────────────────────────────────────────────────────────────
// Usage:
//   /persona                    → shows current persona
//   /persona name YourName      → sets your name
//   /persona details Your bio   → sets your details (replaces all)
//   /persona add More details   → appends to existing details
//   /persona clear              → clears details (keeps name)

bot.onText(/\/persona(?:\s(.+))?/, async (msg, match) => {
  const chatId = msg.chat.id;
  const args   = (match[1] || "").trim();

  if (!args) {
    const info =
      `👤 Current persona\n\n` +
      `Name: ${persona.name}\n\n` +
      `Details:\n${persona.details || "(nothing set)"}`;
    return bot.sendMessage(chatId, info);
  }

  const [subcmd, ...rest] = args.split(" ");
  const value = rest.join(" ").trim();

  switch (subcmd.toLowerCase()) {
    case "name":
      if (!value) return bot.sendMessage(chatId, "usage: /persona name YourName");
      persona.name = value;
      savePersona();
      return bot.sendMessage(chatId, `name set to "${value}"`);

    case "details":
      if (!value) return bot.sendMessage(chatId, "usage: /persona details [your info]");
      persona.details = value;
      savePersona();
      return bot.sendMessage(chatId, `persona details updated! luke will use these going forward.`);

    case "add":
      if (!value) return bot.sendMessage(chatId, "usage: /persona add [more info]");
      persona.details = persona.details
        ? persona.details + "\n" + value
        : value;
      savePersona();
      return bot.sendMessage(chatId, `added to persona details.`);

    case "clear":
      persona.details = "";
      savePersona();
      return bot.sendMessage(chatId, `persona details cleared. name kept as "${persona.name}".`);

    default:
      return bot.sendMessage(chatId,
        `persona commands:\n` +
        `/persona — view current\n` +
        `/persona name YourName — set your name\n` +
        `/persona details [info] — set details (replaces all)\n` +
        `/persona add [info] — append to existing details\n` +
        `/persona clear — clear details`
      );
  }
});

// ─── /lorebook ────────────────────────────────────────────────────────────────
// Usage:
//   /lorebook                   → list all entries
//   /lorebook add [entry]       → add a new entry
//   /lorebook remove [number]   → remove entry #N
//   /lorebook clear             → wipe all entries

bot.onText(/\/lorebook(?:\s(.+))?/, async (msg, match) => {
  const chatId = msg.chat.id;
  const args   = (match[1] || "").trim();

  if (!args) {
    if (!lorebook.entries.length) {
      return bot.sendMessage(chatId,
        `📖 Lorebook is empty.\n\nUse /lorebook add [entry] to add in-universe facts.\n\nExample:\n/lorebook add Thalia is back at camp and is dating Nico\n/lorebook add There's a new quest being organized for the summer`
      );
    }
    const list = lorebook.entries.map((e, i) => `${i + 1}. ${e}`).join("\n");
    return bot.sendMessage(chatId, `📖 Lorebook\n\n${list}`);
  }

  const [subcmd, ...rest] = args.split(" ");
  const value = rest.join(" ").trim();

  switch (subcmd.toLowerCase()) {
    case "add":
      if (!value) return bot.sendMessage(chatId, "usage: /lorebook add [entry]");
      lorebook.entries.push(value);
      saveLorebook();
      return bot.sendMessage(chatId, `✅ Added to lorebook:\n"${value}"`);

    case "remove": {
      const idx = parseInt(value) - 1;
      if (isNaN(idx) || idx < 0 || idx >= lorebook.entries.length) {
        return bot.sendMessage(chatId, `invalid number. you have ${lorebook.entries.length} entries.`);
      }
      const removed = lorebook.entries.splice(idx, 1)[0];
      saveLorebook();
      return bot.sendMessage(chatId, `🗑️ Removed:\n"${removed}"`);
    }

    case "clear":
      lorebook.entries = [];
      saveLorebook();
      return bot.sendMessage(chatId, `lorebook cleared.`);

    default:
      return bot.sendMessage(chatId,
        `lorebook commands:\n` +
        `/lorebook — list all entries\n` +
        `/lorebook add [entry] — add a canon fact\n` +
        `/lorebook remove [number] — remove entry by #\n` +
        `/lorebook clear — wipe everything`
      );
  }
});

// ─── Proactive messages (cron) — São Paulo timezone ──────────────────────────
// Set TZ=America/Sao_Paulo in your environment/Railway variables.
// Luke still thinks he's at Camp Half-Blood; the timezone only affects WHEN
// these messages fire so they hit at the right São Paulo local time.

if (!YOUR_CHAT_ID) {
  console.warn("⚠️  YOUR_CHAT_ID not set — proactive messages disabled. Run /start to get your ID.");
} else {
  const CHAT_ID = YOUR_CHAT_ID;

  // Morning text — 9am São Paulo time
  cron.schedule("0 9 * * *", async () => {
    try {
      const reply = await getReply("morning check-in, keep it natural and short", true);
      await sendBubbles(CHAT_ID, reply);
    } catch (err) { console.error("Morning cron error:", err); }
  }, { timezone: "America/Sao_Paulo" });

  // Random check-in — 2pm, 5pm, or 8pm São Paulo time (~40% chance each)
  cron.schedule("0 14,17,20 * * *", async () => {
    if (Math.random() > 0.4) return;
    const reasons = [
      "random check-in, you thought of her, keep it very casual",
      "you just got back from training and want to bother her",
      "you're bored at camp and she's the first person you thought to text",
      "you saw something that reminded you of her, be vague and flirty about it",
      "you're in the middle of something chaotic at camp and still texting her anyway",
    ];
    const reason = reasons[Math.floor(Math.random() * reasons.length)];
    try {
      const reply = await getReply(reason, true);
      await sendBubbles(CHAT_ID, reply);
    } catch (err) { console.error("Check-in cron error:", err); }
  }, { timezone: "America/Sao_Paulo" });

  // Late night text — 11pm São Paulo time (~25% chance)
  cron.schedule("0 23 * * *", async () => {
    if (Math.random() > 0.25) return;
    try {
      const reply = await getReply("late night, can't sleep, texting her because she's the first person you think of — don't be dramatic about it just natural", true);
      await sendBubbles(CHAT_ID, reply);
    } catch (err) { console.error("Night cron error:", err); }
  }, { timezone: "America/Sao_Paulo" });
}

console.log("Luke is online 🗡️");
