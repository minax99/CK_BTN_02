const { cmd } = require('../lib/command');
const yts = require('yt-search');
const playdl = require('play-dl');
const fs = require('fs');
const path = require('path');
const os = require('os');

const cache = new Map();
let connRef = null;

cmd({
  pattern: 'video',
  alias: ['ytv'],
  desc: 'Search and download YouTube videos (using play-dl)',
  react: '🎥',
  category: 'download',
  filename: __filename,
}, async (conn, mek, m, { from, args, reply }) => {
  try {
    connRef = conn;

    const query = args.join(' ').trim();
    if (!query) {
      await conn.sendMessage(from, { react: { text: '❌', key: mek.key } });
      return reply('Please provide search terms.\nExample: `.video funny cats`');
    }

    await conn.sendMessage(from, { react: { text: '🔍', key: mek.key } });

    const searchResult = await yts(query);
    const videos = searchResult.videos.slice(0, 5);
    if (videos.length === 0) {
      await conn.sendMessage(from, { react: { text: '❌', key: mek.key } });
      return reply('No videos found for your search.');
    }

    const rows = videos.map((v, i) => ({
      title: v.title.length > 40 ? v.title.slice(0, 40) + '…' : v.title,
      description: `${v.timestamp} | ${v.author.name}`,
      rowId: `ytv_${i}`,
    }));

    cache.set(from, videos);

    const listMsg = {
      text: '*🎥 YouTube Video Search Results*\n\nSelect a video to download below.',
      footer: '© Gojo | YouTube Downloader',
      title: '🔍 Search Results',
      buttonText: '📂 View Videos',
      sections: [{ title: 'Videos', rows }],
    };

    await conn.sendMessage(from, listMsg, { quoted: mek });
    await conn.sendMessage(from, { react: { text: '✅', key: mek.key } });
  } catch (err) {
    console.error('video cmd error:', err);
    await conn.sendMessage(from, { react: { text: '❌', key: mek.key } });
    reply('*ERROR ❗ Something went wrong.*');
  }
});

if (!global.__video_list_handler) {
  global.__video_list_handler = true;

  const { setTimeout } = require('timers');

  async function streamToFile(stream, filepath) {
    return new Promise((resolve, reject) => {
      const writeStream = fs.createWriteStream(filepath);
      stream.pipe(writeStream);
      stream.on('error', reject);
      writeStream.on('finish', resolve);
      writeStream.on('error', reject);
    });
  }

  async function downloadAndSendVideo(chat, video, msg) {
    try {
      await connRef.sendMessage(chat, { react: { text: '⏬', key: msg.key } });

      // Get video info and formats using play-dl
      const info = await playdl.video_info(video.url);
      const formats = info.formats;

      // Try best combined audio+video format (container mp4 or webm)
      let format = formats
        .filter(f => f.audio && f.video && (f.container === 'mp4' || f.container === 'webm'))
        .sort((a, b) => b.bitrate - a.bitrate)[0];

      // If no combined found, try any with audio+video
      if (!format) {
        format = formats.filter(f => f.audio && f.video).sort((a, b) => b.bitrate - a.bitrate)[0];
      }

      if (!format) {
        throw new Error('No suitable video format found');
      }

      // Prepare temp file path
      const tmpDir = path.join(os.tmpdir(), 'gojo-videos');
      if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });

      const safeTitle = video.title.replace(/[^a-zA-Z0-9 ]/g, '') || 'video';
      const filePath = path.join(tmpDir, `${safeTitle}-${Date.now()}.${format.container}`);

      // Download stream to file
      const stream = await playdl.stream(format.url);
      await streamToFile(stream.stream, filePath);

      // Send video as document
      await connRef.sendMessage(chat, {
        document: fs.readFileSync(filePath),
        mimetype: format.mimeType || 'video/mp4',
        fileName: `${safeTitle}.${format.container}`,
        caption: `*🎥 ${video.title}*\nDuration: ${video.timestamp}\nAuthor: ${video.author.name}\n\nSource: ${video.url}\n_Powered by sayura_`,
      }, { quoted: msg });

      fs.unlinkSync(filePath);
      await connRef.sendMessage(chat, { react: { text: '✅', key: msg.key } });
    } catch (videoError) {
      console.error('Video download failed:', videoError);

      // Audio-only fallback
      try {
        const info = await playdl.video_info(video.url);
        const formats = info.formats;

        // Find best audio-only format (prefer mp3 or m4a)
        let format = formats
          .filter(f => f.audio && !f.video)
          .sort((a, b) => b.audioBitrate - a.audioBitrate)[0];

        if (!format) throw new Error('No suitable audio-only format found');

        const tmpDir = path.join(os.tmpdir(), 'gojo-audios');
        if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });

        const safeTitle = video.title.replace(/[^a-zA-Z0-9 ]/g, '') || 'audio';
        const ext = format.container || 'mp3';
        const filePath = path.join(tmpDir, `${safeTitle}-${Date.now()}.${ext}`);

        const stream = await playdl.stream(format.url);
        await streamToFile(stream.stream, filePath);

        await connRef.sendMessage(chat, {
          audio: fs.readFileSync(filePath),
          mimetype: format.mimeType || 'audio/mpeg',
          ptt: false,
          fileName: `${safeTitle}.${ext}`,
          caption: `🎧 Audio of: *${video.title}*\nAuthor: ${video.author.name}\n\nSource: ${video.url}\n_Powered by sayura_`,
        }, { quoted: msg });

        fs.unlinkSync(filePath);
        await connRef.sendMessage(chat, { react: { text: '✅', key: msg.key } });
      } catch (audioError) {
        console.error('Audio fallback failed:', audioError);

        await connRef.sendMessage(chat, {
          text: `❌ Failed to download video and audio.\nYou can watch/listen here instead:\n${video.url}`
        }, { quoted: msg });
        await connRef.sendMessage(chat, { react: { text: '❌', key: msg.key } });
      }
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
