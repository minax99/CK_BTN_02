const { cmd } = require("../lib/command");
const yts = require("yt-search");
const { ytmp4 } = require("@vreden/youtube_scraper");
const cache = new Map();
let connRef = null;

cmd({
  pattern: "ytv",
  alias: ["video", "yts"],
  desc: "Search and download YouTube videos with quality selection.",
  react: "📽️",
  category: "videos",
  filename: __filename,
}, async (conn, mek, m, { from, args, reply }) => {
  try {
    connRef = conn;
    const query = args.join(" ").trim();
    if (!query) {
      await conn.sendMessage(from, { react: { text: "❌", key: mek.key }});
      return reply("📽️ *Video name dena!* \nตัวอย่างเช่น: `.ytv Believer`");
    }

    await conn.sendMessage(from, { react: { text: "🔍", key: mek.key }});

    const search = await yts(query);
    const results = search.videos.slice(0, 10);
    if (!results || results.length === 0) {
      await conn.sendMessage(from, { react: { text: "❌", key: mek.key }});
      return reply("❌ *Videos not found!*");
    }

    const rows = results.map((v, i) => ({
      title: v.title.length > 35 ? v.title.slice(0, 35) + "…" : v.title,
      description: `${v.timestamp} | ${v.author.name}`,
      rowId: `video_${i}`
    }));

    cache.set(from, results);

    const listMsg = {
      text: "*📽️ Video Search Results*\n\nSelect a video to choose quality.",
      footer: "© Gojo | Video Downloader",
      title: "🔍 Your Search Result",
      buttonText: "🎥 View Videos",
      sections: [{
        title: "Search Results",
        rows
      }]
    };

    await conn.sendMessage(from, listMsg, { quoted: mek });
    await conn.sendMessage(from, { react: { text: "✅", key: mek.key }});
  } catch (e) {
    console.error("ytv search error:", e);
    await conn.sendMessage(from, { react: { text: "❌", key: mek.key }});
    reply("*❌ ERROR: Something went wrong!*");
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

      // Handle video select from search list
      const sel = msg.message.listResponseMessage?.singleSelectReply?.selectedRowId;
      if (!sel || !sel.startsWith("video_")) return;

      const chat = msg.key.remoteJid;
      const index = Number(sel.replace("video_", ""));
      const list = cache.get(chat);
      if (!list || !list[index]) {
        await connRef.sendMessage(chat, { text: "❌ Session expired. Search again." }, { quoted: msg });
        return;
      }

      const videoInfo = list[index];

      // Send quality select list (like pastpp style)
      const qualityOptions = [
        { title: "144p", rowId: `quality_144_${index}` },
        { title: "240p", rowId: `quality_240_${index}` },
        { title: "360p", rowId: `quality_360_${index}` },
        { title: "720p", rowId: `quality_720_${index}` },
        { title: "1080p", rowId: `quality_1080_${index}` },
      ];

      const qualityList = {
        text: `*🎥 Select Quality for:* ${videoInfo.title}`,
        footer: "© Gojo | Video Downloader",
        title: "🔢 Quality Selection",
        buttonText: "📺 Select Quality",
        sections: [{
          title: "Available Qualities",
          rows: qualityOptions
        }]
      };

      await connRef.sendMessage(chat, qualityList, { quoted: msg });
    });

    connRef.ev.on("messages.upsert", async ({ messages }) => {
      const msg = messages?.[0];
      if (!msg?.key || !msg.message) return;

      // Handle quality selection replies
      const sel = msg.message.listResponseMessage?.singleSelectReply?.selectedRowId;
      if (!sel || !sel.startsWith("quality_")) return;

      const chat = msg.key.remoteJid;
      const parts = sel.split("_"); // quality_144_0
      if (parts.length !== 3) return;

      const quality = parts[1];
      const index = Number(parts[2]);
      const list = cache.get(chat);
      if (!list || !list[index]) {
        await connRef.sendMessage(chat, { text: "❌ Session expired. Search again." }, { quoted: msg });
        return;
      }

      const videoInfo = list[index];

      try {
        await connRef.sendMessage(chat, { react: { text: "⏳", key: msg.key } });

        // Fetch video download link with quality
        const data = await ytmp4(videoInfo.url, quality);

        if (!data || !data.download?.url) {
          await connRef.sendMessage(chat, { react: { text: "❌", key: msg.key } });
          return await connRef.sendMessage(chat, { text: "❌ Download link not found! Try another quality or try later." }, { quoted: msg });
        }

        await connRef.sendMessage(chat, {
          video: { url: data.download.url },
          mimetype: "video/mp4",
          fileName: `${videoInfo.title}_${quality}p.mp4`,
          caption: `🎬 *${videoInfo.title}*\n\nQuality: ${quality}p\nSource: ${videoInfo.url}\n_Powered by Gojo_`
        }, { quoted: msg });

        await connRef.sendMessage(chat, { react: { text: "✅", key: msg.key }});
      } catch (e) {
        console.error("ytv download error:", e);
        await connRef.sendMessage(chat, { react: { text: "❌", key: msg.key }});
        await connRef.sendMessage(chat, { text: "❌ Failed to download video." }, { quoted: msg });
      }
    });
  }

  wait();
}
