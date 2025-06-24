const { cmd } = require('../lib/command');
const yts = require('yt-search');
const { fetchJson } = require('../lib/functions');

const cache = new Map();
let connRef = null;

cmd({
  pattern: "video",
  alias: ["ytv", "ytvideo"],
  desc: "Search and download YouTube videos with button-based quality picker",
  react: "🎬",
  category: "download",
  filename: __filename
}, async (conn, mek, m, { from, args, q, reply }) => {
  try {
    connRef = conn;

    const query = args.join(" ").trim();
    if (!query) return reply("🎬 *Please provide a YouTube name or link!*");

    await conn.sendMessage(from, { react: { text: "🔍", key: mek.key } });

    const search = await yts(query);
    const video = search.videos[0];

    if (!video) return reply("❌ *No video found!*");

    cache.set(from, video); // Store video details per chat

    const caption = `*🎬 ${video.title}*\n\n` +
      `🕰 *Duration:* ${video.timestamp}\n` +
      `👀 *Views:* ${video.views}\n` +
      `📅 *Uploaded:* ${video.ago}\n\n` +
      `🔢 *Select Quality to Download:*`;

    const buttons = [
      { buttonId: 'yt360', buttonText: { displayText: '360P' }, type: 1 },
      { buttonId: 'yt480', buttonText: { displayText: '480P' }, type: 1 },
      { buttonId: 'yt720', buttonText: { displayText: '720P' }, type: 1 },
      { buttonId: 'yt1080', buttonText: { displayText: '1080P' }, type: 1 },
    ];

    await conn.sendMessage(from, {
      image: { url: video.thumbnail },
      caption,
      buttons,
      footer: "© Gojo Video Downloader"
    }, { quoted: mek });

  } catch (e) {
    console.error("video error:", e);
    reply("❌ Something went wrong.");
  }
});

if (!global.__ytvideo_button_handler) {
  global.__ytvideo_button_handler = true;

  function wait() {
    if (!connRef) return setTimeout(wait, 500);

    connRef.ev.on("messages.upsert", async ({ messages }) => {
      const msg = messages?.[0];
      if (!msg?.key || !msg.message) return;

      const btnID = msg.message?.buttonsResponseMessage?.selectedButtonId;
      if (!btnID || !btnID.startsWith("yt")) return;

      const chat = msg.key.remoteJid;
      const video = cache.get(chat);
      if (!video) return;

      const quality = btnID.replace("yt", ""); // 360, 480, etc.

      await connRef.sendMessage(chat, { react: { text: "⬇️", key: msg.key } });

      const api = `https://sadiya-tech-apis.vercel.app/download/ytdl?url=${encodeURIComponent(video.url)}&format=${quality}&apikey=sadiya`;
      const res = await fetchJson(api);

      if (!res.result?.download) {
        return connRef.sendMessage(chat, { text: "❌ Download link not found." }, { quoted: msg });
      }

      await connRef.sendMessage(chat, {
        document: { url: res.result.download },
        mimetype: "video/mp4",
        fileName: `${res.result.title}-${quality}p.mp4`,
        caption: `*🎬 ${res.result.title}*\n> *${quality}P*\n\n© Gojo Video Downloader`
      }, { quoted: msg });

      await connRef.sendMessage(chat, { react: { text: "✅", key: msg.key } });
    });
  }

  wait();
}
