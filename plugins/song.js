const { cmd } = require('../lib/command');
const yts = require('yt-search');
const axios = require('axios');

let connRef = null;
const cache = new Map(); // session: chat → result list

cmd({
  pattern: "song",
  alias: ["music", "songs"],
  desc: "Search and download songs from YouTube.",
  react: "🎶",
  category: "music",
  filename: __filename
}, async (conn, mek, m, { from, args, reply }) => {
  try {
    connRef = conn;

    const query = args.join(" ").trim();
    if (!query) {
      await conn.sendMessage(from, { react: { text: "❌", key: mek.key }});
      return reply("Type a song name to search!\nExample: `.song Adele Hello`");
    }

    await conn.sendMessage(from, { react: { text: "🔍", key: mek.key } });

    const res = await yts(query);
    const results = res.videos.slice(0, 10);

    if (!results || results.length === 0) {
      await conn.sendMessage(from, { react: { text: "❌", key: mek.key }});
      return reply("❌ No songs found for your search.");
    }

    const rows = results.map((v, i) => ({
      title: v.title.length > 35 ? v.title.slice(0, 35) + "…" : v.title,
      description: `${v.timestamp} | ${v.author.name}`,
      rowId: `song_${i}`
    }));

    cache.set(from, results); // store session

    const listMsg = {
      text: `*🎶 Song Search Results*\n\nSelect a song to download below.`,
      footer: "© Gojo | Music Finder",
      title: "🔍 Your Search Result",
      buttonText: "🎧 View Songs",
      sections: [{
        title: "Search Results",
        rows
      }]
    };

    await conn.sendMessage(from, listMsg, { quoted: mek });
    await conn.sendMessage(from, { react: { text: "✅", key: mek.key }});
  } catch (e) {
    console.error("song error:", e);
    await conn.sendMessage(from, { react: { text: "❌", key: mek.key }});
    reply("*ERROR ❗ Something went wrong.*");
  }
});

if (!global.__song_list_handler) {
  global.__song_list_handler = true;

  const { setTimeout } = require('timers');

  function wait() {
    if (!connRef) return setTimeout(wait, 500);

    connRef.ev.on("messages.upsert", async ({ messages }) => {
      const msg = messages?.[0];
      if (!msg?.key || !msg.message) return;

      const sel = msg.message.listResponseMessage?.singleSelectReply?.selectedRowId;
      if (!sel || !sel.startsWith("song_")) return;

      const chat = msg.key.remoteJid;
      const index = Number(sel.replace("song_", ""));
      const list = cache.get(chat);
      if (!list || !list[index]) {
        await connRef.sendMessage(chat, { text: "❌ Session expired. Please search again." }, { quoted: msg });
        return;
      }

      const info = list[index];

      try {
        await connRef.sendMessage(chat, { react: { text: "⏬", key: msg.key }});
        
        const api = `https://vihangayt.me/download/ytmp3?url=${encodeURIComponent(info.url)}`;
        const dl = await axios.get(api);

        if (!dl.data?.url) {
          return connRef.sendMessage(chat, { text: "❌ Download link not found!" }, { quoted: msg });
        }

        await connRef.sendMessage(chat, {
          audio: { url: dl.data.url },
          mimetype: 'audio/mpeg',
          fileName: dl.data.title || "song.mp3",
          ptt: false,
          caption: `*🎶 ${dl.data.title || info.title}*\n\nSource: ${info.url}\n_Powered by Gojo_`
        }, { quoted: msg });

        await connRef.sendMessage(chat, { react: { text: "✅", key: msg.key }});
      } catch (e) {
        console.error("song download error:", e);
        await connRef.sendMessage(chat, { text: "❌ Failed to download the song." }, { quoted: msg });
        await connRef.sendMessage(chat, { react: { text: "❌", key: msg.key }});
      }
    });
  }

  wait();
}
