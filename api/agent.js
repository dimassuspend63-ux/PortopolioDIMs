export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { messages } = req.body || {};
  if (!Array.isArray(messages) || messages.length === 0) {
    return res.status(400).json({ error: 'Pesan tidak boleh kosong' });
  }

  const systemPrompt =
    'Kamu adalah AI Assistant pribadi DMSdev (portofoliodms.vercel.app) milik Dimas. Jawab singkat, jelas, praktis dalam bahasa Indonesia. Jika diminta kode, berikan kode siap pakai.';

  const safeMessages = messages.slice(-12).map((m) => ({
    role: m.role === 'assistant' ? 'assistant' : 'user',
    content: String(m.content || '').slice(0, 4000)
  }));

  const errors = [];
  const geminiKey = req.headers['x-gemini-key'] || geminiKey || '';
  const groqKey = req.headers['x-groq-key'] || groqKey || '';
  const openrouterKey = req.headers['x-openrouter-key'] || openrouterKey || '';

  // 1. Gemini AI Studio
  if (geminiKey) {
    try {
      const contents = safeMessages.map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }]
      }));

      const r = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${geminiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents
          })
        }
      );

      if (!r.ok) throw new Error(`Gemini HTTP ${r.status}`);
      const data = await r.json();
      const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (reply) {
        return res.status(200).json({ reply, provider: 'Gemini' });
      }
      throw new Error('Gemini respons kosong');
    } catch (e) {
      errors.push(e.message);
    }
  }

  // 2. Groq (Failover)
  if (groqKey) {
    try {
      const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${groqKey}`
        },
        body: JSON.stringify({
          model: 'llama-3.3-70b-versatile',
          messages: [{ role: 'system', content: systemPrompt }, ...safeMessages]
        })
      });

      if (!r.ok) throw new Error(`Groq HTTP ${r.status}`);
      const data = await r.json();
      const reply = data?.choices?.[0]?.message?.content;
      if (reply) {
        return res.status(200).json({ reply, provider: 'Groq' });
      }
      throw new Error('Groq respons kosong');
    } catch (e) {
      errors.push(e.message);
    }
  }

  // 3. OpenRouter (Failover)
  if (openrouterKey) {
    try {
      const r = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${openrouterKey}`
        },
        body: JSON.stringify({
          model: 'meta-llama/llama-3.3-70b-instruct:free',
          messages: [{ role: 'system', content: systemPrompt }, ...safeMessages]
        })
      });

      if (!r.ok) throw new Error(`OpenRouter HTTP ${r.status}`);
      const data = await r.json();
      const reply = data?.choices?.[0]?.message?.content;
      if (reply) {
        return res.status(200).json({ reply, provider: 'OpenRouter' });
      }
      throw new Error('OpenRouter respons kosong');
    } catch (e) {
      errors.push(e.message);
    }
  }

  return res.status(502).json({
    error: errors.length
      ? `Semua provider gagal: ${errors.join(' | ')}`
      : 'Belum ada API key di Environment Variables Vercel (GEMINI_API_KEY / GROQ_API_KEY / OPENROUTER_API_KEY).'
  });
}
