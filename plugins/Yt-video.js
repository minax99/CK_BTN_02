const { cmd } = require('../lib/command');
const yts = require('yt-search');
const { fetchJson } = require('../lib/functions');
const axios = require('axios');

const cache = new Map();
let connRef = null;

cmd({
  pattern: "ytlist",
  alias: ["ytv"],
  desc: "Search YouTube videos and download with PastPP style List menu.",
  react: "🎬",
  category: "download",
  filename: __filename
}, async (conn, mek, m, { from, args, reply }) => {
  try {
    connRef = conn;

    const query = args.join(" ").trim();
    if (!query) return reply("🎬 *Please provide a YouTube video name!*");

    await conn.sendMessage(from, { react: { text: "🔍", key: mek.key } });

    const search = await yts(query);
    const results = search.videos.slice(0, 8); 

    if (!results || results.length === 0) return reply("❌ *No video results found!*");

    const rows = results.map((v, i) => ({
      title: v.title.length > 35 ? v.title.slice(0, 35) + "…" : v.title,
      description: `${v.timestamp} | ${v.author.name}`,
      rowId: `ytv_${i}`
    }));

    cache.set(from, results);

    const listMsg = {
      text: `*🎬 YouTube Search Results*\n\nSelect a video below to download.`,
      footer: "© Gojo | Video Downloader",
      title: "🔍 Search Results",
      buttonText: "🎥 View Videos",
      sections: [{ title: "Videos Found", rows }]
    };

    await conn.sendMessage(from, listMsg, { quoted: mek });
    await conn.sendMessage(from, { react: { text: "✅", key: mek.key } });

  } catch (e) {
    console.error("ytlist error:", e);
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
      if (!sel || !sel.startsWith("ytv_")) return;

      const chat = msg.key.remoteJid;
      const index = Number(sel.replace("ytv_", ""));
      const list = cache.get(chat);
      if (!list || !list[index]) {
        return connRef.sendMessage(chat, { text: "❌ Session expired. Search again." }, { quoted: msg });
      }

      const video = list[index];

      try {
        await connRef.sendMessage(chat, { react: { text: "⬇️", key: msg.key } });

        const api = `https://sadiya-tech-apis.vercel.app/download/ytdl?url=${encodeURIComponent(video.url)}&format=720&apikey=sadiya`;
        const res = await fetchJson(api);

        if (!res.result?.download) {
          return connRef.sendMessage(chat, { text: "❌ Download link not found." }, { quoted: msg });
        }

        await connRef.sendMessage(chat, {
          document: { url: res.result.download },
          mimetype: "video/mp4",
          fileName: `${res.result.title}-720p.mp4`,
          caption: `*🎬 ${res.result.title}*\n> *720P Video*\n\n© Gojo Downloader`
        }, { quoted: msg });

        await connRef.sendMessage(chat, { react: { text: "✅", key: msg.key } });
      } catch (e) {
        console.error("ytlist download error:", e);
        await connRef.sendMessage(chat, { text: "❌ Failed to download the video." }, { quoted: msg });
      }
    });
  }

  wait();
}
