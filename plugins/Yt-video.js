const { cmd } = require('../lib/command');
const yts = require('yt-search');
const ytdl = require('ytdl-core');

const cache = new Map();
let connRef = null;

cmd({
  pattern: 'video',
  alias: ['ytv'],
  desc: 'Search and download YouTube videos with quality selection',
  react: '🎥',
  category: 'download',
  filename: __filename,
}, async (conn, mek, m, { from, args, reply }) => {
  try {
    connRef = conn;
    const query = args.join(' ').trim();
    if (!query) {
      await conn.sendMessage(from, { react: { text: '❌', key: mek.key } });
      return reply('Please provide a search term or YouTube link.');
    }

    await conn.sendMessage(from, { react: { text: '🔍', key: mek.key } });

    const searchResult = await yts(query);
    const videos = searchResult.videos.slice(0, 5);

    if (!videos.length) {
      await conn.sendMessage(from, { react: { text: '❌', key: mek.key } });
      return reply('No videos found for your search.');
    }

    cache.set(from, { videos });

    const rows = videos.map((v, i) => ({
      title: v.title.length > 35 ? v.title.slice(0, 35) + '…' : v.title,
      description: `${v.timestamp} | ${v.author.name}`,
      rowId: `vid_${i}`,
    }));

    const listMsg = {
      text: '*🎬 Video Search Results*\n\nSelect a video to see available qualities:',
      footer: '© Gojo | Video Downloader',
      title: '🔍 Your Search Result',
      buttonText: '🎥 Select Video',
      sections: [{ title: 'Videos', rows }],
    };

    await conn.sendMessage(from, listMsg, { quoted: mek });
    await conn.sendMessage(from, { react: { text: '✅', key: mek.key } });
  } catch (e) {
    console.error('video command error:', e);
    await conn.sendMessage(from, { react: { text: '❌', key: mek.key } });
    reply('❌ Something went wrong. Please try again later.');
  }
});

// Handler for video selection & quality selection
if (!global.__video_handler) {
  global.__video_handler = true;

  function wait() {
    if (!connRef) return setTimeout(wait, 500);

    connRef.ev.on('messages.upsert', async ({ messages }) => {
      const msg = messages?.[0];
      if (!msg?.key || !msg.message) return;

      // Step 1: User selects video
      const selVideo = msg.message.listResponseMessage?.singleSelectReply?.selectedRowId;
      if (selVideo && selVideo.startsWith('vid_')) {
        const chat = msg.key.remoteJid;
        const index = Number(selVideo.replace('vid_', ''));
        const cacheData = cache.get(chat);

        if (!cacheData || !cacheData.videos[index]) {
          await connRef.sendMessage(chat, { text: '❌ Session expired. Search again.' }, { quoted: msg });
          return;
        }

        const video = cacheData.videos[index];
        // Fetch video info and available qualities using ytdl-core
        try {
          await connRef.sendMessage(chat, { react: { text: '⌛', key: msg.key } });

          const info = await ytdl.getInfo(video.url);
          const formats = ytdl.filterFormats(info.formats, 'videoandaudio');

          // Extract unique qualities & prepare buttons
          const qualities = [...new Set(formats.map(f => f.qualityLabel).filter(Boolean))].sort((a,b) => {
            const getNum = q => parseInt(q);
            return getNum(b) - getNum(a);
          });

          cache.set(chat, { ...cacheData, selectedVideo: video, formats });

          const rows = qualities.map((q, i) => ({
            title: q,
            rowId: `qual_${i}`
          }));

          const listMsg = {
            text: `*🎬 ${video.title}*\n\nSelect quality to download:`,
            footer: '© Gojo | Video Downloader',
            title: '🎞️ Select Quality',
            buttonText: '📥 Select Quality',
            sections: [{ title: 'Qualities', rows }],
          };

          await connRef.sendMessage(chat, listMsg, { quoted: msg });
          await connRef.sendMessage(chat, { react: { text: '✅', key: msg.key } });
        } catch (e) {
          console.error('quality list error:', e);
          await connRef.sendMessage(chat, { text: '❌ Failed to fetch qualities.' }, { quoted: msg });
        }

        return;
      }

      // Step 2: User selects quality
      const selQual = msg.message.listResponseMessage?.singleSelectReply?.selectedRowId;
      if (selQual && selQual.startsWith('qual_')) {
        const chat = msg.key.remoteJid;
        const index = Number(selQual.replace('qual_', ''));
        const cacheData = cache.get(chat);

        if (!cacheData || !cacheData.selectedVideo || !cacheData.formats) {
          await connRef.sendMessage(chat, { text: '❌ Session expired. Search again.' }, { quoted: msg });
          return;
        }

        const video = cacheData.selectedVideo;
        const formats = cacheData.formats;

        // Find format by quality label
        const qualities = [...new Set(formats.map(f => f.qualityLabel).filter(Boolean))].sort((a,b) => {
          const getNum = q => parseInt(q);
          return getNum(b) - getNum(a);
        });

        const selectedQuality = qualities[index];
        const format = formats.find(f => f.qualityLabel === selectedQuality && f.hasAudio && f.hasVideo);

        if (!format || !format.url) {
          await connRef.sendMessage(chat, { text: '❌ Format not found.' }, { quoted: msg });
          return;
        }

        await connRef.sendMessage(chat, { react: { text: '⏬', key: msg.key } });

        try {
          await connRef.sendMessage(chat, {
            video: { url: format.url },
            caption: `*🎬 ${video.title}*\nQuality: ${selectedQuality}\n\n_Powered by Gojo_`,
          }, { quoted: msg });

          await connRef.sendMessage(chat, { react: { text: '✅', key: msg.key } });
        } catch (e) {
          console.error('download error:', e);
          await connRef.sendMessage(chat, { text: '❌ Failed to send video.' }, { quoted: msg });
          await connRef.sendMessage(chat, { react: { text: '❌', key: msg.key } });
        }
        return;
      }
    });
  }

  wait();
}
