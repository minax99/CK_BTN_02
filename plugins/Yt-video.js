const { cmd } = require('../lib/command');
const yts = require('yt-search');
const ytdl = require('ytdl-core');
const fs = require('fs');
const path = require('path');
const os = require('os');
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

  async function downloadAndSendVideo(chat, video, msg) {
    try {
      await connRef.sendMessage(chat, { react: { text: '⏬', key: msg.key } });

      const info = await ytdl.getInfo(video.url);

      // Try to find best mp4 format with audio + video
      let format = ytdl.chooseFormat(info.formats, f => f.container === 'mp4' && f.hasAudio && f.hasVideo);
      if (!format) {
        // fallback: any format with audio & video
        format = ytdl.chooseFormat(info.formats, f => f.hasAudio && f.hasVideo);
      }

      if (!format) {
        return connRef.sendMessage(chat, { text: '❌ No suitable downloadable video format found.' }, { quoted: msg });
      }

      // Size check
      let sizeMB = 0;
      if (format.contentLength) {
        sizeMB = Number(format.contentLength) / (1024 * 1024);
        if (sizeMB > 90) {
          return connRef.sendMessage(chat, {
            text: `⚠️ Video is too large (${sizeMB.toFixed(2)} MB) to send.\nYou can download it manually here:\n${video.url}`
          }, { quoted: msg });
        }
      }

      // Prepare temp file path
      const tmpDir = path.join(os.tmpdir(), 'gojo-videos');
      if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });
      const fileNameSafe = video.title.replace(/[^a-zA-Z0-9 ]/g, '') || 'video';
      const filePath = path.join(tmpDir, `${fileNameSafe}-${Date.now()}.mp4`);

      // Stream download to file
      await new Promise((resolve, reject) => {
        const stream = ytdl.downloadFromInfo(info, { format });
        const writeStream = fs.createWriteStream(filePath);
        stream.pipe(writeStream);
        stream.on('error', reject);
        writeStream.on('finish', resolve);
        writeStream.on('error', reject);
      });

      // Send file
      await connRef.sendMessage(chat, {
        document: fs.readFileSync(filePath),
        mimetype: 'video/mp4',
        fileName: `${fileNameSafe}.mp4`,
        caption: `*🎥 ${video.title}*\nDuration: ${video.timestamp}\nAuthor: ${video.author.name}\n\nSource: ${video.url}\n_Powered by sayura_`
      }, { quoted: msg });

      // Cleanup temp file
      fs.unlinkSync(filePath);

      await connRef.sendMessage(chat, { react: { text: '✅', key: msg.key } });

    } catch (error) {
      console.error('video download error:', error);
      await connRef.sendMessage(chat, {
        text: `❌ Failed to download the video.\nYou can watch it here instead:\n${video.url}`
      }, { quoted: msg });
      await connRef.sendMessage(chat, { react: { text: '❌', key: msg.key } });
    }
  }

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
      downloadAndSendVideo(chat, video, msg);
    });
  }

  wait();
}
