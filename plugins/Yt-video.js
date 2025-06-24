const { cmd } = require("../lib/command");
const yts = require("yt-search");
const ytdlp = require("yt-dlp-exec");
const config = require('../settings');
const cache = new Map();
let connRef = null;

cmd({
  pattern: "ytv",
  alias: ["video", "yts"],
  desc: "Search and download YouTube video with Button UI.",
  react: "📽️",
  category: "video",
  filename: __filename,
}, async (conn, mek, m, { from, args, reply }) => {
  try {
    connRef = conn;

    const query = args.join(" ").trim();
    if (!query) {
      await conn.sendMessage(from, { react: { text: "❌", key: mek.key } });
      return reply("📽️ *Video Name Denna!*\nඋදාහරණයක්: `.video lelena`");
    }

    await conn.sendMessage(from, { react: { text: "🔍", key: mek.key } });

    const search = await yts(query);
    const results = search.videos.slice(0, 10);

    if (!results || results.length === 0) {
      await conn.sendMessage(from, { react: { text: "❌", key: mek.key } });
      return reply("❌ *Video එකක් හමු නොවුණා!*");
    }

    const rows = results.map((v, i) => ({
      title: v.title.length > 35 ? v.title.slice(0, 35) + "…" : v.title,
      description: `${v.timestamp} | ${v.author.name}`,
      rowId: `video_${i}`,
    }));

    cache.set(from, results);

    const listMsg = {
      text: "*📽️ Video Search Results*\n\nSelect a video to download below.",
      footer: "© Gojo | Video Downloader",
      title: "🔍 Your Search Result",
      buttonText: "🎧 View Videos",
      sections: [{ title: "Search Results", rows }],
    };

    await conn.sendMessage(from, listMsg, { quoted: mek });
    await conn.sendMessage(from, { react: { text: "✅", key: mek.key } });

  } catch (e) {
    console.error("Video Search Error:", e);
    await conn.sendMessage(from, { react: { text: "❌", key: mek.key } });
    reply(`*❌ ERROR:* ${e.message || "Something went wrong!"}`);
  }
});

if (!global.__video_listener_attached) {
  global.__video_listener_attached = true;
  const { setTimeout } = require("timers");

  function waitForConn() {
    if (!connRef) return setTimeout(waitForConn, 500);

    connRef.ev.on("messages.upsert", async ({ messages }) => {
      const msg = messages?.[0];
      if (!msg?.key || !msg.message) return;

      const sel = msg.message.listResponseMessage?.singleSelectReply?.selectedRowId;
      if (!sel || !sel.startsWith("video_")) return;

      const chat = msg.key.remoteJid;
      const index = Number(sel.replace("video_", ""));
      const list = cache.get(chat);

      if (!list || !list[index]) {
        return connRef.sendMessage(chat, { text: "❌ Session expired. Search again." }, { quoted: msg });
      }

      const info = list[index];

      try {
        await connRef.sendMessage(chat, { react: { text: "⏬", key: msg.key } });

        const out = await ytdlp(info.url, {
          dumpSingleJson: true,
          noWarnings: true,
          preferFreeFormats: true,
          addHeader: [
            "referer: https://www.youtube.com",
            "user-agent: Mozilla/5.0",
          ],
        }).catch(() => null);

        if (!out || !out.formats || !Array.isArray(out.formats)) {
          return connRef.sendMessage(chat, { text: "❌ Failed to fetch video info!" }, { quoted: msg });
        }

        const format = out.formats.find(f =>
          f.ext === "mp4" &&
          f.acodec !== "none" &&
          f.vcodec !== "none" &&
          !f.format_note?.includes("DASH") &&
          f.url
        );

        if (!format?.url) {
          return connRef.sendMessage(chat, { text: "❌ Download link not found!" }, { quoted: msg });
        }

        await connRef.sendMessage(chat, {
          video: { url: format.url },
          mimetype: "video/mp4",
          fileName: `${info.title}.mp4`,
          caption: `*📽️ ${info.title}*\n\nSource: ${info.url}\n_Powered by Gojo_`,
        }, { quoted: msg });

        cache.delete(chat);
        await connRef.sendMessage(chat, { react: { text: "✅", key: msg.key } });

      } catch (e) {
        console.error("Video Download Error:", e);
        await connRef.sendMessage(chat, { text: "❌ Failed to download the video." }, { quoted: msg });
        await connRef.sendMessage(chat, { react: { text: "❌", key: msg.key } });
      }
    });
  }

  waitForConn();
}
