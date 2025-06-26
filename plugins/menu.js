const { cmd } = require('../lib/command');
const config = require('../settings');
const os = require('os');
const { getBuffer, getGroupAdmins, getRandom, h2k, isUrl, Json, fetchJson , runtime ,sleep } = require('../lib/functions');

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

*║  🎥❮❮  𝗚𝗢𝗝𝗢 𝗠𝗗 𝗩1 𝗠𝗘𝗡𝗨 𝗟𝗜𝗦𝗧❯❯  🎥 ║*`;

        let imageUrl = "https://raw.githubusercontent.com/gojo18888/Photo-video-/refs/heads/main/file_000000003a2861fd8da00091a32a065a.png";

        let vpsOptions = [
            { title: "ᴏᴡɴᴇʀ menu 🇱🇰", description: "Bot Owner Only Commands", id: `${prefix}ownermenu` },
            { title: "ᴅᴏᴡɴʟᴏᴀᴅ menu 🇱🇰", description: "Get Bot Download Menu", id: `${prefix}dlmenu` },
            { title: "LOGO MENU 🇱🇰", description: "Get Bot logo Menu", id: `${prefix}logomenu` },
            { title: "ᴄᴏɴᴠᴇʀᴛ menu 🇱🇰", description: "Get Bot Convert Menu", id: `${prefix}convertmenu` },
            { title: "ɢʀᴏᴜᴘ ᴍᴇɴᴜ 🇱🇰", description: "Get Group Only Commands", id: `${prefix}groupmenu` },
            { title: "ᴀɪ ᴍᴇɴᴜ 🇱🇰", description: "Get Bot AI Commands List", id: `${prefix}aimenu` },
            { title: "𝙰𝙽𝙸𝙼𝙴 menu 🇱🇰", description: "Get Bot Search Menu", id: `${prefix}animemenu` },
            { title: "ꜰᴜɴ menu 🇱🇰", description: "Fun Joke Menu Bot", id: `${prefix}funmenu` },
            { title: "𝙼𝙰𝙸𝙽 menu 🇱🇰", description: "Owner Only Bug Menu", id: `${prefix}mainmenu` },
            { title: "𝙾𝚃𝙷𝙴𝚁 ᴍᴇɴᴜ️ 🇱🇰", description: "Random Commands Menu", id: `${prefix}othermenu` }
        ];

        let buttonSections = [
            {
                title: "List of GOJO MOVIE X Bot Commands",
                highlight_label: "GOJO MOVIE X",
                rows: vpsOptions
            }
        ];

        let buttons = [
            {
                buttonId: "action",
                buttonText: { displayText: "Select Menu" },
                type: 4,
                nativeFlowInfo: {
                    name: "single_select",
                    paramsJson: JSON.stringify({
                        title: "Choose Menu Tab 📖",
                        sections: buttonSections
                    })
                }
            }
        ];

        conn.sendMessage(m.chat, {
            buttons,
            headerType: 1,
            viewOnce: true,
            caption: teksnya,
            image: { url: imageUrl },
            contextInfo: {
                mentionedJid: [m.sender],
                forwardingScore: 999,
                isForwarded: true,
                forwardedNewsletterMessageInfo: {
                    newsletterName: `GOJO💗`,
                    serverMessageId: 143
                }
            }
        }, { quoted: mek });

    } catch (e) {
        console.error(e);
        reply(`Error: ${e.message}`);
    }
});


// =========================
// 📥 DOWNLOAD MENU SUB-ITEMS
// =========================

cmd({
    pattern: "dlmenu",
    react: "🎬",
    desc: "Download Menu",
    category: "download",
    filename: __filename
}, async (conn, mek, m, { reply, prefix }) => {
    try {
        let teksnya = `*🎬 𝗚𝗢𝗝𝗢 𝗗𝗢𝗪𝗡𝗟𝗢𝗔𝗗 𝗠𝗘𝗡𝗨 🎬*\n_Select an option from below:_`;

        let dlOptions = [
            { title: "YouTube Video 🇱🇰", description: "Download YouTube Videos", id: `${prefix}video` },
            { title: "YouTube Song 🇱🇰", description: "Download YouTube Audio", id: `${prefix}song` },
            { title: "TikTok Video 🇱🇰", description: "Download TikTok Video (No Watermark)", id: `${prefix}tiktok` },
            { title: "Instagram Reel 🇱🇰", description: "Download Instagram Video", id: `${prefix}instagram` },
        ];

        let sections = [
            {
                title: "Download Options",
                highlight_label: "DOWNLOAD X MENU",
                rows: dlOptions
            }
        ];

        let buttons = [
            {
                buttonId: "action",
                buttonText: { displayText: "Select Download Option" },
                type: 4,
                nativeFlowInfo: {
                    name: "single_select",
                    paramsJson: JSON.stringify({
                        title: "Choose Download Type 🎬",
                        sections: sections
                    })
                }
            }
        ];

        conn.sendMessage(m.chat, {
            buttons,
            headerType: 1,
            viewOnce: true,
            caption: teksnya,
            image: { url: "https://raw.githubusercontent.com/gojo18888/Photo-video-/refs/heads/main/file_000000003a2861fd8da00091a32a065a.png" },
            contextInfo: {
                mentionedJid: [m.sender],
                forwardingScore: 999,
                isForwarded: true,
                forwardedNewsletterMessageInfo: {
                    newsletterName: `GOJO💗`,
                    serverMessageId: 144
                }
            }
        }, { quoted: mek });

    } catch (e) {
        console.error(e);
        reply(`Error: ${e.message}`);
    }
});
