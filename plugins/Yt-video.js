const { cmd } = require('../lib/command');
const yts = require('yt-search');
const axios = require('axios');

let connRef = null;
const cache = new Map(); // session: chat → video list

cmd({
  pattern: "ytlist",
  alias: ["ytsearch", "ytvlist"],
  desc: "Search YouTube videos and download via list",
  react: "🎬",
  category: "download",
  filename: __filename
}, async (conn, mek, m, { from, args, reply }) => {
  try {
    connRef = conn;

    const query = args.join(" ").trim();
    if (!query) {
      await conn.sendMessage(from, { react: { text: "❌", key: mek.key }});
      return reply("🎬 Type a video name to search!\nExample: `.ytlist Lelena`");
    }

    await conn.sendMessage(from, { react: { text: "🔍", key: mek.key } });

    const search = await yts(query);
    const videos = search.videos.slice(0, 10);

    if (!videos.length) {
      await conn.sendMessage(from, { react: { text: "❌", key: mek.key }});
      return reply("❌ No videos found for your search.");
    }

    const rows = videos.map((v, i) => ({
      title: v.title.length > 40 ? v.title.slice(0, 40) + "…" : v.title,
      description: `${v.timestamp} | ${v.author.name}`,
      rowId: `ytpick_${i}`
    }));

    cache.set(from, videos); // Save session

    const listMsg = {
      text: `*🎬 YouTube Search Results*\n\nSelect a video to download below.`,
      footer: "© Gojo | YouTube Downloader",
      title: "🔍 Your Search Result",
      buttonText: "🎞 View Videos",
      sections: [{ title: "🎬 Results", rows }]
    };

    await conn.sendMessage(from, listMsg, { quoted: mek });
    await conn.sendMessage(from, { react: { text: "✅", key: mek.key }});

  } catch (e) {
    console.error("ytlist error:", e);
    await conn.sendMessage(from, { react: { text: "❌", key: mek.key }});
    reply("❌ Something went wrong while searching.");
  }
});

if (!global.__ytlist_handler) {
  global.__ytlist_handler = true;

  function wait() {
    if (!connRef) return setTimeout(wait, 500);

    connRef.ev.on("messages.upsert", async ({ messages }) => {
      const msg = messages?.[0];
      if (!msg?.key || !msg.message) return;

      const sel = msg.message.listResponseMessage?.singleSelectReply?.selectedRowId;
      if (!sel || !sel.startsWith("ytpick_")) return;

      const chat = msg.key.remoteJid;
      const index = Number(sel.replace("ytpick_", ""));
      const list = cache.get(chat);
      if (!list || !list[index]) {
        await connRef.sendMessage(chat, { text: "❌ Session expired. Please search again." }, { quoted: msg });
        return;
      }

      const video = list[index];

      try {
        await connRef.sendMessage(chat, { react: { text: "⏬", key: msg.key } });

        const api = `https://sadiya-tech-apis.vercel.app/download/ytdl?url=${encodeURIComponent(video.url)}&format=360&apikey=sadiya`;
        const res = await axios.get(api);
        const dl = res.data?.result;

        if (!dl?.download) {
          return connRef.sendMessage(chat, { text: "❌ Download link not found!" }, { quoted: msg });
        }

        await connRef.sendMessage(chat, {
          document: { url: dl.download },
          mimetype: "video/mp4",
          fileName: `${video.title.slice(0, 40)}.mp4`,
          caption: `*🎬 ${video.title}*\n> ${video.timestamp}\n\n© Gojo YouTube Downloader`
        }, { quoted: msg });

        await connRef.sendMessage(chat, { react: { text: "✅", key: msg.key } });

      } catch (e) {
        console.error("ytlist download error:", e);
        await connRef.sendMessage(chat, { text: "❌ Failed to download the video." }, { quoted: msg });
        await connRef.sendMessage(chat, { react: { text: "❌", key: msg.key }});
      }
    });
  }

  wait();
}
