const { cmd } = require('../lib/command');
const yts = require('yt-search');
const axios = require('axios');

let connRef = null;
const cache = new Map();

cmd({
  pattern: "ytv",
  alias: ["ytvlist", "ytsearch"],
  desc: "Search and download YouTube videos with list picker",
  react: "🎬",
  category: "download",
  filename: __filename
}, async (conn, mek, m, { from, args, reply }) => {
  try {
    connRef = conn;

    const query = args.join(" ").trim();
    if (!query) {
      await conn.sendMessage(from, { react: { text: "❌", key: mek.key } });
      return reply("🎬 Type a video name to search!\nExample: `.ytlist Lelena`");
    }

    await conn.sendMessage(from, { react: { text: "🔍", key: mek.key } });

    const search = await yts(query);
    const results = search.videos;

    if (!Array.isArray(results) || results.length === 0) {
      await conn.sendMessage(from, { react: { text: "❌", key: mek.key } });
      return reply("❌ No videos found for your search.");
    }

    const sliced = results.slice(0, 10);

    const rows = sliced.map((v, i) => ({
      title: v.title.length > 35 ? v.title.slice(0, 35) + "…" : v.title,
      description: `${v.timestamp} | ${v.author.name}`,
      rowId: `yt_${i}`
    }));

    cache.set(from, sliced);

    const listMsg = {
      text: `*🎬 YouTube Search Results*\n\nSelect a video to download below.`,
      footer: "© Gojo | YouTube Downloader",
      title: "🔍 Your Search Result",
      buttonText: "📂 View Videos",
      sections: [{
        title: "Search Results",
        rows
      }]
    };

    await conn.sendMessage(from, listMsg, { quoted: mek });
    await conn.sendMessage(from, { react: { text: "✅", key: mek.key } });

  } catch (e) {
    console.error("ytlist error:", e);
    await conn.sendMessage(from, { react: { text: "❌", key: mek.key } });
    reply("❌ Something went wrong.");
  }
});

if (!global.__ytlist_handler) {
  global.__ytlist_handler = true;

  const { setTimeout } = require('timers');

  function wait() {
    if (!connRef) return setTimeout(wait, 500);

    connRef.ev.on("messages.upsert", async ({ messages }) => {
      const msg = messages?.[0];
      if (!msg?.key || !msg.message) return;

      const sel = msg.message.listResponseMessage?.singleSelectReply?.selectedRowId;
      if (!sel || !sel.startsWith("yt_")) return;

      const chat = msg.key.remoteJid;
      const index = Number(sel.replace("yt_", ""));
      const list = cache.get(chat);

      if (!list || !list[index]) {
        await connRef.sendMessage(chat, { text: "❌ Session expired. Please search again." }, { quoted: msg });
        return;
      }

      const video = list[index];

      try {
        await connRef.sendMessage(chat, { react: { text: "⏬", key: msg.key } });

        const api = `https://yt-api-dl.vercel.app/api/ytmp4?url=${encodeURIComponent(video.url)}`;
        const res = await axios.get(api);

        if (!res.data?.url) {
          return connRef.sendMessage(chat, { text: "❌ Download link not found!" }, { quoted: msg });
        }

        await connRef.sendMessage(chat, {
          document: { url: res.data.url },
          mimetype: 'video/mp4',
          fileName: `${video.title.slice(0, 30)}.mp4`,
          caption: `*🎬 ${video.title}*\n> Duration: ${video.timestamp}\n> Author: ${video.author.name}\n\n© Gojo YouTube Downloader`
        }, { quoted: msg });

        await connRef.sendMessage(chat, { react: { text: "✅", key: msg.key } });

      } catch (e) {
        console.error("ytlist download error:", e);
        await connRef.sendMessage(chat, { text: "❌ Failed to download the video." }, { quoted: msg });
        await connRef.sendMessage(chat, { react: { text: "❌", key: msg.key } });
      }
    });
  }

  wait();
}
