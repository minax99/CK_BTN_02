const { cmd } = require('../lib/command');
const yts = require('yt-search');
const axios = require('axios');

let connRef = null;
const cache = new Map();

cmd({
  pattern: "ytv",
  alias: ["video", "yts"],
  desc: "Search and download YouTube videos via Udhanika API.",
  react: "📽️",
  category: "video",
  filename: __filename
}, async (conn, mek, m, { from, args, reply }) => {
  try {
    connRef = conn;

    const query = args.join(" ").trim();
    if (!query) {
      await conn.sendMessage(from, { react: { text: "❌", key: mek.key }});
      return reply("📽️ *Video name dena!*\nExample: `.ytv lelena`");
    }

    await conn.sendMessage(from, { react: { text: "🔍", key: mek.key } });

    const search = await yts(query);
    const results = search.videos.slice(0, 10);

    if (!results.length) {
      await conn.sendMessage(from, { react: { text: "❌", key: mek.key }});
      return reply("❌ No videos found for your search.");
    }

    const rows = results.map((v, i) => ({
      title: v.title.length > 35 ? v.title.slice(0, 35) + "…" : v.title,
      description: `${v.timestamp} | ${v.author.name}`,
      rowId: `vid_${i}`
    }));

    cache.set(from, results);

    const listMsg = {
      text: `*📽️ Video Search Results*\n\nSelect one to download below.`,
      footer: "© Gojo | YouTube Downloader",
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
    console.error("ytv error:", e);
    await conn.sendMessage(from, { react: { text: "❌", key: mek.key }});
    reply("*ERROR ❗ Something went wrong.*");
  }
});

if (!global.__ytv_list_handler) {
  global.__ytv_list_handler = true;

  const { setTimeout } = require('timers');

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
        await connRef.sendMessage(chat, { text: "❌ Session expired. Please search again." }, { quoted: msg });
        return;
      }

      const info = list[index];
      const videoId = info.videoId;
      const ytUrl = `https://youtu.be/${videoId}`;

      try {
        await connRef.sendMessage(chat, { react: { text: "⏬", key: msg.key }});
        
        const dl = await axios.get(`https://udhanika.vercel.app/download/ytmp4?url=${encodeURIComponent(ytUrl)}`);
        console.log("Udhanika API Response:", dl.data);

        if (!dl.data?.status || dl.data.status !== "TRUE" || !dl.data.download_url) {
          return connRef.sendMessage(chat, { text: "❌ Download link not found!" }, { quoted: msg });
        }

        await connRef.sendMessage(chat, {
          video: { url: dl.data.download_url },
          mimetype: 'video/mp4',
          fileName: `${info.title}.mp4`,
          caption: `*📽️ ${info.title}*\n\nSource: ${ytUrl}\n_Powered by Gojo_`
        }, { quoted: msg });

        await connRef.sendMessage(chat, { react: { text: "✅", key: msg.key }});
      } catch (e) {
        console.error("ytv download error:", e);
        await connRef.sendMessage(chat, { text: "❌ Failed to download the video." }, { quoted: msg });
        await connRef.sendMessage(chat, { react: { text: "❌", key: msg.key }});
      }
    });
  }

  wait();
}
