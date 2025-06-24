const { cmd } = require('../lib/command');
const { ytsearch } = require('@dark-yasiya/yt-dl.js');
const fetch = require("node-fetch");



const cache = new Map();
let connRef = null;

cmd({
    pattern: "video",
    alias: ["ytvideo", "mp4"],
    react: "📽",
    desc: "Download YouTube video (MP4)",
    category: "download",
    use: ".video <query>",
    filename: __filename
}, async (conn, mek, m, { from, reply, q }) => {
    try {
        connRef = conn;
        
        if (!q) return reply("❓ What video do you want to download? Please provide a search term.");

        await conn.sendMessage(from, { react: { text: "🔍", key: mek.key } });

        const apiSearch = `https://www.dark-yasiya-api.site/search/yt?text=${encodeURIComponent(q)}`;
        const res = await fetch(apiSearch);
        const data = await res.json();

        if (!data?.status || !data?.results?.length) {
            await conn.sendMessage(from, { react: { text: "❌", key: mek.key } });
            return reply("❌ No results found.");
        }

        const rows = data.results.map((v, i) => ({
            title: v.title.length > 35 ? v.title.slice(0, 35) + "…" : v.title,
            description: `Duration: ${v.timestamp || "N/A"}`,
            rowId: `yt_${i}`
        }));

        cache.set(from, data.results);

        const listMsg = {
            text: `*🎬 YouTube Video Search*\n\nSelect a video below to download.`,
            footer: "© Gojo | YouTube Downloader",
            title: "🔍 Your Search Result",
            buttonText: "📂 View Videos",
            sections: [{
                title: "Search Results",
                rows
            }]
        };

        await conn.sendMessage(from, listMsg, { quoted: mek });
        await conn.sendMessage(from, { react: { text: "✅", key: mek.key } });

    } catch (error) {
        console.error(error);
        reply(`❌ An error occurred: ${error.message}`);
    }
});

if (!global.__yt_list_handler) {
    global.__yt_list_handler = true;

    const { setTimeout } = require('timers');

    function wait() {
        if (!connRef) return setTimeout(wait, 500);

        connRef.ev.on("messages.upsert", async ({ messages }) => {
            const msg = messages?.[0];
            if (!msg?.key || !msg.message) return;

            const sel = msg.message.listResponseMessage?.singleSelectReply?.selectedRowId;
            if (!sel || !sel.startsWith("yt_")) return;

            const chat = msg.key.remoteJid;
            const index = Number(sel.replace("yt_", ""));
            const list = cache.get(chat);

            if (!list || !list[index]) {
                await connRef.sendMessage(chat, { text: "❌ Session expired. Please search again." }, { quoted: msg });
                return;
            }

            const { title, thumbnail, timestamp, url } = list[index];
            const videoUrl = encodeURIComponent(url);

            try {
                await connRef.sendMessage(chat, { react: { text: "⏬", key: msg.key } });

                const api1 = `https://www.dark-yasiya-api.site/download/ytmp4?url=${videoUrl}`;
                const api2 = `https://apis.davidcyriltech.my.id/download/ytmp4?url=${videoUrl}`;

                let data;
                try {
                    const res1 = await fetch(api1);
                    data = await res1.json();
                    if (!data?.success || !data?.result?.download_url) throw new Error("Primary API Failed");
                } catch {
                    const res2 = await fetch(api2);
                    data = await res2.json();
                    if (!data?.success || !data?.result?.download_url) throw new Error("Both APIs Failed");
                }

                const downloadUrl = data.result.download_url;

                await connRef.sendMessage(chat, {
                    image: { url: thumbnail },
                    caption: `🎬 *Title:* ${title}\n⏱️ *Duration:* ${timestamp}\n\n_> Powered by Malvin_`
                }, { quoted: msg });

                await connRef.sendMessage(chat, {
                    video: { url: downloadUrl },
                    mimetype: "video/mp4",
                    caption: `✅ *Downloaded Successfully!*\n\n_> Powered by Malvin_`
                }, { quoted: msg });

                await connRef.sendMessage(chat, { react: { text: "✅", key: msg.key } });

            } catch (e) {
                console.error("Download Error:", e);
                await connRef.sendMessage(chat, { text: "❌ Failed to download video." }, { quoted: msg });
                await connRef.sendMessage(chat, { react: { text: "❌", key: msg.key } });
            }
        });
    }

    wait();
}
