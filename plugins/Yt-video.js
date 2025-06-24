const { cmd } = require('../lib/command');
const axios = require("axios");
const cheerio = require("cheerio");
const yts = require("yt-search");

let connRef = null;
const cache = new Map(); // session: chat → result list

cmd({
  pattern: "viddoc",
  alias: ["ytvdoc"],
  react: "🎥",
  desc: "Search and download YouTube videos as document (scrape method)",
  category: "download",
  filename: __filename
}, async (conn, mek, m, { from, args, reply }) => {
  try {
    connRef = conn;

    const query = args.join(" ").trim();
    if (!query) {
      await conn.sendMessage(from, { react: { text: "❌", key: mek.key }});
      return reply("Type a YouTube video name to search!\nExample: `.viddoc Believer`");
    }

    await conn.sendMessage(from, { react: { text: "🔍", key: mek.key } });

    const search = await yts(query);
    const results = search.videos.slice(0, 10);

    if (!results.length) {
      await conn.sendMessage(from, { react: { text: "❌", key: mek.key }});
      return reply("❌ No videos found.");
    }

    const rows = results.map((v, i) => ({
      title: v.title.length > 35 ? v.title.slice(0, 35) + "…" : v.title,
      description: `Duration: ${v.timestamp} | Views: ${v.views}`,
      rowId: `ytv_${i}`
    }));

    cache.set(from, results);

    const listMsg = {
      text: `*🎬 Video Search Results*\n\nSelect a video to download as document.`,
      footer: "© Gojo | Video Downloader",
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
    console.error("viddoc error:", e);
    await conn.sendMessage(from, { react: { text: "❌", key: mek.key }});
    reply("*ERROR ❗ Something went wrong.*");
  }
});

if (!global.__viddoc_list_handler) {
  global.__viddoc_list_handler = true;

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
        await connRef.sendMessage(chat, { text: "❌ Session expired. Search again." }, { quoted: msg });
        return;
      }

      const info = list[index];

      try {
        await connRef.sendMessage(chat, { react: { text: "⏬", key: msg.key }});

        const videoId = info.url.split("v=")[1];
        const y2mate = "https://www.y2mate.com/mates/en68/analyze/ajax";
        const res = await axios.post(y2mate, new URLSearchParams({
          url: info.url,
          q_auto: 0,
          ajax: 1
        }), {
          headers: { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8" }
        });

        const $ = cheerio.load(res.data.result);
        const links = [];
        $("table tbody tr").each((i, el) => {
          const quality = $(el).find("td").eq(0).text();
          const size = $(el).find("td").eq(1).text();
          const down = $(el).find("a").attr("href");
          if (quality.includes("mp4") && down) {
            links.push({ quality, size, url: down });
          }
        });

        if (!links.length) {
          await connRef.sendMessage(chat, { text: "❌ Failed to extract link." }, { quoted: msg });
          return;
        }

        const best = links.find(v => v.quality.includes("720")) || links[0];
        const video = await axios.get(best.url, { responseType: "arraybuffer" });

        await connRef.sendMessage(chat, {
          document: video.data,
          mimetype: 'video/mp4',
          fileName: `${info.title}.mp4`,
          caption: `🎬 *${info.title}*\nQuality: ${best.quality} (${best.size})\n_Scraped by Gojo MAX_`
        }, { quoted: msg });

        await connRef.sendMessage(chat, { react: { text: "✅", key: msg.key }});
      } catch (e) {
        console.error("viddoc download error:", e);
        await connRef.sendMessage(chat, { text: "❌ Failed to download the video." }, { quoted: msg });
        await connRef.sendMessage(chat, { react: { text: "❌", key: msg.key }});
      }
    });
  }

  wait();
}
