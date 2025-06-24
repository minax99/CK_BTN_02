const { cmd } = require('../lib/command');
const axios = require('axios');
const yts = require('yt-search');

let connRef = null;
const cache = new Map();

cmd({
    pattern: "ytlist",
    alias: ["ytvlist", "ytvideo"],
    desc: "Search YouTube videos and download via list selection",
    react: "🎬",
    category: "download",
    filename: __filename
}, async (conn, mek, m, { from, args, reply }) => {
    try {
        connRef = conn;

        const query = args.join(" ").trim();
        if (!query) {
            await conn.sendMessage(from, { react: { text: "❌", key: mek.key } });
            return reply("🔍 *Provide YouTube name or link!*\nExample: `.ytlist Lelena`");
        }

        await conn.sendMessage(from, { react: { text: "🔍", key: mek.key } });

        const search = await yts(query);
        const results = search.videos.slice(0, 10);

        if (!results.length) {
            await conn.sendMessage(from, { react: { text: "❌", key: mek.key } });
            return reply("❌ No results found.");
        }

        const rows = results.map((v, i) => ({
            title: v.title.length > 35 ? v.title.slice(0, 35) + "…" : v.title,
            description: `${v.timestamp} | ${v.author.name}`,
            rowId: `ytl_${i}`
        }));

        cache.set(from, results);

        const listMsg = {
            text: `*🎬 YouTube Search Results*\n\nSelect a video to download below.`,
            footer: "© Gojo | Video Downloader",
            title: "🔍 Your Search Result",
            buttonText: "📂 View Videos",
            sections: [{
                title: "Search Results",
                rows
            }]
        };

        await conn.sendMessage(from, listMsg, { quoted: mek });
        await conn.sendMessage(from, { react: { text: "✅", key: mek.key } });

    } catch (e) {
        console.error("ytlist error:", e);
        await conn.sendMessage(from, { react: { text: "❌", key: mek.key } });
        reply("*ERROR ❗ Something went wrong.*");
    }
});

if (!global.__ytlist_handler__) {
    global.__ytlist_handler__ = true;

    const { setTimeout } = require('timers');

    function wait() {
        if (!connRef) return setTimeout(wait, 500);

        connRef.ev.on("messages.upsert", async ({ messages }) => {
            const msg = messages?.[0];
            if (!msg?.key || !msg.message) return;

            const sel = msg.message.listResponseMessage?.singleSelectReply?.selectedRowId;
            if (!sel || !sel.startsWith("ytl_")) return;

            const chat = msg.key.remoteJid;
            const index = Number(sel.replace("ytl_", ""));
            const list = cache.get(chat);
            if (!list || !list[index]) {
                await connRef.sendMessage(chat, { text: "❌ Session expired. Search again." }, { quoted: msg });
                return;
            }

            const info = list[index];

            try {
                await connRef.sendMessage(chat, { react: { text: "⏬", key: msg.key } });

                const api = `https://apis.davidcyriltech.my.id/download/ytmp4?url=${encodeURIComponent(info.url)}`;
                const res = await axios.get(api);

                if (!res.data?.result?.download_url) {
                    return connRef.sendMessage(chat, { text: "❌ Download link not found!" }, { quoted: msg });
                }

                await connRef.sendMessage(chat, {
                    document: { url: res.data.result.download_url },
                    mimetype: 'video/mp4',
                    fileName: `${res.data.result.title || info.title}.mp4`,
                    caption: `*🎬 ${res.data.result.title || info.title}*\n\n_© Gojo Video Downloader_`
                }, { quoted: msg });

                await connRef.sendMessage(chat, { react: { text: "✅", key: msg.key } });
            } catch (e) {
                console.error("ytlist download error:", e);
                await connRef.sendMessage(chat, { text: "❌ Failed to download video." }, { quoted: msg });
                await connRef.sendMessage(chat, { react: { text: "❌", key: msg.key } });
            }
        });
    }

    wait();
}
