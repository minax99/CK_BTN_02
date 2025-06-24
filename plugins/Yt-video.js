const { cmd } = require("../lib/command");
const yts = require("yt-search");
const play = require("play-dl");
const axios = require("axios");
const cache = new Map();
let connRef = null;

cmd({
  pattern: "ytv",
  alias: ["video", "ytvideo"],
  desc: "Search and download YouTube videos",
  react: "🎥",
  category: "download",
  filename: __filename,
}, async (conn, mek, m, { from, args, reply }) => {
  try {
    connRef = conn;
    const query = args.join(" ").trim();
    if (!query) return reply("📽️ Provide a search term or YouTube link!");

    // Search videos on YouTube
    const search = await yts(query);
    if (!search.videos.length) return reply("❌ No videos found!");

    const results = search.videos.slice(0, 10);
    const rows = results.map((v, i) => ({
      title: v.title.length > 40 ? v.title.slice(0, 40) + "…" : v.title,
      description: `${v.timestamp} | ${v.author.name}`,
      rowId: `vid_${i}`,
    }));

    cache.set(from, results);

    const listMsg = {
      text: "*🎥 Select a video to download:*",
      footer: "© Gojo | YouTube Video Downloader",
      title: "Search Results",
      buttonText: "View Videos",
      sections: [{ title: "Videos", rows }],
    };

    await conn.sendMessage(from, listMsg, { quoted: mek });
  } catch (e) {
    console.error("ytv search error:", e);
    reply("❌ Something went wrong during search.");
  }
});

if (!global.__ytv_handler) {
  global.__ytv_handler = true;

  connRef?.ev.on("messages.upsert", async ({ messages }) => {
    const msg = messages?.[0];
    if (!msg?.key || !msg.message) return;

    const sel = msg.message.listResponseMessage?.singleSelectReply?.selectedRowId;
    if (!sel || !sel.startsWith("vid_")) return;

    const chat = msg.key.remoteJid;
    const index = Number(sel.replace("vid_", ""));
    const list = cache.get(chat);

    if (!list || !list[index]) {
      await connRef.sendMessage(chat, { text: "❌ Session expired. Please search again." }, { quoted: msg });
      return;
    }

    const videoInfo = list[index];

    try {
      await connRef.sendMessage(chat, { react: { text: "⏬", key: msg.key } });

      // Get video streams with play-dl
      const info = await play.video_info(videoInfo.url);
      const format = play.chooseFormat(info.formats, { quality: "720", filter: "audioandvideo" });

      if (!format || !format.url) {
        await connRef.sendMessage(chat, { text: "❌ Unable to get download URL!" }, { quoted: msg });
        return;
      }

      // Download video buffer
      const videoBufferResponse = await axios.get(format.url, { responseType: "arraybuffer" });

      await connRef.sendMessage(chat, {
        video: videoBufferResponse.data,
        mimetype: "video/mp4",
        fileName: `${videoInfo.title}.mp4`,
        caption: `🎥 *${videoInfo.title}*\nSource: ${videoInfo.url}\n_Powered by Gojo_`,
      }, { quoted: msg });

      await connRef.sendMessage(chat, { react: { text: "✅", key: msg.key } });
    } catch (e) {
      console.error("ytv download error:", e);
      await connRef.sendMessage(chat, { text: "❌ Failed to download the video." }, { quoted: msg });
      await connRef.sendMessage(chat, { react: { text: "❌", key: msg.key } });
    }
  });
}
