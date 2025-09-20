// server/server.js
import 'dotenv/config';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import rateLimit from 'express-rate-limit';

const app = express();
app.use(helmet());
app.use(express.json({ limit: '1mb' }));

// CORS: adjust for your local dev and deployed domain(s)
const allowed = (process.env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
app.use(cors({
  origin: (origin, cb) => {
    if (!origin) return cb(null, true);               // allow tools like curl/postman
    if (allowed.length === 0 || allowed.includes(origin)) return cb(null, true);
    cb(new Error('Not allowed by CORS: ' + origin));
  },
  methods: ['POST'],
}));

// Basic rate limit
app.use('/api/', rateLimit({ windowMs: 60_000, max: 30 }));

// Simple health check
app.get('/api/health', (_, res) => res.json({ ok: true }));

// 🔒 Proxy endpoint — your key never reaches the browser
app.post('/api/openai/chat', async (req, res) => {
  try {
    const { messages, model = 'gpt-5-mini' } = req.body || {};
    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({ error: 'messages[] is required' });
    }
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) return res.status(500).json({ error: 'Missing OPENAI_API_KEY' });

    // Node 18+ has global fetch
    const r = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ model, messages })
    });

    const data = await r.json();
    if (!r.ok) {
      return res.status(r.status).json({ error: data.error || data });
    }

    // Normalise to a simple shape for your frontend
    const text = data?.choices?.[0]?.message?.content ?? '';
    res.json({ text, raw: data });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

const port = Number(process.env.PORT || 3000);
app.listen(port, () => console.log(`API listening on http://localhost:${port}`));


