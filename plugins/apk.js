const { cmd } = require('../lib/command');
const scraper = require("../lib/scraper");
const { getBuffer } = require('../lib/functions');
const axios = require('axios');

let connRef = null;
const cache = new Map(); // chat-specific search cache

cmd({
    pattern: "apk",
    desc: "Search & Download Apk with button UI",
    use: ".apk <app_name>",
    react: "📥",
    category: "download",
    filename: __filename
},
async (conn, mek, m, { from, args, reply }) => {
    try {
        connRef = conn;

        const query = args.join(" ").trim();
        if (!query) {
            await conn.sendMessage(from, { react: { text: '❌', key: mek.key } });
            return reply(`*Please provide an app name 📍*\nExample: \`.apk whatsapp\``);
        }

        await conn.sendMessage(from, { react: { text: '🔍', key: mek.key } });
        const results = await scraper.aptoideSearch(query);

        if (!Array.isArray(results) || results.length === 0) {
            await conn.sendMessage(from, { react: { text: '❌', key: mek.key } });
            return reply("❌ No apps found for your search.");
        }

        const rows = results.map((app, i) => ({
            title: app.appname?.slice(0, 35) || "App",
            description: app.size || "Size unknown",
            rowId: `apk_${i}`
        }));

        cache.set(from, results);

        const listMsg = {
            text: `*📱 APK Search Results*\n\nSelect an app to download below:`,
            footer: "⚡ GOJO APK DOWNLOADER",
            title: "📲 Available Apps",
            buttonText: "📂 View Apps",
            sections: [{
                title: "Search Results",
                rows
            }]
        };

        await conn.sendMessage(from, listMsg, { quoted: mek });
        await conn.sendMessage(from, { react: { text: '✅', key: mek.key } });

    } catch (e) {
        console.error(e);
        await conn.sendMessage(from, { react: { text: '❌', key: mek.key } });
        reply(`Error: ${e.message}`);
    }
});

if (!global.__apk_list_handler) {
    global.__apk_list_handler = true;

    const { setTimeout } = require('timers');

    function wait() {
        if (!connRef) return setTimeout(wait, 500);

        connRef.ev.on("messages.upsert", async ({ messages }) => {
            const msg = messages?.[0];
            if (!msg?.key || !msg.message) return;

            const sel = msg.message.listResponseMessage?.singleSelectReply?.selectedRowId;
            if (!sel || !sel.startsWith("apk_")) return;

            const chat = msg.key.remoteJid;
            const index = Number(sel.replace("apk_", ""));
            const list = cache.get(chat);

            if (!list || !list[index]) {
                await connRef.sendMessage(chat, { text: "❌ Session expired. Please search again." }, { quoted: msg });
                return;
            }

            const appInfo = list[index];

            try {
                await connRef.sendMessage(chat, { react: { text: "⏬", key: msg.key } });
                
                const buff = await getBuffer(appInfo.link);
                if (!buff) throw new Error("Failed to fetch apk file.");

                await connRef.sendMessage(
                    chat,
                    {
                        document: buff,
                        caption: `📲 *${appInfo.appname}*\nSize: ${appInfo.size || "Unknown"}\n\n⚡ _Powered by GOJO_`,
                        mimetype: "application/vnd.android.package-archive",
                        fileName: `${appInfo.appname || "app"}.apk`,
                    },
                    { quoted: msg }
                );

                await connRef.sendMessage(chat, { react: { text: "✅", key: msg.key } });

            } catch (e) {
                console.error(e);
                await connRef.sendMessage(chat, { text: "❌ Failed to send apk." }, { quoted: msg });
                await connRef.sendMessage(chat, { react: { text: "❌", key: msg.key } });
            }
        });
    }

    wait();
}
