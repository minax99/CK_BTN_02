const { cmd } = require('../lib/command');
const yts = require('yt-search');
const ytdl = require('ytdl-core');

const cache = new Map();
let connRef = null;

cmd({
  pattern: "ytv",
  alias: ["ytlocal"],
  desc: "YouTube video search and local downloader (no API)",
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
    if (!search.videos?.length) return reply("❌ *No results found!*");

    const video = search.videos[0];
    cache.set(from, video); // Store session

    const desc = `*🎬 ${video.title}*\n\n` +
      `🕰 Duration: ${video.timestamp}\n` +
      `👀 Views: ${video.views}\n` +
      `📅 Uploaded: ${video.ago}\n\n` +
      `🔢 *Select Quality:*`;

    const buttons = [
      { buttonId: 'loc360', buttonText: { displayText: '360P' }, type: 1 },
      { buttonId: 'loc480', buttonText: { displayText: '480P' }, type: 1 },
      { buttonId: 'loc720', buttonText: { displayText: '720P' }, type: 1 }
    ];

    await conn.sendMessage(from, {
      image: { url: video.thumbnail },
      caption: desc,
      buttons,
      footer: "© Gojo Local YouTube Downloader"
    }, { quoted: mek });

  } catch (e) {
    console.error(e);
    reply("❌ Error occurred.");
  }
});

if (!global.__ytv_local_handler) {
  global.__ytv_local_handler = true;

  const { Readable } = require('stream');

  function wait() {
    if (!connRef) return setTimeout(wait, 500);

    connRef.ev.on("messages.upsert", async ({ messages }) => {
      const msg = messages?.[0];
      if (!msg?.key || !msg.message) return;

      const btnID = msg.message?.buttonsResponseMessage?.selectedButtonId;
      if (!btnID || !btnID.startsWith("loc")) return;

      const chat = msg.key.remoteJid;
      const video = cache.get(chat);
      if (!video) return;

      const quality = btnID.replace("loc", ""); // 360, 480 etc.
      await connRef.sendMessage(chat, { react: { text: "⏬", key: msg.key } });

      try {
        const stream = ytdl(video.url, { quality: `18` }); // 18 = mp4 360p (stable fallback)

        await connRef.sendMessage(chat, {
          video: { stream },
          mimetype: 'video/mp4',
          caption: `*🎬 ${video.title}*\n> Quality: ${quality}P\n\n© Gojo Local`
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
