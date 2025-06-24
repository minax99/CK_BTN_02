const { cmd } = require('../lib/command');
const yts = require('yt-search');
const { fetchJson } = require('../lib/functions');

const TTL = 10 * 60 * 1000;
const cache = new Map();
const pick = new Map();

let connRef = null;

const ytId = (u = '') => (u.match(/(?:https?:\/\/)?(?:www\.)?(?:youtube\.com\/(?:watch\?v=|embed\/|v\/|shorts\/)|youtu\.be\/)([\w-]{11})/) || [])[1];
const norm = q => ytId(q) ? `https://www.youtube.com/watch?v=${ytId(q)}` : q;

// Auto cleanup expired cache every minute
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of cache) if (v.expire < now) cache.delete(k);
  for (const [k, v] of pick) if (v.expire < now) pick.delete(k);
}, 60e3);

cmd({
  pattern: 'song',
  alias: ['play'],
  desc: 'Search YouTube & Download MP3',
  category: 'download',
  react: '🎵',
  filename: __filename
}, async (conn, mek, m, { from, q, reply }) => {
  connRef = conn;

  if (!q) return reply('✏️ Please enter a song title or YouTube link.');

  let vids;
  try {
    vids = (await yts(norm(q))).videos.slice(0, 6);
  } catch {
    return reply('❌ YouTube search failed. Try again.');
  }

  if (!vids.length) return reply('🙅 No results found.');

  const rows = vids.map((v, i) => ({
    title: v.title.length > 32 ? v.title.slice(0, 29) + '...' : v.title,
    description: `${v.timestamp} • ${v.views.toLocaleString()} views`,
    rowId: `.pick_${i}`
  }));

  const listMessage = {
    text: '*🎵 YouTube Search Results*',
    footer: 'Select your desired track',
    title: 'Choose Track 🎶',
    buttonText: 'Select Song',
    sections: [{ title: 'Results', rows }]
  };

  const sent = await conn.sendMessage(from, { listMessage }, { quoted: mek });

  cache.set(sent.key.id, { expire: Date.now() + TTL, videos: vids });
});

// Listen for list selections
(async function listen() {
  if (!connRef) return setTimeout(listen, 500);

  connRef.ev.on('messages.upsert', async ({ messages }) => {
    const msg = messages?.[0];
    if (!msg.message) return;

    // Handle list reply selection for choosing video
    const selectedRowId = msg.message.listResponseMessage?.singleSelectReply?.selectedRowId;
    if (selectedRowId && selectedRowId.startsWith('.pick_')) {
      const idx = parseInt(selectedRowId.replace('.pick_', ''), 10);
      const listId = msg.message.listResponseMessage.contextInfo?.stanzaId;
      const video = cache.get(listId)?.videos[idx];
      if (!video) return;

      // Send server selection list
      const serverRows = [
        { title: 'Server 1 (Fast)', description: 'Recommended', rowId: `.dl1_${idx}` },
        { title: 'Server 2 (Backup)', description: 'Alternate', rowId: `.dl2_${idx}` }
      ];

      const listMessage = {
        text: `*${video.title.length > 52 ? video.title.slice(0, 49) + '...' : video.title}*`,
        footer: 'Choose download server',
        title: 'Select Server',
        buttonText: 'Select Server',
        sections: [{ title: 'Available Servers', rows: serverRows }]
      };

      const sent = await connRef.sendMessage(msg.key.remoteJid, { listMessage }, { quoted: msg });
      pick.set(sent.key.id, { expire: Date.now() + TTL, video });

      return;
    }

    // Handle server selection & download
    const selectedDlId = msg.message.listResponseMessage?.singleSelectReply?.selectedRowId;
    if (selectedDlId && (selectedDlId.startsWith('.dl1_') || selectedDlId.startsWith('.dl2_'))) {
      const listId = msg.message.listResponseMessage.contextInfo?.stanzaId;
      const video = pick.get(listId)?.video;
      if (!video) return;

      await connRef.sendMessage(msg.key.remoteJid, { react: { text: '⏬', key: msg.key } });

      const apiUrl = selectedDlId.startsWith('.dl1_')
        ? `https://apis-keith.vercel.app/download/dlmp3?url=${encodeURIComponent(video.url)}`
        : `https://apis.davidcyriltech.my.id/youtube/mp3?url=${encodeURIComponent(video.url)}`;

      await connRef.sendMessage(msg.key.remoteJid, { text: `🎶 Downloading *${video.title}*...` }, { quoted: msg });

      try {
        const res = await fetchJson(apiUrl, { timeout: 30000 });
        const downloadLink = res?.result?.downloadUrl;
        if (!downloadLink) throw new Error('Download link not found');

        await connRef.sendMessage(msg.key.remoteJid, {
          audio: { url: downloadLink },
          mimetype: 'audio/mpeg',
          fileName: `${video.title}.mp3`,
          contextInfo: {
            externalAdReply: {
              title: video.title.length > 48 ? video.title.slice(0, 45) + '...' : video.title,
              body: 'GOJO-MD Music',
              mediaType: 1,
              sourceUrl: video.url,
              thumbnailUrl: video.thumbnail.replace('default.jpg', 'hqdefault.jpg'),
              renderLargerThumbnail: true
            }
          }
        }, { quoted: msg });

        await connRef.sendMessage(msg.key.remoteJid, { react: { text: '✅', key: msg.key } });
      } catch (error) {
        console.error(error);
        await connRef.sendMessage(msg.key.remoteJid, { react: { text: '❌', key: msg.key } });
        await connRef.sendMessage(msg.key.remoteJid, { text: '❌ Download failed, please try again later.' }, { quoted: msg });
      }
      return;
    }
  });
})();
