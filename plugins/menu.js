const { cmd } = require('../lib/command');
const os = require('os');
const { runtime } = require('../lib/functions');

// ===== MAIN MENU (List Message) =====
cmd({
    pattern: "menu",
    react: "📂",
    desc: "Check bot Commands.",
    category: "main",
    filename: __filename
}, async (conn, mek, m, { reply, prefix }) => {
    try {
        const sections = [
            {
                title: "Main Menu Sections",
                rows: [
                    { title: "OWNER MENU 🇱🇰", description: "Bot Owner Only Commands", rowId: `${prefix}ownermenu` },
                    { title: "DOWNLOAD MENU 🇱🇰", description: "Download related commands", rowId: `${prefix}dlmenu` },
                    { title: "LOGO MENU 🇱🇰", description: "Logo related commands", rowId: `${prefix}logomenu` },
                    { title: "CONVERT MENU 🇱🇰", description: "Convert media commands", rowId: `${prefix}convertmenu` },
                    { title: "GROUP MENU 🇱🇰", description: "Group related commands", rowId: `${prefix}groupmenu` },
                    { title: "AI MENU 🇱🇰", description: "AI commands", rowId: `${prefix}aimenu` },
                    { title: "ANIME MENU 🇱🇰", description: "Anime search commands", rowId: `${prefix}animemenu` },
                    { title: "FUN MENU 🇱🇰", description: "Fun commands", rowId: `${prefix}funmenu` },
                    { title: "MAIN MENU 🇱🇰", description: "Owner bug commands", rowId: `${prefix}mainmenu` },
                    { title: "OTHER MENU 🇱🇰", description: "Random commands", rowId: `${prefix}othermenu` }
                ]
            }
        ];

        const listMessage = {
            text: `👋 Hello! I am GOJO MD V1
╭─────────────────────────────
| *🛠️ VERSION:* ${require("../package.json").version}
| *📡 MEMORY:* ${(process.memoryUsage().heapUsed / 1024 / 1024).toFixed(2)}MB / ${Math.round(os.totalmem() / 1024 / 1024)}MB
| *⏱️ RUNTIME:* ${runtime(process.uptime())}
╰─────────────────────────────

*Select a menu section:*`,
            footer: "© GOJO BOT",
            title: "GOJO MAIN MENU",
            buttonText: "Open Menu",
            sections
        };

        await conn.sendMessage(m.chat, listMessage, { quoted: mek });
    } catch (e) {
        console.error(e);
        reply(`Error: ${e.message}`);
    }
});

// ===== DOWNLOAD MENU (Plain Text, No Buttons) =====
cmd({
    pattern: "dlmenu",
    react: "🎬",
    desc: "Download Menu Text List",
    category: "download",
    filename: __filename
}, async (conn, mek, m, { reply, prefix }) => {
    try {
        const text = `🎬 *GOJO DOWNLOAD MENU* 🎬

ඔබට පහත commands භාවිතා කර download කරගන්න පුළුවන්:

╭─────────────⭓
│ 📥 YouTube Video 
│ ➤ ${prefix}video <link or search>
│
│ 🎵 YouTube Song 
│ ➤ ${prefix}song <link or search>
│
│ 🎯 TikTok Video 
│ ➤ ${prefix}tiktok <link>
│
│ 🎬 Instagram Reel 
│ ➤ ${prefix}instagram <link>
╰─────────────⭓

_ඔබට අවශ්‍ය link එකක් හෝ keyword එකක් එක්කර command එක යොදන්න_`;

        await reply(text);
    } catch (e) {
        console.error(e);
        reply(`Error: ${e.message}`);
    }
});

// ===== OWNER MENU (Example Submenu List Message) =====
cmd({
    pattern: "ownermenu",
    react: "👑",
    desc: "Owner Only Commands",
    category: "owner",
    filename: __filename
}, async (conn, mek, m, { reply, prefix }) => {
    try {
        const sections = [
            {
                title: "Owner Commands",
                rows: [
                    { title: "Restart Bot", description: "Restart the bot process", rowId: `${prefix}restart` },
                    { title: "Shutdown Bot", description: "Shutdown the bot", rowId: `${prefix}shutdown` },
                    { title: "Broadcast Message", description: "Send broadcast", rowId: `${prefix}broadcast` }
                ]
            }
        ];

        const listMessage = {
            text: "👑 Owner Menu - Select command",
            footer: "© GOJO BOT",
            title: "OWNER MENU",
            buttonText: "Select Owner Command",
            sections
        };

        await conn.sendMessage(m.chat, listMessage, { quoted: mek });
    } catch (e) {
        console.error(e);
        reply(`Error: ${e.message}`);
    }
});
