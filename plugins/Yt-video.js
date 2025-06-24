const { cmd } = require('../lib/command');
const yts = require('yt-search');
const axios = require('axios');

const cache = new Map();
let connRef = null;

cmd({
  pattern: 'video',
  alias: ['ytv'],
  react: '🎥',
  desc: 'Search and download YouTube video',
  category: 'download',
  filename: __filename
}, async (conn, mek, m, { from, reply, q }) => {
  try {
    connRef = conn;

    if (!q) return reply('❓ Please provide a search term for the video.');

    await conn.sendMessage(from, { react: { text: '🔍', key: mek.key } });

    const searchResult = await yts(q);
    if (!searchResult || !searchResult.videos.length)
      return reply('❌ No videos found.');

    const videos = searchResult.videos.slice(0, 10);

    const sections = [{
      title: 'Search Results',
      rows: videos.map((v, i) => ({
        title: v.title.length > 40 ? v.title.slice(0, 40) + '…' : v.title,
        description: `Duration: ${v.timestamp} | Views: ${v.views}`,
        rowId: `yt_${i}`
      }))
    }];

    cache.set(from, videos);

    const listMessage = {
      text: '*🎬 YouTube Video Search Results*',
      footer: '© YourBotName',
      title: 'Select a video to download',
      buttonText: 'Select Video',
      sections
    };

    await conn.sendMessage(from, listMessage, { quoted: mek });

    await conn.sendMessage(from, { react: { text: '✅', key: mek.key } });

  } catch (error) {
    console.error(error);
    reply(`❌ Error: ${error.message}`);
  }
});

if (!global.__yt_video_handler) {
  global.__yt_video_handler = true;

  connRef?.ev.on('messages.upsert', async ({ messages }) => {
    try {
      const msg = messages?.[0];
      if (!msg?.key || !msg.message) return;

      const sel = msg.message.listResponseMessage?.singleSelectReply?.selectedRowId;
      if (!sel || !sel.startsWith('yt_')) return;

      const chat = msg.key.remoteJid;
      const index = Number(sel.replace('yt_', ''));
      const videos = cache.get(chat);

      if (!videos || !videos[index]) {
        await connRef.sendMessage(chat, { text: '❌ Session expired. Please search again.' }, { quoted: msg });
        return;
      }

      const video = videos[index];

      await connRef.sendMessage(chat, { react: { text: '⏬', key: msg.key } });

      // Use some free youtube mp4 downloader API or fallback
      const api1 = `https://www.dark-yasiya-api.site/download/ytmp4?url=${encodeURIComponent(video.url)}`;
      const api2 = `https://apis.davidcyriltech.my.id/download/ytmp4?url=${encodeURIComponent(video.url)}`;

      let data;
      try {
        const res1 = await axios.get(api1);
        data = res1.data;
        if (!data?.success || !data?.result?.download_url) throw new Error('Primary API failed');
      } catch {
        const res2 = await axios.get(api2);
        data = res2.data;
        if (!data?.success || !data?.result?.download_url) throw new Error('Both APIs failed');
      }

      const downloadUrl = data.result.download_url;

      await connRef.sendMessage(chat, {
        image: { url: video.thumbnail },
        caption: `🎬 Title: ${video.title}\n⏱ Duration: ${video.timestamp}\n\n_Powered by YourBot_`
      }, { quoted: msg });

      await connRef.sendMessage(chat, {
        video: { url: downloadUrl },
        mimetype: 'video/mp4',
        caption: `✅ Downloaded Successfully!\n\n_Powered by YourBot_`
      }, { quoted: msg });

      await connRef.sendMessage(chat, { react: { text: '✅', key: msg.key } });

    } catch (e) {
      console.error(e);
      await connRef.sendMessage(msg.key.remoteJid, { text: '❌ Failed to download video.' }, { quoted: messages[0] });
      await connRef.sendMessage(msg.key.remoteJid, { react: { text: '❌', key: msg.key } });
    }
  });
}
