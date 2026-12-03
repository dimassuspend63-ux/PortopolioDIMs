module.exports = async function (req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Admin-Password, X-Owner-Token');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') {
    res.statusCode = 200;
    res.end();
    return;
  }

  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ success: false, message: 'Hanya menerima metode POST' }));
    return;
  }

  var body = '';
  await new Promise(function (resolve) {
    req.on('data', function (chunk) { body += chunk; });
    req.on('end', resolve);
  });

  var payload;
  try {
    payload = body ? JSON.parse(body) : {};
  } catch (e) {
    res.statusCode = 400;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ success: false, message: 'JSON tidak valid' }));
    return;
  }

  var url = (payload.url || '').trim();
  var platform = (payload.platform || 'tiktok').toLowerCase();

  if (!url || url.length > 500) {
    res.statusCode = 400;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ success: false, message: 'URL tidak valid atau terlalu panjang (maks 500 karakter)' }));
    return;
  }

  var parsedUrl;
  try {
    parsedUrl = new URL(url);
    if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') throw new Error();
  } catch (e) {
    res.statusCode = 400;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ success: false, message: 'URL harus http/https yang valid' }));
    return;
  }

  var hostname = parsedUrl.hostname.toLowerCase();
  var isTikTok = hostname === 'tiktok.com' || hostname.endsWith('.tiktok.com');
  var isYouTube = hostname === 'youtube.com' || hostname.endsWith('.youtube.com') || hostname === 'youtu.be';

  if (platform === 'youtube' || isYouTube) {
    if (!isYouTube) {
      res.statusCode = 400;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ success: false, message: 'Link YouTube tidak valid' }));
      return;
    }
    await handleYouTube(req, res, url);
    return;
  }

  if (platform === 'tiktok' || isTikTok) {
    if (!isTikTok) {
      res.statusCode = 400;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ success: false, message: 'Link TikTok tidak valid' }));
      return;
    }
    await handleTikTok(req, res, url);
    return;
  }

  res.statusCode = 400;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify({ success: false, message: 'Platform tidak didukung. Gunakan TikTok atau YouTube.' }));
};

function handleTikTok(req, res, url) {
  var postData = 'url=' + encodeURIComponent(url) + '&hd=1';
  var controller = new AbortController();
  var timeout = setTimeout(function () { controller.abort(); }, 15000);

  fetch('https://www.tikwm.com/api/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: postData,
    signal: controller.signal
  }).then(function (response) {
    clearTimeout(timeout);
    return response.json();
  }).then(function (data) {
    if (!data || data.code !== 0) {
      var msg = 'Gagal mengambil data TikTok';
      if (data && data.msg) {
        if (data.msg.toLowerCase().indexOf('rate') >= 0 || data.msg.toLowerCase().indexOf('limit') >= 0) {
          msg = 'Server TikTok sedang sibuk, coba lagi beberapa detik lagi';
        } else {
          msg = data.msg;
        }
      }
      res.statusCode = 422;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ success: false, message: msg }));
      return;
    }

    var d = data.data;
    if (Array.isArray(d.images) && d.images.length > 0) {
      res.statusCode = 422;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ success: false, message: 'Postingan foto/slideshow belum didukung' }));
      return;
    }

    var title = d.title || 'Video TikTok';
    var author = d.author && d.author.nickname ? d.author.nickname : '';
    var duration = d.duration ? formatDuration(d.duration) : '';
    var thumbnail = d.cover || d.origin_cover || '';

    var formats = [];
    if (d.hdplay) {
      var hdUrl = d.hdplay.startsWith('/') ? 'https://www.tikwm.com' + d.hdplay : d.hdplay;
      formats.push({ quality: 'HD No Watermark', ext: 'mp4', size: d.hd_size || null, downloadUrl: hdUrl });
    }
    if (d.play) {
      var playUrl = d.play.startsWith('/') ? 'https://www.tikwm.com' + d.play : d.play;
      formats.push({ quality: 'Standar No Watermark', ext: 'mp4', size: d.size || null, downloadUrl: playUrl });
    }
    if (d.wmplay) {
      var wmUrl = d.wmplay.startsWith('/') ? 'https://www.tikwm.com' + d.wmplay : d.wmplay;
      formats.push({ quality: 'Dengan Watermark', ext: 'mp4', size: d.wm_size || null, downloadUrl: wmUrl });
    }
    if (d.music) {
      var musicUrl = d.music.startsWith('/') ? 'https://www.tikwm.com' + d.music : d.music;
      formats.push({ quality: 'Audio', ext: 'mp3', size: null, downloadUrl: musicUrl });
    }

    formats = formats.filter(function (f) { return f.downloadUrl && /^https?:/i.test(f.downloadUrl); });

    if (!formats.length) {
      res.statusCode = 422;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ success: false, message: 'Tidak ada format unduhan yang tersedia' }));
      return;
    }

    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({
      success: true,
      platform: 'tiktok',
      title: title,
      thumbnail: thumbnail,
      author: author,
      duration: duration,
      formats: formats
    }));
  }).catch(function (err) {
    clearTimeout(timeout);
    if (err.name === 'AbortError') {
      res.statusCode = 504;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ success: false, message: 'Timeout mengambil data TikTok' }));
    } else {
      res.statusCode = 502;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ success: false, message: 'Gagal menghubungi server TikTok' }));
    }
  });
}

