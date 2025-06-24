const { cmd } = require("../lib/command");
const yts = require("yt-search");
const { ytmp4 } = require("@dark-yasiya/yt-dl.js"); // More reliable package
const { getBuffer } = require("../lib/functions");

const cache = new Map();
let connRef = null;

cmd({
  pattern: "video",
  alias: ["ytvideo", "ytv"],
  desc: "Search and download YouTube videos with button UI.",
  react: "🎬",
  category: "download",
  filename: __filename,
}, async (conn, mek, m, { from, args, reply }) => {
  try {
    connRef = conn;

    const query = args.join(" ").trim();
    if (!query) {
      await conn.sendMessage(from, { react: { text: "❌", key: mek.key }});
      return reply("🎬 *Video එකක් ගන්න නමක් දාන්න!*\nඋදාහරණය: `.video Believer`");
    }

    await conn.sendMessage(from, { react: { text: "🔍", key: mek.key }});

    const search = await yts(query);
    const results = search.videos.slice(0, 10);

    if (!results.length) {
      await conn.sendMessage(from, { react: { text: "❌", key: mek.key }});
      return reply("❌ *Video එකක් හමු නොවුණා!*");
    }

    const rows = results.map((v, i) => ({
      title: v.title.length > 35 ? v.title.slice(0, 35) + "…" : v.title,
      description: `${v.timestamp} | ${v.author.name}`,
      rowId: `vid_${i}`
    }));

    cache.set(from, results);

    const listMsg = {
      text: "*🎬 Video Search Results*\n\nSelect a video to download below.",
      footer: "© Gojo | Video Downloader",
      title: "🔍 Your Search Result",
      buttonText: "🎥 View Videos",
      sections: [{
        title: "Search Results",
        rows
      }]
    };

    await conn.sendMessage(from, listMsg, { quoted: mek });
    await conn.sendMessage(from, { react: { text: "✅", key: mek.key }});
  } catch (e) {
    console.error("video error:", e);
    await conn.sendMessage(from, { react: { text: "❌", key: mek.key }});
    reply("*❌ ERROR: Something went wrong!*");
  }
});

if (!global.__video_list_handler) {
  global.__video_list_handler = true;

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
        await connRef.sendMessage(chat, { text: "❌ Session expired. Search again." }, { quoted: msg });
        return;
      }

      const info = list[index];

      try {
        await connRef.sendMessage(chat, { react: { text: "⏬", key: msg.key }});

        const vidData = await ytmp4(info.url);

        if (!vidData?.url) {
          return connRef.sendMessage(chat, { text: "❌ Download link not found!" }, { quoted: msg });
        }

        await connRef.sendMessage(chat, {
          video: { url: vidData.url },
          caption: `*🎬 ${info.title}*\n\nSource: ${info.url}\n_Powered by Gojo_`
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
