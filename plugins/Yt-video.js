const { cmd } = require("../lib/command");
const yts = require("yt-search");
const { ytmp4 } = require("@vreden/youtube_scraper");
const axios = require("axios");
const fs = require("fs").promises;
const path = require("path");
const os = require("os");

const cache = new Map();
let connRef = null;

// Temp download to fix corrupt headers
async function reUploadToTemp(url) {
  try {
    const tempPath = path.join(os.tmpdir(), `vid_${Date.now()}.mp4`);
    const response = await axios({
      method: "get",
      url,
      responseType: "stream",
      timeout: 30000,
    });

    const writer = require("fs").createWriteStream(tempPath);
    response.data.pipe(writer);

    await new Promise((resolve, reject) => {
      writer.on("finish", resolve);
      writer.on("error", reject);
    });

    return tempPath;
  } catch (err) {
    console.error("Download failed:", err.message);
    return null;
  }
}

cmd({
  pattern: "songdoc",
  alias: ["songdocument", "viddoc"],
  desc: "Search and download video as document.",
  react: "🎬",
  category: "music",
  filename: __filename,
}, async (conn, mek, m, { from, args, reply }) => {
  try {
    connRef = conn;

    const query = args.join(" ").trim();
    if (!query) {
      await conn.sendMessage(from, { react: { text: "❌", key: mek.key }});
      return reply("🎬 *Video Name Denna!*\nตัวอย่างเช่น: `.songdoc Believer`");
    }

    await conn.sendMessage(from, { react: { text: "🔍", key: mek.key }});

    const search = await yts(query);
    const results = search.videos.slice(0, 10);

    if (!results || results.length === 0) {
      await conn.sendMessage(from, { react: { text: "❌", key: mek.key }});
      return reply("❌ *Video එකක් හමු නොවුණා!*.");
    }

    const rows = results.map((v, i) => ({
      title: v.title.length > 35 ? v.title.slice(0, 35) + "…" : v.title,
      description: `${v.timestamp} | ${v.author.name}`,
      rowId: `songdoc_${i}`
    }));

    cache.set(from, results);

    const listMsg = {
      text: "*🎬 Video Search Results*\n\nSelect a video to download as document.",
      footer: "© Gojo | Video Downloader",
      title: "🔍 Your Search Result",
      buttonText: "📂 View Videos",
      sections: [{
        title: "Search Results",
        rows,
      }],
    };

    await conn.sendMessage(from, listMsg, { quoted: mek });
    await conn.sendMessage(from, { react: { text: "✅", key: mek.key }});
  } catch (e) {
    console.error("songdoc error:", e);
    await conn.sendMessage(from, { react: { text: "❌", key: mek.key }});
    reply("*❌ ERROR: Something went wrong!*");
  }
});

if (!global.__songdoc_list_handler) {
  global.__songdoc_list_handler = true;

  const { setTimeout } = require("timers");

  function wait() {
    if (!connRef) return setTimeout(wait, 500);

    connRef.ev.on("messages.upsert", async ({ messages }) => {
      const msg = messages?.[0];
      if (!msg?.key || !msg.message) return;

      const sel = msg.message.listResponseMessage?.singleSelectReply?.selectedRowId;
      if (!sel || !sel.startsWith("songdoc_")) return;

      const chat = msg.key.remoteJid;
      const index = Number(sel.replace("songdoc_", ""));
      const list = cache.get(chat);

      if (!list || !list[index]) {
        await connRef.sendMessage(chat, { text: "❌ Session expired. Search again." }, { quoted: msg });
        return;
      }

      const info = list[index];

      try {
        await connRef.sendMessage(chat, { react: { text: "⏬", key: msg.key }});

        const videoData = await ytmp4(info.url, "360");
        if (!videoData?.download?.url) {
          return connRef.sendMessage(chat, { text: "❌ Download link not found!" }, { quoted: msg });
        }

        const filePath = await reUploadToTemp(videoData.download.url);
        if (!filePath) {
          return connRef.sendMessage(chat, { text: "❌ Failed to process video." }, { quoted: msg });
        }

        await connRef.sendMessage(chat, {
          document: { url: filePath },
          mimetype: "video/mp4",
          fileName: `${info.title}.mp4`,
          caption: `*🎬 ${info.title}*\n\nSource: ${info.url}\n_Powered by Gojo_`,
        }, { quoted: msg });

        await connRef.sendMessage(chat, { react: { text: "✅", key: msg.key }});

        await fs.unlink(filePath).catch(() => {});
      } catch (e) {
        console.error("songdoc download error:", e);
        await connRef.sendMessage(chat, { text: "❌ Failed to download." }, { quoted: msg });
        await connRef.sendMessage(chat, { react: { text: "❌", key: msg.key }});
      }
    });
  }

  wait();
}
