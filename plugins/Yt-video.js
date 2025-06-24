const { cmd } = require('../lib/command');
const axios = require('axios');
const cheerio = require('cheerio');
const { getBuffer } = require('../lib/functions');

cmd(
  {
    pattern: "viddoc",
    alias: ["ytvd"],
    react: "🎬",
    desc: "Download YouTube Video as Document",
    category: "download",
    filename: __filename,
  },
  async (connRef, msg, { text, args, chat }) => {
    if (!text) return msg.reply("🧩 YouTube link danna!");

    const url = text.includes("http") ? text : `https://youtube.com/watch?v=${text}`;

    msg.reply("⏳ Scraping video details...");

    try {
      const res = await axios.get(`https://y2mate.guru/en/youtube/${encodeURIComponent(url)}`);
      const $ = cheerio.load(res.data);

      const links = [];

      $("a.btn-download").each((i, el) => {
        const quality = $(el).text().trim();
        const link = $(el).attr("href");
        links.push({ quality, url: link });
      });

      const best = links.find(v => v.quality.includes("720")) || links[0];

      if (!best || !best.url.startsWith("http")) {
        return msg.reply("❌ Valid video link not found, try another.");
      }

      msg.reply("📥 Downloading video...");

      const buffer = await getBuffer(best.url);

      await connRef.sendMessage(chat, {
        document: buffer,
        mimetype: "video/mp4",
        fileName: `YouTube-Video.mp4`,
      }, { quoted: msg });

    } catch (e) {
      console.error(e);
      msg.reply("⚠️ Error occurred, try again later.");
    }
  }
);
