const { cmd } = require("../lib/command");
const yts = require("yt-search");
const axios = require("axios");

let connRef = null;
const cache = new Map();

cmd({
  pattern: "ytvbutton",
  alias: ["ytvb", "ytmp4b"],
  desc: "YouTube video downloader with quality buttons",
  react: "🎬",
  category: "download",
  filename: __filename
}, async (conn, mek, m, { from, args, reply }) => {
  try {
    connRef = conn;

    const query = args.join(" ").trim();
    if (!query) {
      await conn.sendMessage(from, { react: { text: "❌", key: mek.key } });
      return reply("📌 Please type a video name or YouTube link.\nExample: `.ytvbutton never gonna give you up`");
    }

    await conn.sendMessage(from, { react: { text: "🔍", key: mek.key } });

    const search = await yts(query);
    if (!search.videos.length) {
      await conn.sendMessage(from, { react: { text: "❌", key: mek.key } });
      return reply("❌ No YouTube videos found.");
    }

    const video = search.videos[0];
    cache.set(from, video);

    const rows = [
      { title: "🎥 144p", description: "Low quality (fast download)", rowId: "ytv_144" },
      { title: "🎥 240p", description: "Standard quality", rowId: "ytv_240" },
      { title: "🎥 360p", description: "Good for mobile", rowId: "ytv_360" },
      { title: "🎥 720p", description: "HD quality", rowId: "ytv_720" },
      { title: "🎥 1080p", description: "Full HD", rowId: "ytv_1080" }
    ];

    const listMsg = {
      text: `*🎬 ${video.title}*\nSelect the quality to download.`,
      footer: "© Gojo | YouTube Downloader",
      title: "🔧 Choose Video Quality",
      buttonText: "📂 View Qualities",
      sections: [{ title: "Available Formats", rows }]
    };

    await conn.sendMessage(from, listMsg, { quoted: mek });
    await conn.sendMessage(from, { react: { text: "✅", key: mek.key } });
  } catch (e) {
    console.error("ytvbutton error:", e);
    await conn.sendMessage(from, { react: { text: "❌", key: mek.key } });
    reply("*ERROR ❗ Something went wrong.*");
  }
});

if (!global.__ytvbutton_handler) {
  global.__ytvbutton_handler = true;

  const { setTimeout } = require('timers');

  function wait() {
    if (!connRef) return setTimeout(wait, 500);

    connRef.ev.on("messages.upsert", async ({ messages }) => {
      const msg = messages?.[0];
      if (!msg?.key || !msg.message) return;

      const sel = msg.message.listResponseMessage?.singleSelectReply?.selectedRowId;
      if (!sel || !sel.startsWith("ytv_")) return;

      const chat = msg.key.remoteJid;
      const format = sel.replace("ytv_", "");
      const video = cache.get(chat);

      if (!video) {
        await connRef.sendMessage(chat, { text: "❌ Session expired. Search again." }, { quoted: msg });
        return;
      }

      try {
        await connRef.sendMessage(chat, { react: { text: "⏬", key: msg.key } });

        const apiUrl = `https://chathuraytdl.netlify.app/ytdl?url=${encodeURIComponent(video.url)}&format=${format}`;
        const res = await axios.get(apiUrl);
        const data = res.data;

        if (!data.success || !data.download_url) {
          return connRef.sendMessage(chat, { text: "❌ Download link not found." }, { quoted: msg });
        }

        await connRef.sendMessage(chat, {
          video: { url: data.download_url },
          mimetype: "video/mp4",
          caption: `🎬 *${video.title}* - ${format}p\nSource: ${video.url}`
        }, { quoted: msg });

        await connRef.sendMessage(chat, { react: { text: "✅", key: msg.key } });
      } catch (e) {
        console.error("ytvbutton download error:", e);
        await connRef.sendMessage(chat, { text: "❌ Failed to download the video." }, { quoted: msg });
        await connRef.sendMessage(chat, { react: { text: "❌", key: msg.key } });
      }
    });
  }

  wait();
}
