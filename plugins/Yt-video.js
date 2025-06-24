const { cmd } = require("../lib/command");
const yts = require("yt-search");
const axios = require("axios");
const play = require("play-dl");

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
    if (!query) {
      await conn.sendMessage(from, { react: { text: "❌", key: mek.key } });
      return reply("🎬 Video එකක් සෙවීම සඳහා නමක් හෝ ලින්ක් එකක් දෙන්න!");
    }

    await conn.sendMessage(from, { react: { text: "🔍", key: mek.key } });

    const search = await yts(query);
    const results = search.videos.slice(0, 10);

    if (!results.length) {
      await conn.sendMessage(from, { react: { text: "❌", key: mek.key } });
      return reply("❌ Video එකක් හමු නොවුණා!");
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
      buttonText: "📥 වීඩියෝ බලන්න",
      sections: [{ title: "සෙවුම් ප්‍රතිඵල", rows }],
    };

    await conn.sendMessage(from, listMsg, { quoted: mek });
    await conn.sendMessage(from, { react: { text: "✅", key: mek.key } });
  } catch (e) {
    console.error("ytv search error:", e);
    await conn.sendMessage(from, { react: { text: "❌", key: mek.key } });
    reply("❌ වැරැද්දක් සිදුවුනා!");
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
        await connRef.sendMessage(chat, { text: "❌ Session එක අවසන්. නැවත සෙවීම කරන්න." }, { quoted: msg });
        return;
      }

      const info = list[index];

      try {
        await connRef.sendMessage(chat, { react: { text: "⏬", key: msg.key } });

        const videoInfo = await play.video_info(info.url);
        const format = play.chooseFormat(videoInfo.formats, { quality: "highest", filter: "audioandvideo" });

        if (!format?.url) {
          return connRef.sendMessage(chat, { text: "❌ Download link හමු නොවුණා!" }, { quoted: msg });
        }

        const res = await axios.get(format.url, { responseType: "arraybuffer" });

        await connRef.sendMessage(chat, {
          video: res.data,
          mimetype: "video/mp4",
          fileName: `${info.title}.mp4`,
          caption: `🎬 *${info.title}*\n\nSource: ${info.url}\n_Powered by Gojo_`,
        }, { quoted: msg });

        await connRef.sendMessage(chat, { react: { text: "✅", key: msg.key } });
      } catch (e) {
        console.error("ytv download error:", e);
        await connRef.sendMessage(chat, { text: "❌ Video එක Download කරන්න බැරි වුණා!" }, { quoted: msg });
        await connRef.sendMessage(chat, { react: { text: "❌", key: msg.key } });
      }
    });
  }

  wait();
}
