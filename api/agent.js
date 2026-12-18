export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { messages, baseUrl, model, apiKey, stream } = req.body || {};
  if (!Array.isArray(messages) || messages.length === 0) {
    return res.status(400).json({ error: 'Pesan tidak boleh kosong' });
  }

  const defaultSystemPrompt =
    'Kamu adalah AI Assistant pribadi DMSdev (portofoliodms.vercel.app) milik Dimas. Jawab singkat, jelas, praktis dalam bahasa Indonesia. Jika diminta kode, berikan kode siap pakai.';

  const hasSystem = messages.some((m) => m && m.role === 'system' && m.content);
  const safeMessages = messages.slice(-16).map((m) => {
    const role = m.role === 'system' ? 'system' : m.role === 'assistant' ? 'assistant' : 'user';
    if (Array.isArray(m.content)) {
      return { role, content: m.content };
    }
    return {
      role,
      content: String(m.content || '').slice(0, role === 'system' ? 8000 : 24000)
    };
  });

  const finalMessages = hasSystem
    ? safeMessages
    : [{ role: 'system', content: defaultSystemPrompt }, ...safeMessages];

  const targetKey = (req.headers['x-api-key'] || apiKey || process.env.OPENAI_API_KEY || '').trim();
  const rawBase = (req.headers['x-base-url'] || baseUrl || process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').trim();
  const targetModel = (req.headers['x-model'] || model || process.env.OPENAI_MODEL || 'gpt-4o-mini').trim();

  if (!targetKey) {
    return res.status(400).json({
      error: 'API Key belum diisi. Ketuk tombol ⚙️ Setting → Config untuk memasukkan Base URL, Model, & API Key.'
    });
  }

  const cleanBase = rawBase.replace(/\/+$/, '');
  const endpoint = cleanBase.endsWith('/chat/completions')
    ? cleanBase
    : `${cleanBase}/chat/completions`;

  const forwardRateHeaders = (upstream) => {
    [
      'x-ratelimit-limit-tokens',
      'x-ratelimit-remaining-tokens',
      'x-ratelimit-limit-requests',
      'x-ratelimit-remaining-requests'
    ].forEach((h) => {
      const val = upstream.headers.get(h);
      if (val !== null) res.setHeader(h, val);
    });
  };

  try {
    const wantsStream = stream === true;
    const r = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${targetKey}`
      },
      body: JSON.stringify({
        model: targetModel,
        messages: finalMessages,
        stream: wantsStream
      })
    });

    forwardRateHeaders(r);

    if (!r.ok) {
      const data = await r.json().catch(() => ({}));
      const msg = data?.error?.message || data?.error || `HTTP ${r.status}`;
      return res.status(r.status).json({ error: `Provider error: ${msg}` });
    }

    // Mode Streaming SSE (token per kata)
    if (wantsStream && r.body && (r.headers.get('content-type') || '').includes('text/event-stream')) {
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders?.();

      const reader = r.body.getReader();
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          res.write(Buffer.from(value));
        }
      } finally {
        res.end();
      }
      return;
    }

    // Fallback JSON biasa
    const data = await r.json().catch(() => ({}));
    const reply = data?.choices?.[0]?.message?.content;
    if (!reply) {
      return res.status(502).json({ error: 'Respons kosong dari provider AI.' });
    }

    return res.status(200).json({ reply, provider: targetModel, usage: data?.usage || null });
  } catch (e) {
    return res.status(502).json({ error: `Gagal koneksi ke provider: ${e.message}` });
  }
}
