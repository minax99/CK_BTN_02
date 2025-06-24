const { cmd } = require("../lib/command");
const yts = require("yt-search");
const { ytmp4 } = require("@vreden/youtube_scraper");
const fs = require("fs").promises;
const path = require("path");
const os = require("os");
const axios = require("axios");

const cache = new Map();
let connRef = null;

async function downloadVideo(url) {
  const tempDir = os.tmpdir();
  const tempFile = path.join(tempDir, `video_${Date.now()}.mp4`);

  const response = await axios({
    method: "get",
    url: url,
    responseType: "stream",
    timeout: 30000
  });

  const writer = require("fs").createWriteStream(tempFile);
  response.data.pipe(writer);

  await new Promise((resolve, reject) => {
    writer.on("finish", resolve);
    writer.on("error", reject);
  });

  const stats = await fs.stat(tempFile);
  if (stats.size < 500000) { // Min 500kb size check
    await fs.unlink(tempFile).catch(() => {});
    throw new Error("Invalid video file. Size too small.");
  }

  return tempFile;
}

cmd({
  pattern: "viddoc",
  alias: ["vd", "vdoc"],
  desc: "Search and download YouTube video as Document.",
  react: "🎬",
  category: "video",
  filename: __filename,
}, async (conn, mek, m, { from, args, reply }) => {
  try {
    connRef = conn;

    const query = args.join(" ").trim();
    if (!query) {
      await conn.sendMessage(from, { react: { text: "❌", key: mek.key }});
      return reply("🎬 *Video Namak Denna!*\nตัวอย่างเช่น: `.viddoc song name`");
    }

    await conn.sendMessage(from, { react: { text: "🔍", key: mek.key }});

    const search = await yts(query);
    const results = search.videos.slice(0, 5);

    if (!results || results.length === 0) {
      await conn.sendMessage(from, { react: { text: "❌", key: mek.key }});
      return reply("❌ *Video එකක් හමු නොවුණා!*");
    }

    const rows = results.map((v, i) => ({
      title: v.title.length > 35 ? v.title.slice(0, 35) + "…" : v.title,
      description: `${v.timestamp} | ${v.author.name}`,
      rowId: `vd_${i}`
    }));

    cache.set(from, results);

    const listMsg = {
      text: "*🎬 Video Search Results*\n\nSelect a video to download as document.",
      footer: "© Gojo | Video Downloader",
      title: "🔍 Your Search Result",
      buttonText: "📂 View Videos",
      sections: [{
        title: "Search Results",
        rows
      }]
    };

    await conn.sendMessage(from, listMsg, { quoted: mek });
    await conn.sendMessage(from, { react: { text: "✅", key: mek.key }});
  } catch (e) {
    console.error("viddoc error:", e);
    await conn.sendMessage(from, { react: { text: "❌", key: mek.key }});
    reply("*❌ ERROR: Something went wrong!*");
  }
});

if (!global.__viddoc_list_handler) {
  global.__viddoc_list_handler = true;

  const { setTimeout } = require("timers");

  function wait() {
    if (!connRef) return setTimeout(wait, 500);

    connRef.ev.on("messages.upsert", async ({ messages }) => {
      const msg = messages?.[0];
      if (!msg?.key || !msg.message) return;

      const sel = msg.message.listResponseMessage?.singleSelectReply?.selectedRowId;
      if (!sel || !sel.startsWith("vd_")) return;

      const chat = msg.key.remoteJid;
      const index = Number(sel.replace("vd_", ""));
      const list = cache.get(chat);

      if (!list || !list[index]) {
        await connRef.sendMessage(chat, { text: "❌ Session expired. Search again." }, { quoted: msg });
        return;
      }

      const info = list[index];

      try {
        await connRef.sendMessage(chat, { react: { text: "⏬", key: msg.key }});

        const vidData = await ytmp4(info.url, "360"); // Change quality as needed

        if (!vidData?.download?.url) {
          return connRef.sendMessage(chat, { text: "❌ Download link not found!" }, { quoted: msg });
        }

        const filePath = await downloadVideo(vidData.download.url);

        await connRef.sendMessage(chat, {
          document: { url: filePath },
          mimetype: "video/mp4",
          fileName: `${info.title}.mp4`,
          caption: `*🎬 ${info.title}*\n\nSource: ${info.url}\n_Powered by Gojo_`
        }, { quoted: msg });

        await connRef.sendMessage(chat, { react: { text: "✅", key: msg.key }});
        await fs.unlink(filePath).catch(() => {});
      } catch (e) {
        console.error("viddoc download error:", e);
        await connRef.sendMessage(chat, { text: "❌ Failed to download the video." }, { quoted: msg });
        await connRef.sendMessage(chat, { react: { text: "❌", key: msg.key }});
      }
    });
  }

  wait();
}
