export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { messages, baseUrl, model, apiKey } = req.body || {};
  if (!Array.isArray(messages) || messages.length === 0) {
    return res.status(400).json({ error: 'Pesan tidak boleh kosong' });
  }

  const systemPrompt =
    'Kamu adalah AI Assistant pribadi DMSdev (portofoliodms.vercel.app) milik Dimas. Jawab singkat, jelas, praktis dalam bahasa Indonesia. Jika diminta kode, berikan kode siap pakai.';

  const safeMessages = messages.slice(-12).map((m) => ({
    role: m.role === 'assistant' ? 'assistant' : 'user',
    content: String(m.content || '').slice(0, 4000)
  }));

  const targetKey = (req.headers['x-api-key'] || apiKey || process.env.OPENAI_API_KEY || '').trim();
  const rawBase = (req.headers['x-base-url'] || baseUrl || process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').trim();
  const targetModel = (req.headers['x-model'] || model || process.env.OPENAI_MODEL || 'gpt-4o-mini').trim();

  if (!targetKey) {
    return res.status(400).json({
      error: 'API Key belum diisi. Ketuk tombol ⚙️ Config untuk memasukkan Base URL, Model, & API Key.'
    });
  }

  const cleanBase = rawBase.replace(/\/+$/, '');
  const endpoint = cleanBase.endsWith('/chat/completions')
    ? cleanBase
    : `${cleanBase}/chat/completions`;

  try {
    const r = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${targetKey}`
      },
      body: JSON.stringify({
        model: targetModel,
        messages: [{ role: 'system', content: systemPrompt }, ...safeMessages]
      })
    });

    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      const msg = data?.error?.message || data?.error || `HTTP ${r.status}`;
      return res.status(r.status).json({ error: `Provider error: ${msg}` });
    }

    const reply = data?.choices?.[0]?.message?.content;
    if (!reply) {
      return res.status(502).json({ error: 'Respons kosong dari provider AI.' });
    }

    return res.status(200).json({ reply, provider: targetModel });
  } catch (e) {
    return res.status(502).json({ error: `Gagal koneksi ke provider: ${e.message}` });
  }
}
