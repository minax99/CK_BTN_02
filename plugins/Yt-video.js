const { cmd } = require("../lib/command");
const yts = require("yt-search");
const axios = require("axios");

const cache = new Map();
let connRef = null;

cmd({
  pattern: "ytv",
  alias: ["video", "ytvideo"],
  desc: "Search and download YouTube Videos with list menu",
  react: "🎬",
  category: "downloads",
  filename: __filename,
}, async (conn, mek, m, { from, args, reply }) => {
  try {
    connRef = conn;
    const query = args.join(" ").trim();
    if (!query) return reply("🔍 *ගීතය හෝ වීඩියෝවක් සෙවීමට නමක් දෙන්න!*");

    await conn.sendMessage(from, { react: { text: "🔍", key: mek.key } });

    const search = await yts(query);
    const results = search.videos.slice(0, 10);

    if (!results.length) {
      await conn.sendMessage(from, { react: { text: "❌", key: mek.key } });
      return reply("❌ වීඩියෝවක් හමු නොවුණා!");
    }

    const rows = results.map((v, i) => ({
      title: v.title.length > 35 ? v.title.slice(0, 35) + "…" : v.title,
      description: `${v.timestamp} | ${v.author.name}`,
      rowId: `ytv_${i}`,
    }));

    cache.set(from, results);

    const listMsg = {
      text: "*🎥 YouTube Video Search Results*\n\nDownload එකක් තෝරන්න.",
      footer: "© Gojo | YouTube Downloader",
      title: "🔍 ඔබගේ සෙවුම් ප්‍රතිඵල",
      buttonText: "🎬 වීඩියෝ බලන්න",
      sections: [{ title: "Search Results", rows }],
    };

    await conn.sendMessage(from, listMsg, { quoted: mek });
    await conn.sendMessage(from, { react: { text: "✅", key: mek.key } });
  } catch (e) {
    console.error("ytv search error:", e);
    reply("❌ සෙවුමේදී දෝෂයක්.");
  }
});

if (!global.__ytv_list_handler) {
  global.__ytv_list_handler = true;

  const { setTimeout } = require("timers");

  function wait() {
    if (!connRef) return setTimeout(wait, 500);

    connRef.ev.on("messages.upsert", async ({ messages }) => {
      const msg = messages?.[0];
      if (!msg?.key || !msg.message) return;

      const sel = msg.message.listResponseMessage?.singleSelectReply?.selectedRowId;
      if (!sel || !sel.startsWith("ytv_")) return;

      const chat = msg.key.remoteJid;
      const index = Number(sel.replace("ytv_", ""));
      const list = cache.get(chat);
      if (!list || !list[index]) {
        await connRef.sendMessage(chat, { text: "❌ Session expired. Search again." }, { quoted: msg });
        return;
      }

      const info = list[index];
      await connRef.sendMessage(chat, { react: { text: "⏬", key: msg.key } });

      try {
        // Alternative Reliable API Example:
        const apiRes = await axios.get(`https://youtube-media-downloader.vercel.app/api/ytv?url=${encodeURIComponent(info.url)}`);
        
        if (!apiRes.data?.url) {
          return connRef.sendMessage(chat, { text: "❌ Download Link Not Found!" }, { quoted: msg });
        }

        await connRef.sendMessage(chat, {
          video: { url: apiRes.data.url },
          caption: `🎬 *${info.title}*\n\n📺 Source: ${info.url}\n_Powered by Gojo_`,
        }, { quoted: msg });

        await connRef.sendMessage(chat, { react: { text: "✅", key: msg.key } });
      } catch (e) {
        console.error("ytv download error:", e);
        await connRef.sendMessage(chat, { text: "❌ වීඩියෝව Download කරන්න බැරි වුණා!" }, { quoted: msg });
        await connRef.sendMessage(chat, { react: { text: "❌", key: msg.key } });
      }
    });
  }

  wait();
}
