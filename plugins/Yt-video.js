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
    if (!query) {
      await conn.sendMessage(from, { react: { text: "❌", key: mek.key }});
      return reply("📽️ *වීඩියෝ නමක් හෝ YouTube ලින්ක් එකක් දෙන්න!*");
    }

    await conn.sendMessage(from, { react: { text: "🔍", key: mek.key }});

    const search = await yts(query);
    const results = search.videos.slice(0, 10);

    if (!results.length) {
      await conn.sendMessage(from, { react: { text: "❌", key: mek.key }});
      return reply("❌ *වීඩියෝ හමු නොවුණා!*");
    }

    const rows = results.map((v, i) => ({
      title: v.title.length > 40 ? v.title.slice(0, 40) + "…" : v.title,
      description: `${v.timestamp} | ${v.author.name}`,
      rowId: `vid_${i}`
    }));

    cache.set(from, results);

    const listMsg = {
      text: "*🎥 වීඩියෝ තෝරන්න:*",
      footer: "© Gojo | YouTube Downloader",
      title: "සෙවුම් ප්‍රතිඵල",
      buttonText: "වීඩියෝ බලන්න",
      sections: [{ title: "වීඩියෝ", rows }]
    };

    await conn.sendMessage(from, listMsg, { quoted: mek });
    await conn.sendMessage(from, { react: { text: "✅", key: mek.key }});
  } catch (e) {
    console.error("ytv සෙවුම් දෝෂය:", e);
    await conn.sendMessage(from, { react: { text: "❌", key: mek.key }});
    reply("❌ සෙවීමේදී දෝෂයක් සිදු විය.");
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
      if (!sel || !sel.startsWith("vid_")) return;

      const chat = msg.key.remoteJid;
      const index = Number(sel.replace("vid_", ""));
      const list = cache.get(chat);

      if (!list || !list[index]) {
        await connRef.sendMessage(chat, { text: "❌ කාලය ඉකුත් වුණා. නැවත සෙවීමක් කරන්න." }, { quoted: msg });
        return;
      }

      const videoInfo = list[index];

      try {
        await connRef.sendMessage(chat, { react: { text: "⏬", key: msg.key }});

        const info = await play.video_info(videoInfo.url);
        const format = play.chooseFormat(info.formats, { quality: "720", filter: "audioandvideo" });

        if (!format || !format.url) {
          await connRef.sendMessage(chat, { text: "❌ බාගැනීමට URL එකක් හමු නොවුණා!" }, { quoted: msg });
          return;
        }

        const videoBuffer = await axios.get(format.url, { responseType: "arraybuffer" });

        await connRef.sendMessage(chat, {
          video: videoBuffer.data,
          mimetype: "video/mp4",
          fileName: `${videoInfo.title}.mp4`,
          caption: `🎥 *${videoInfo.title}*\nSource: ${videoInfo.url}\n_Powered by Gojo_`
        }, { quoted: msg });

        await connRef.sendMessage(chat, { react: { text: "✅", key: msg.key }});
      } catch (e) {
        console.error("ytv බාගැනීමේ දෝෂය:", e);
        await connRef.sendMessage(chat, { text: "❌ වීඩියෝ බාගැනීමට අසමත් විය." }, { quoted: msg });
        await connRef.sendMessage(chat, { react: { text: "❌", key: msg.key }});
      }
    });
  }

  wait();
}
