const { cmd } = require('../lib/command');
const axios = require('axios');

const BRAND = '✫☘𝐆𝐎𝐉𝐎 𝐌𝐎𝐕𝐈𝐄 𝐇𝐎𝐌𝐄☢️☘';
const cache = new Map();
let connRef = null;

cmd({
  pattern: "movie",
  desc: "Search and download Movies/TV Series with buttons.",
  react: "🎬",
  category: "media",
  filename: __filename,
}, async (conn, mek, m, { from, args, reply }) => {
  try {
    connRef = conn;

    const query = args.join(" ").trim();
    if (!query) {
      await conn.sendMessage(from, { react: { text: "❌", key: mek.key }});
      return reply("*🎬 Type movie or series name to search!*\nExample: `.movie Breaking Bad`");
    }

    await conn.sendMessage(from, { react: { text: "🔍", key: mek.key } });

    const res = await axios.get(`https://apis.davidcyriltech.my.id/movies/search?query=${encodeURIComponent(query)}`);
    const results = res.data.results;

    if (!Array.isArray(results) || results.length === 0) {
      await conn.sendMessage(from, { react: { text: "❌", key: mek.key }});
      return reply("❌ No movies or series found for your search.");
    }

    const rows = results.map((v, i) => ({
      title: v.title.length > 35 ? v.title.slice(0, 35) + "…" : v.title,
      description: `⭐ IMDB: ${v.imdb} | 📅 Year: ${v.year}`,
      rowId: `mv_${i}`
    }));

    cache.set(from, results);

    const listMsg = {
      text: `*🎬 Movie / TV Series Results*\n\nSelect one to download below.`,
      footer: BRAND,
      title: "🔍 Your Search Result",
      buttonText: "📂 View Movies",
      sections: [{
        title: "Search Results",
        rows
      }]
    };

    await conn.sendMessage(from, listMsg, { quoted: mek });
    await conn.sendMessage(from, { react: { text: "✅", key: mek.key }});
  } catch (e) {
    console.error("movie search error:", e);
    await conn.sendMessage(from, { react: { text: "❌", key: mek.key }});
    reply("*❌ ERROR: Something went wrong.*");
  }
});

if (!global.__movie_list_handler) {
  global.__movie_list_handler = true;

  const { setTimeout } = require('timers');

  function wait() {
    if (!connRef) return setTimeout(wait, 500);

    connRef.ev.on("messages.upsert", async ({ messages }) => {
      const msg = messages?.[0];
      if (!msg?.key || !msg.message) return;

      const sel = msg.message.listResponseMessage?.singleSelectReply?.selectedRowId;
      if (!sel || !sel.startsWith("mv_")) return;

      const chat = msg.key.remoteJid;
      const index = Number(sel.replace("mv_", ""));
      const list = cache.get(chat);

      if (!list || !list[index]) {
        await connRef.sendMessage(chat, { text: "❌ Session expired. Please search again." }, { quoted: msg });
        return;
      }

      const info = list[index];

      try {
        await connRef.sendMessage(chat, { react: { text: "⏬", key: msg.key }});

        const dl = await axios.get(`https://apis.davidcyriltech.my.id/movies/download?url=${encodeURIComponent(info.link)}`);
        const links = dl.data?.movie?.download_links;

        if (!links || !links.length) {
          return connRef.sendMessage(chat, { text: "❌ No download links found." }, { quoted: msg });
        }

        const picks = [];
        const sd = links.find((x) => x.quality === 'SD 480p' && x.direct_download);
        const hd = links.find((x) => x.quality === 'HD 720p' && x.direct_download) || links.find((x) => x.quality === 'FHD 1080p' && x.direct_download);

        if (sd) picks.push({ n: 1, q: 'SD', ...sd });
        if (hd) picks.push({ n: 2, q: 'HD', ...hd });

        if (!picks.length) {
          return connRef.sendMessage(chat, { text: "❌ No working links found." }, { quoted: msg });
        }

        let qTxt = `*🎬 ${info.title}*\n\n📥 Choose Quality:\n\n`;
        for (const p of picks) qTxt += `${p.n}. *${p.q}* (${p.size})\n`;
        qTxt += "\n🔢 Reply number to download • 'done' to cancel";

        await connRef.sendMessage(chat, { image: { url: info.image }, caption: qTxt }, { quoted: msg });

        // Store session for this chat
        cache.set(`${chat}_pick`, { picks, title: info.title });

      } catch (e) {
        console.error("movie download error:", e);
        await connRef.sendMessage(chat, { text: "❌ Failed to process download." }, { quoted: msg });
        await connRef.sendMessage(chat, { react: { text: "❌", key: msg.key }});
      }
    });

    connRef.ev.on("messages.upsert", async ({ messages }) => {
      const msg = messages?.[0];
      if (!msg?.message?.conversation) return;

      const chat = msg.key.remoteJid;
      const session = cache.get(`${chat}_pick`);
      if (!session) return;

      const body = msg.message.conversation.trim();
      if (body.toLowerCase() === "done") {
        cache.delete(`${chat}_pick`);
        await connRef.sendMessage(chat, { text: "✅ Cancelled." }, { quoted: msg });
        return;
      }

      const pick = session.picks.find(p => p.n === parseInt(body));
      if (!pick) {
        await connRef.sendMessage(chat, { text: "❌ Invalid selection." }, { quoted: msg });
        return;
      }

      const size = pick.size.toLowerCase();
      const gb = size.includes("gb") ? parseFloat(size) : parseFloat(size) / 1024;
      if (gb > 2) {
        return connRef.sendMessage(chat, { text: `⚠️ File too large. Direct Link:\n${pick.direct_download}` }, { quoted: msg });
      }

      const safe = session.title.replace(/[\\/:*?"<>|]/g, "");
      const fname = `${BRAND} • ${safe} • ${pick.q}.mp4`;

      try {
        await connRef.sendMessage(chat, {
          document: { url: pick.direct_download },
          mimetype: "video/mp4",
          fileName: fname,
          caption: `🎬 *${session.title}*\n📊 Size: ${pick.size}\n\n🔥 ${BRAND}`
        }, { quoted: msg });

        await connRef.sendMessage(chat, { react: { text: "✅", key: msg.key }});
      } catch {
        await connRef.sendMessage(chat, { text: `❌ Failed. Direct Link:\n${pick.direct_download}` }, { quoted: msg });
      }

      cache.delete(`${chat}_pick`);
    });
  }

  wait();
}
