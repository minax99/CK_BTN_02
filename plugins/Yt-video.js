const { cmd } = require('../lib/command');
const axios = require('axios');
const { ytsearch } = require('@dark-yasiya/yt-dl.js');

let connRef = null;
const cache = new Map(); // chat → search results cache

cmd({
  pattern: "video",
  alias: ["ytvideo", "mp4"],
  react: "📽",
  desc: "Search and download YouTube videos (MP4)",
  category: "download",
  filename: __filename
}, async (conn, mek, m, { from, args, reply }) => {
  try {
    connRef = conn;

    const query = args.join(" ").trim();
    if (!query) {
      await conn.sendMessage(from, { react: { text: "❌", key: mek.key } });
      return reply("❓ Please provide a search term for the video.\nExample: `.video funny cats`");
    }

    await conn.sendMessage(from, { react: { text: "🔍", key: mek.key } });

    const search = await ytsearch(query);
    if (!search.results.length) {
      await conn.sendMessage(from, { react: { text: "❌", key: mek.key } });
      return reply("❌ No videos found for your search.");
    }

    // Limit to 10 results
    const results = search.results.slice(0, 10);

    // Cache the results for this chat
    cache.set(from, results);

    const rows = results.map((v, i) => ({
      title: v.title.length > 35 ? v.title.slice(0, 35) + "…" : v.title,
      description: v.timestamp ? `Duration: ${v.timestamp}` : "",
      rowId: `vid_${i}`
    }));

    const listMsg = {
      text: `🎬 *YouTube Video Search Results*\n\nSelect a video to download:`,
      footer: "© Gojo | YouTube Downloader",
      title: "🔍 Search Results",
      buttonText: "📂 Choose Video",
      sections: [{
        title: "Videos",
        rows
      }]
    };

    await conn.sendMessage(from, listMsg, { quoted: mek });
    await conn.sendMessage(from, { react: { text: "✅", key: mek.key } });
  } catch (e) {
    console.error("video command error:", e);
    await conn.sendMessage(from, { react: { text: "❌", key: mek.key } });
    reply("❌ An error occurred while searching videos.");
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
      if (!sel || !sel.startsWith("vid_")) return;

      const chat = msg.key.remoteJid;
      const index = Number(sel.replace("vid_", ""));
      const list = cache.get(chat);
      if (!list || !list[index]) {
        await connRef.sendMessage(chat, { text: "❌ Session expired. Please search again." }, { quoted: msg });
        return;
      }

      const info = list[index];

      try {
        await connRef.sendMessage(chat, { react: { text: "⏬", key: msg.key } });

        const videoUrl = encodeURIComponent(info.url);

        // APIs fallback
        const api1 = `https://apis-keith.vercel.app/download/dlmp4?url=${videoUrl}`;
        const api2 = `https://apis.davidcyriltech.my.id/download/ytmp4?url=${videoUrl}`;

        const axiosConfig = { timeout: 10000 }; // 10 sec timeout
        let data;

        try {
          const res1 = await axios.get(api1, axiosConfig);
          data = res1.data;
          if (!data?.status || !data?.result?.downloadUrl) throw new Error("Primary API failed");
        } catch {
          const res2 = await axios.get(api2, axiosConfig);
          data = res2.data;
          if (!data?.success || !data?.result?.download_url) throw new Error("Both APIs failed");
        }

        const downloadUrl = data.result.downloadUrl || data.result.download_url;

        // Send video thumbnail + info first
        await connRef.sendMessage(chat, {
          image: { url: info.thumbnail },
          caption: `🎬 *${info.title}*\nDuration: ${info.timestamp || "N/A"}\n🔗 Link: ${info.url}\n\nPowered by Gojo`
        }, { quoted: msg });

        // Send video file/video stream
        await connRef.sendMessage(chat, {
          video: { url: downloadUrl },
          mimetype: "video/mp4",
          caption: `🎬 *Video Downloaded Successfully!*\n\nPowered by Gojo`
        }, { quoted: msg });

        await connRef.sendMessage(chat, { react: { text: "✅", key: msg.key } });
      } catch (e) {
        console.error("video download error:", e);

        if (e.code === 'ECONNABORTED' || e.message.includes("timeout")) {
          await connRef.sendMessage(chat, { text: "❌ Download API timed out. Please try again later." }, { quoted: msg });
        } else if (e.response?.status === 504) {
          await connRef.sendMessage(chat, { text: "❌ Download API server returned 504 (Gateway Timeout). Please try again later." }, { quoted: msg });
        } else {
          await connRef.sendMessage(chat, { text: "❌ Failed to download the video. Please try again later." }, { quoted: msg });
        }

        await connRef.sendMessage(chat, { react: { text: "❌", key: msg.key } });
      }
    });
  }

  wait();
}
