const { cmd } = require("../lib/command");
const yts = require("yt-search");
const axios = require("axios");
const cache = new Map();
let connRef = null;

cmd({
  pattern: "ytv",
  alias: ["video", "yts"],
  desc: "Search and download YouTube videos (Udhanika API).",
  react: "📽️",
  category: "video",
  filename: __filename,
}, async (conn, mek, m, { from, args, reply }) => {
  try {
    connRef = conn;
    const query = args.join(" ").trim();

    if (!query) {
      await conn.sendMessage(from, { react: { text: "❌", key: mek.key } });
      return reply("📽️ *Video name dena!*\nExample: `.video lelena`");
    }

    await conn.sendMessage(from, { react: { text: "🔍", key: mek.key } });

    const search = await yts(query);
    const results = search.videos.slice(0, 10);

    if (!results.length) {
      await conn.sendMessage(from, { react: { text: "❌", key: mek.key } });
      return reply("❌ *No videos found!*");
    }

    const rows = results.map((v, i) => ({
      title: v.title.length > 35 ? v.title.slice(0, 35) + "…" : v.title,
      description: `${v.timestamp} | ${v.author.name}`,
      rowId: `video_${i}`,
    }));

    cache.set(from, results);

    const listMsg = {
      text: "*📽️ Video Search Results*\n\nSelect a video to download below.",
      footer: "© Gojo | Video Downloader",
      title: "🔍 Your Search Result",
      buttonText: "🎧 View Videos",
      sections: [{ title: "Search Results", rows }],
    };

    await conn.sendMessage(from, listMsg, { quoted: mek });
    await conn.sendMessage(from, { react: { text: "✅", key: mek.key } });

  } catch (e) {
    console.error("Video Search Error:", e);
    await conn.sendMessage(from, { react: { text: "❌", key: mek.key } });
    reply(`*❌ ERROR:* ${e.message || "Something went wrong!"}`);
  }
});

if (!global.__video_handler) {
  global.__video_handler = true;

  connRef.ev.on("messages.upsert", async ({ messages }) => {
    const msg = messages?.[0];
    if (!msg?.key || !msg.message) return;

    const sel = msg.message.listResponseMessage?.singleSelectReply?.selectedRowId;
    if (!sel || !sel.startsWith("video_")) return;

    const chat = msg.key.remoteJid;
    const index = Number(sel.replace("video_", ""));
    const list = cache.get(chat);

    if (!list || !list[index]) {
      await connRef.sendMessage(chat, { text: "❌ Session expired. Search again." }, { quoted: msg });
      return;
    }

    const info = list[index];

    try {
      await connRef.sendMessage(chat, { react: { text: "⏬", key: msg.key } });

      const response = await axios.get("https://udhanika.vercel.app/download", {
        params: { url: info.url },
      });

      if (!response.data || response.data.status !== "TRUE" || !response.data.download_url) {
        return await connRef.sendMessage(chat, { text: "❌ Download link not found!" }, { quoted: msg });
      }

      await connRef.sendMessage(chat, {
        video: { url: response.data.download_url },
        mimetype: "video/mp4",
        fileName: `${info.title}.mp4`,
        caption: `*📽️ ${info.title}*\n\nSource: ${info.url}\n_Powered by Gojo_`,
      }, { quoted: msg });

      cache.delete(chat);
      await connRef.sendMessage(chat, { react: { text: "✅", key: msg.key } });

    } catch (err) {
      console.error("Udhanika download error:", err);
      await connRef.sendMessage(chat, { text: "❌ Failed to download the video." }, { quoted: msg });
      await connRef.sendMessage(chat, { react: { text: "❌", key: msg.key } });
    }
  });
}
