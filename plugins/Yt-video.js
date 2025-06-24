const { cmd } = require('../lib/command');
const yts = require('yt-search');
const ytdl = require('ytdl-core');
const cache = new Map();

let connRef = null;

cmd({
  pattern: 'video',
  alias: ['ytv'],
  desc: 'Search and download YouTube videos',
  react: '🎥',
  category: 'download',
  filename: __filename,
}, async (conn, mek, m, { from, args, reply }) => {
  try {
    connRef = conn;

    const query = args.join(' ').trim();
    if (!query) {
      await conn.sendMessage(from, { react: { text: '❌', key: mek.key } });
      return reply('Please provide a search term.\nExample: `.video funny cats`');
    }

    await conn.sendMessage(from, { react: { text: '🔍', key: mek.key } });

    const r = await yts(query);
    const videos = r.videos.slice(0, 5);
    if (videos.length === 0) {
      await conn.sendMessage(from, { react: { text: '❌', key: mek.key } });
      return reply('No videos found for your search.');
    }

    const rows = videos.map((v, i) => ({
      title: v.title.length > 40 ? v.title.slice(0, 40) + '…' : v.title,
      description: `${v.timestamp} | ${v.author.name}`,
      rowId: `ytv_${i}`
    }));

    cache.set(from, videos);

    const listMsg = {
      text: `*🎥 YouTube Video Search Results*\n\nSelect a video to download below.`,
      footer: '© Gojo | YouTube Downloader',
      title: '🔍 Search Results',
      buttonText: '📂 View Videos',
      sections: [{
        title: 'Videos',
        rows
      }]
    };

    await conn.sendMessage(from, listMsg, { quoted: mek });
    await conn.sendMessage(from, { react: { text: '✅', key: mek.key } });
  } catch (e) {
    console.error('video cmd error:', e);
    await conn.sendMessage(from, { react: { text: '❌', key: mek.key } });
    reply('*ERROR ❗ Something went wrong.*');
  }
});

if (!global.__video_list_handler) {
  global.__video_list_handler = true;

  const { setTimeout } = require('timers');

  function wait() {
    if (!connRef) return setTimeout(wait, 500);

    connRef.ev.on('messages.upsert', async ({ messages }) => {
      const msg = messages?.[0];
      if (!msg?.key || !msg.message) return;

      const sel = msg.message.listResponseMessage?.singleSelectReply?.selectedRowId;
      if (!sel || !sel.startsWith('ytv_')) return;

      const chat = msg.key.remoteJid;
      const index = Number(sel.replace('ytv_', ''));
      const list = cache.get(chat);
      if (!list || !list[index]) {
        await connRef.sendMessage(chat, { text: '❌ Session expired. Please search again.' }, { quoted: msg });
        return;
      }

      const video = list[index];

      try {
        await connRef.sendMessage(chat, { react: { text: '⏬', key: msg.key } });

        // Get video info
        const info = await ytdl.getInfo(video.url);

        // Choose best mp4 format with audio & video
        const format = ytdl.chooseFormat(info.formats, {
          quality: 'highest',
          filter: (f) => f.container === 'mp4' && f.hasAudio && f.hasVideo
        });

        if (!format || !format.url) {
          return connRef.sendMessage(chat, { text: '❌ Unable to retrieve a downloadable video format!' }, { quoted: msg });
        }

        // Size check (if available)
        let sizeMB = 0;
        if (format.contentLength) {
          sizeMB = Number(format.contentLength) / (1024 * 1024);
        }

        if (sizeMB > 90) { // limit to ~90MB to be safe on WhatsApp
          return connRef.sendMessage(chat, {
            text: `⚠️ Video is too large to send (${sizeMB.toFixed(2)} MB).\nPlease download manually:\n${video.url}`
          }, { quoted: msg });
        }

        await connRef.sendMessage(chat, {
          document: { url: format.url },
          mimetype: 'video/mp4',
          fileName: `${video.title.replace(/[^a-zA-Z0-9 ]/g, '')}.mp4`,
          caption: `*🎥 ${video.title}*\nDuration: ${video.timestamp}\nAuthor: ${video.author.name}\n\nSource: ${video.url}\n_Powered by sayura_`
        }, { quoted: msg });

        await connRef.sendMessage(chat, { react: { text: '✅', key: msg.key } });
      } catch (e) {
        console.error('video download error:', e);
        await connRef.sendMessage(chat, { text: '❌ Failed to download the video.' }, { quoted: msg });
        await connRef.sendMessage(chat, { react: { text: '❌', key: msg.key } });
      }
    });
  }

  wait();
}