async function handleYouTube(req, res, url) {
  var ownerPw = (process.env.OWNER_PASSWORD || '').trim().replace(/^["']|["']$/g, '');
  var adminPw = (process.env.ADMIN_PASSWORD || '').trim().replace(/^["']|["']$/g, '');

  if (ownerPw && adminPw && ownerPw === adminPw) {
    res.statusCode = 503;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ success: false, message: 'Konfigurasi server tidak valid.' }));
    return;
  }

  var expected = ownerPw || adminPw;
  if (!expected) {
    res.statusCode = 503;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ success: false, message: 'Kunci pemilik belum dikonfigurasi di Vercel.' }));
    return;
  }

  var origin = req.headers.origin;
  if (origin) {
    try {
      var originHost = new URL(origin).host;
      if (originHost !== req.headers.host) {
        res.statusCode = 403;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ success: false, message: 'Origin tidak diizinkan' }));
        return;
      }
    } catch (e) {
      res.statusCode = 403;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ success: false, message: 'Origin tidak valid' }));
      return;
    }
  }

  var given = (req.headers['x-admin-password'] || '').trim();
  var crypto = require('crypto');
  var expectedHash = crypto.createHash('sha256').update(expected).digest();
  var givenHash = crypto.createHash('sha256').update(given).digest();

  if (!crypto.timingSafeEqual(expectedHash, givenHash)) {
    await sleep(1000);
    res.statusCode = 403;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ success: false, message: 'Fitur YouTube khusus pemilik.' }));
    return;
  }

  var title = 'Video YouTube';
  var thumbnail = '';
  var author = '';

  try {
    var oembedUrl = 'https://www.youtube.com/oembed?url=' + encodeURIComponent(url) + '&format=json';
    var oembedRes = await fetchWithTimeout(oembedUrl, 10000);
    if (oembedRes.ok) {
      var oembed = await oembedRes.json();
      title = oembed.title || title;
      author = oembed.author_name || author;
      thumbnail = oembed.thumbnail_url || thumbnail;
    }
  } catch (e) {}

  var cobaltUrls = (process.env.COBALT_API_URL || '').split(',').map(function (u) { return u.trim(); }).filter(Boolean);
  var cobaltKey = (process.env.COBALT_API_KEY || '').trim();

  if (!cobaltUrls.length) {
    res.statusCode = 502;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ success: false, message: 'COBALT_API_URL belum diisi di Vercel.' }));
    return;
  }

  var qualities = [
    { quality: '1080p Full HD', videoQuality: '1080', ext: 'mp4' },
    { quality: '720p HD', videoQuality: '720', ext: 'mp4' },
    { quality: '480p', videoQuality: '480', ext: 'mp4' },
    { quality: '360p', videoQuality: '360', ext: 'mp4' },
    { quality: 'Audio MP3', videoQuality: null, audioFormat: 'mp3', ext: 'mp3' }
  ];

  var results = await Promise.allSettled(qualities.map(function (q) {
    return tryCobaltDownload(cobaltUrls, cobaltKey, url, q);
  }));

  var formats = [];
  var firstError = null;

  for (var i = 0; i < results.length; i++) {
    var r = results[i];
    var q = qualities[i];
    if (r.status === 'fulfilled' && r.value && r.value.url) {
      formats.push({
        quality: q.quality,
        ext: q.ext,
        size: null,
        downloadUrl: r.value.url
      });
    } else if (r.status === 'rejected' && !firstError) {
      firstError = r.reason;
    }
  }

  formats = formats.filter(function (f) { return f.downloadUrl && /^https?:/i.test(f.downloadUrl); });

  if (!formats.length) {
    var msg = firstError && firstError.message ? firstError.message : 'Gagal mengambil data video YouTube';
    res.statusCode = 422;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ success: false, message: msg }));
    return;
  }

  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify({
    success: true,
    platform: 'youtube',
    title: title,
    thumbnail: thumbnail,
    author: author,
    duration: '',
    formats: formats
  }));
}

