const { cmd } = require('../lib/command');
const yts = require('yt-search');
const axios = require('axios');

const cache = new Map();
let connRef = null;

cmd({
  pattern: "ytv",
  alias: ["ytlist", "ytvideo"],
  desc: "YouTube video search and button-based downloader",
  react: "🎬",
  category: "download",
  filename: __filename
}, async (conn, mek, m, { from, args, reply }) => {
  try {
    connRef = conn;

    const query = args.join(" ").trim();
    if (!query) return reply("🎬 *Type video name or YouTube URL!*");

    await conn.sendMessage(from, { react: { text: "🔍", key: mek.key } });

    const search = await yts(query);
    if (!search.videos || !search.videos[0]) return reply("❌ *No results found!*");

    const video = search.videos[0];
    cache.set(from, video); // Save per chat session

    const desc = `*🎬 ${video.title}*\n\n` +
      `🕰 Duration: ${video.timestamp}\n` +
      `👀 Views: ${video.views}\n` +
      `📅 Uploaded: ${video.ago}\n\n` +
      `🔢 *Select Quality:*`;

    const buttons = [
      { buttonId: 'dl360', buttonText: { displayText: '360P' }, type: 1 },
      { buttonId: 'dl480', buttonText: { displayText: '480P' }, type: 1 },
      { buttonId: 'dl720', buttonText: { displayText: '720P' }, type: 1 },
      { buttonId: 'dl1080', buttonText: { displayText: '1080P' }, type: 1 },
    ];

    await conn.sendMessage(from, {
      image: { url: video.thumbnail },
      caption: desc,
      buttons,
      footer: "© Gojo YouTube Downloader"
    }, { quoted: mek });

  } catch (e) {
    console.error(e);
    reply("❌ Something went wrong.");
  }
});

if (!global.__ytv_button_handler) {
  global.__ytv_button_handler = true;

  function wait() {
    if (!connRef) return setTimeout(wait, 500);

    connRef.ev.on("messages.upsert", async ({ messages }) => {
      const msg = messages?.[0];
      if (!msg?.key || !msg.message) return;

      const btnID = msg.message?.buttonsResponseMessage?.selectedButtonId;
      if (!btnID || !btnID.startsWith("dl")) return;

      const chat = msg.key.remoteJid;
      const video = cache.get(chat);
      if (!video) return;

      const quality = btnID.replace("dl", ""); // 360, 480 etc.

      await connRef.sendMessage(chat, { react: { text: "⏬", key: msg.key } });

      try {
        const api = `https://yt-api-dl.vercel.app/api/ytmp4?url=${encodeURIComponent(video.url)}`;
        const res = await axios.get(api);

        if (!res.data?.url) {
          return connRef.sendMessage(chat, { text: "❌ Download link not found!" }, { quoted: msg });
        }

        await connRef.sendMessage(chat, {
          document: { url: res.data.url },
          mimetype: 'video/mp4',
          fileName: `${video.title}-${quality}p.mp4`,
          caption: `*🎬 ${video.title}*\n> Quality: ${quality}P\n\n© Gojo YouTube Downloader`
        }, { quoted: msg });

        await connRef.sendMessage(chat, { react: { text: "✅", key: msg.key } });

      } catch (err) {
        console.error(err);
        connRef.sendMessage(chat, { text: "❌ Failed to download the video." }, { quoted: msg });
      }
    });
  }

  wait();
}
