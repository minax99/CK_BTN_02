const { cmd } = require("../lib/command");
const yts = require("yt-search");
const ytdl = require("ytdl-core");
const fs = require("fs");
const path = require("path");
const os = require("os");

const cache = new Map(); // chatId → video list
let connRef = null;

cmd({
  pattern: "ytv",
  alias: ["video"],
  react: "🎥",
  desc: "Search and download YouTube videos.",
  category: "download",
  filename: __filename,
}, async (conn, mek, m, { from, args, reply }) => {
  try {
    connRef = conn;

    const query = args.join(" ").trim();
    if (!query) {
      await conn.sendMessage(from, { react: { text: "❌", key: mek.key }});
      return reply("❌ Please provide a search term or YouTube URL!\nExample: `.ytv Believer`");
    }

    await conn.sendMessage(from, { react: { text: "🔍", key: mek.key }});

    const search = await yts(query);
    if (!search.videos || search.videos.length === 0) {
      await conn.sendMessage(from, { react: { text: "❌", key: mek.key }});
      return reply("❌ No videos found for your query.");
    }

    const videos = search.videos.slice(0, 10);
    cache.set(from, videos);

    const rows = videos.map((v, i) => ({
      title: v.title.length > 35 ? v.title.slice(0, 35) + "…" : v.title,
      description: `${v.timestamp} | ${v.author.name}`,
      rowId: `ytv_${i}`
    }));

    const listMsg = {
      text: "*🎥 YouTube Video Search Results*\n\nSelect a video to download.",
      footer: "© Gojo | YouTube Downloader",
      title: "🔍 Search Results",
      buttonText: "📹 View Videos",
      sections: [{
        title: "Videos",
        rows
      }]
    };

    await conn.sendMessage(from, listMsg, { quoted: mek });
    await conn.sendMessage(from, { react: { text: "✅", key: mek.key }});
  } catch (e) {
    console.error("ytv search error:", e);
    await conn.sendMessage(from, { react: { text: "❌", key: mek.key }});
    reply("❌ Error occurred while searching videos.");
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

      // Check for list selection
      const sel = msg.message.listResponseMessage?.singleSelectReply?.selectedRowId;
      if (!sel || !sel.startsWith("ytv_")) return;

      const chat = msg.key.remoteJid;
      const index = Number(sel.replace("ytv_", ""));
      const list = cache.get(chat);

      if (!list || !list[index]) {
        await connRef.sendMessage(chat, { text: "❌ Session expired. Please search again." }, { quoted: msg });
        return;
      }

      const videoInfo = list[index];

      try {
        await connRef.sendMessage(chat, { react: { text: "⏬", key: msg.key }});

        // Get video info with ytdl-core
        const info = await ytdl.getInfo(videoInfo.url);

        // Filter formats with video+audio and under 16MB
        const formats = ytdl.filterFormats(info.formats, "videoandaudio")
          .filter(f => f.contentLength && Number(f.contentLength) < 16 * 1024 * 1024);

        let format = formats.sort((a, b) => Number(b.contentLength) - Number(a.contentLength))[0];
        if (!format) {
          // fallback: smallest video+audio format
          format = ytdl.filterFormats(info.formats, "videoandaudio")[0];
          if (!format) throw new Error("No suitable video format found.");
        }

        // Download video to temp file
        const tempFilePath = path.join(os.tmpdir(), `${info.videoDetails.videoId}.mp4`);
        const videoStream = ytdl.downloadFromInfo(info, { format });

        await new Promise((resolve, reject) => {
          const writeStream = fs.createWriteStream(tempFilePath);
          videoStream.pipe(writeStream);

          writeStream.on("finish", resolve);
          writeStream.on("error", reject);
          videoStream.on("error", reject);
        });

        // Send video file
        await connRef.sendMessage(chat, {
          video: fs.createReadStream(tempFilePath),
          caption: `🎥 *${info.videoDetails.title}*\n\n_Powered by Gojo_`
        }, { quoted: msg });

        // Delete temp file
        fs.unlinkSync(tempFilePath);

        await connRef.sendMessage(chat, { react: { text: "✅", key: msg.key }});
      } catch (e) {
        console.error("ytv download error:", e);
        await connRef.sendMessage(chat, { text: "❌ Failed to download video." }, { quoted: msg });
        await connRef.sendMessage(chat, { react: { text: "❌", key: msg.key }});
      }
    });
  }

  wait();
}
