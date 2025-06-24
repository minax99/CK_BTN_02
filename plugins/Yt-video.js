const { cmd } = require('../lib/command');
const yts = require("yt-search");
const axios = require("axios");

let connRef = null;
const cache = new Map();

cmd({
  pattern: "video",
  alias: ["ytv"],
  react: "🎥",
  desc: "Download YouTube Video",
  category: "download",
  filename: __filename
}, async (conn, mek, m, { from, args, reply }) => {
  try {
    connRef = conn;

    const query = args.join(" ").trim();
    if (!query) {
      await conn.sendMessage(from, { react: { text: "❌", key: mek.key }});
      return reply("Type a YouTube video name to search!\nExample: `.video Despacito`");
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
      description: `Duration: ${v.timestamp} | Views: ${v.views}`,
      rowId: `yt_${i}`
    }));

    cache.set(from, results);

    const listMsg = {
      text: `*🎥 YouTube Search Results*\n\nSelect a video to download.`,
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
    console.error("video search error:", e);
    await conn.sendMessage(from, { react: { text: "❌", key: mek.key }});
    reply("*ERROR ❗ Something went wrong.*");
  }
});

if (!global.__video_list_handler) {
  global.__video_list_handler = true;

  const { setTimeout } = require('timers');

  function wait() {
    if (!connRef) return setTimeout(wait, 500);

    connRef.ev.on("messages.upsert", async ({ messages }) => {
      const msg = messages?.[0];
      if (!msg?.key || !msg.message) return;

      const sel = msg.message.listResponseMessage?.singleSelectReply?.selectedRowId;
      if (!sel || !sel.startsWith("yt_")) return;

      const chat = msg.key.remoteJid;
      const index = Number(sel.replace("yt_", ""));
      const list = cache.get(chat);
      if (!list || !list[index]) {
        await connRef.sendMessage(chat, { text: "❌ Session expired. Please search again." }, { quoted: msg });
        return;
      }

      const info = list[index];

      try {
        await connRef.sendMessage(chat, { react: { text: "⏬", key: msg.key }});

        const videoId = info.url.split("v=")[1];
        const veviozUrl = `https://vevioz.com/download/${videoId}`;

        // Scrape VeVioz download page
        const page = await axios.get(veviozUrl);
        const links = page.data.match(/href="(https:\/\/.*?\.mp4.*?)"/g);

        if (!links || !links[0]) {
          return connRef.sendMessage(chat, { text: "❌ Failed to extract video link." }, { quoted: msg });
        }

        const videoUrl = links[0].replace('href="', '').replace('"', '');
        console.log("Final Video URL:", videoUrl);

        const videoBuffer = await axios.get(videoUrl, { responseType: "arraybuffer" });
        await connRef.sendMessage(chat, {
          video: videoBuffer.data,
          caption: `🎥 *${info.title}*\n\nMade by Gojo MAX`
        }, { quoted: msg });

        await connRef.sendMessage(chat, { react: { text: "✅", key: msg.key }});
      } catch (e) {
        console.error("video download error:", e);
        await connRef.sendMessage(chat, { text: "❌ Failed to download the video." }, { quoted: msg });
        await connRef.sendMessage(chat, { react: { text: "❌", key: msg.key }});
      }
    });
  }

  wait();
}
