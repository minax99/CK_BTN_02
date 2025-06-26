const { cmd } = require('../lib/command');
const config = require('../settings');
const os = require('os');
const { runtime } = require('../lib/functions');

cmd({
    pattern: "menu",
    react: "📂",
    desc: "Check bot Commands.",
    category: "main",
    filename: __filename
}, async (conn, mek, m, { reply, prefix }) => {
    try {
        let teksnya = `
Hello  Ｉ ａｍ   𝗚𝗢𝗝𝗢 𝗠𝗗 𝗩1 ❯❯  
╭────────────────────●●► 
| *🛠️  𝙑𝙀𝙍𝙎𝙄𝙊𝙉:* ${require("../package.json").version} 
| *📡  𝙈𝙀𝙈𝙊𝙍𝙔:* ${(process.memoryUsage().heapUsed / 1024 / 1024).toFixed(2)}MB / ${Math.round(require('os').totalmem() / 1024 / 1024)}MB 
| *⏱️  𝗥𝗨𝗡𝗧𝗜𝗠𝗘:* ${runtime(process.uptime())} 
╰─────────────────────●●► 

🎥 *𝗚𝗢𝗝𝗢 𝗠𝗗 𝗠𝗘𝗡𝗨 𝗟𝗜𝗦𝗧* 🎥`;

        let imageUrl = "https://raw.githubusercontent.com/gojo18888/Photo-video-/refs/heads/main/file_000000003a2861fd8da00091a32a065a.png";

        await conn.sendMessage(m.chat, {
            image: { url: imageUrl },
            caption: teksnya,
            footer: "GOJO MENU SYSTEM",
            buttons: [
                { buttonId: `${prefix}ownermenu`, buttonText: { displayText: "OWNER MENU 🇱🇰" }, type: 1 },
                { buttonId: `${prefix}dlmenu`, buttonText: { displayText: "DOWNLOAD MENU 🇱🇰" }, type: 1 },
                { buttonId: `${prefix}logomenu`, buttonText: { displayText: "LOGO MENU 🇱🇰" }, type: 1 }
            ],
            headerType: 4
        }, { quoted: mek });

    } catch (e) {
        console.error(e);
        reply(`Error: ${e.message}`);
    }
});


// =========================
// 📥 DOWNLOAD MENU - TEXT ONLY, NO BUTTON
// =========================

cmd({
    pattern: "dlmenu",
    react: "🎬",
    desc: "Download Menu Text List",
    category: "download",
    filename: __filename
}, async (conn, mek, m, { reply, prefix }) => {
    try {
        let teksnya = `🎬 *𝗚𝗢𝗝𝗢 𝗗𝗢𝗪𝗡𝗟𝗢𝗔𝗗 𝗠𝗘𝗡𝗨* 🎬

ඔබට පහත Command භාවිතා කර Download කරගන්න පුළුවන්:

╭─────────────⭓
│ 📥 *YouTube Video* 
│ ➤ ${prefix}video <link or search>
│ 
│ 🎵 *YouTube Song* 
│ ➤ ${prefix}song <link or search>
│ 
│ 🎯 *TikTok Video* 
│ ➤ ${prefix}tiktok <link>
│ 
│ 🎬 *Instagram Reel* 
│ ➤ ${prefix}instagram <link>
╰─────────────⭓

_ඔයාට අවශ්‍ය Link එකක් හෝ Keyword එකක් එක්කර Command එක යොදන්න_`;

        reply(teksnya);

    } catch (e) {
        console.error(e);
        reply(`Error: ${e.message}`);
    }
});