function tryCobaltDownload(baseUrls, apiKey, url, quality) {
  return new Promise(function (resolve, reject) {
    var attempts = baseUrls.map(function (baseUrl) {
      return trySingleBase(baseUrl, apiKey, url, quality);
    });
    Promise.allSettled(attempts).then(function (results) {
      for (var i = 0; i < results.length; i++) {
        if (results[i].status === 'fulfilled') {
          resolve(results[i].value);
          return;
        }
      }
      var reasons = results.filter(function (r) { return r.status === 'rejected'; }).map(function (r) { return r.reason; });
      reject(reasons[0] || new Error('Semua endpoint COBALT gagal'));
    });
  });
}

function trySingleBase(baseUrl, apiKey, url, quality) {
  return new Promise(function (resolve, reject) {
    var cleanBase = baseUrl.replace(/\/+$/, '');
    var endpoint = cleanBase + '/';
    var body = { url: url, downloadMode: quality.videoQuality ? 'auto' : 'audio' };
    if (quality.videoQuality) body.videoQuality = quality.videoQuality;
    if (quality.audioFormat) body.audioFormat = quality.audioFormat;

    var headers = { 'Content-Type': 'application/json', 'Accept': 'application/json' };
    if (apiKey) headers['Authorization'] = 'Api-Key ' + apiKey;

    var controller = new AbortController();
    var timeout = setTimeout(function () { controller.abort(); }, 20000);

    fetch(endpoint, {
      method: 'POST',
      headers: headers,
      body: JSON.stringify(body),
      signal: controller.signal
    }).then(function (response) {
      clearTimeout(timeout);
      return response.json().catch(function () { return {}; }).then(function (data) {
        if (!response.ok) {
          var msg = mapCobaltError(data);
          var err = new Error(msg);
          err.status = response.status;
          err.cobaltError = data;
          throw err;
        }
        var downloadUrl = data.url || (data.picker && data.picker[0] && data.picker[0].url);
        if (!downloadUrl) {
          throw new Error('Tidak ada URL unduhan dari COBALT');
        }
        resolve({ url: downloadUrl });
      });
    }).catch(function (err) {
      clearTimeout(timeout);
      if (err.name === 'AbortError') {
        reject(new Error('Timeout COBALT API'));
      } else {
        reject(err);
      }
    });
  });
}

function mapCobaltError(data) {
  if (!data || !data.error) return 'Gagal dari COBALT API';
  var code = data.error.code || '';
  var msg = data.error.message || '';
  switch (code) {
    case 'private': return 'Video pribadi/terbatas';
    case 'age': return 'Video membutuhkan verifikasi usia';
    case 'login': return 'Video membutuhkan login';
    case 'unavailable': return 'Video tidak tersedia';
    case 'rate': return 'Terlalu banyak permintaan, coba lagi nanti';
    default: return msg || 'Gagal mengambil format video';
  }
}

function formatDuration(seconds) {
  var s = parseInt(seconds, 10) || 0;
  var m = Math.floor(s / 60);
  var sec = s % 60;
  return m + ':' + (sec < 10 ? '0' : '') + sec;
}

function sleep(ms) {
  return new Promise(function (resolve) { setTimeout(resolve, ms); });
}

function fetchWithTimeout(url, ms) {
  var controller = new AbortController();
  var timeout = setTimeout(function () { controller.abort(); }, ms);
  return fetch(url, { signal: controller.signal }).finally(function () { clearTimeout(timeout); });
}