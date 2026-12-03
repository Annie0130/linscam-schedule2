const BASE = process.env.KV_REST_API_URL;
const TOKEN = process.env.KV_REST_API_TOKEN;
const SCHEDULE_KEY = 'schedule_v3';
const NOTICE_KEY = 'notice_v1';
const TODO_KEY = 'todo_v1';

const headers = { Authorization: `Bearer ${TOKEN}` };

async function kvGet(key) {
  const r = await fetch(`${BASE}/get/${key}`, { headers });
  const { result } = await r.json();
  if (!result) return {};
  let val = result;
  while (typeof val === 'string') {
    try { val = JSON.parse(val); } catch(e) { break; }
  }
  return typeof val === 'object' ? val : {};
}

async function kvSet(key, value) {
  await fetch(`${BASE}/set/${key}`, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify(JSON.stringify(value))
  });
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();

  const { type } = req.query; // type=schedule 或 type=notice

  try {
    if (req.method === 'GET') {
      if (type === 'todo') {
        return res.status(200).json(await kvGet(TODO_KEY));
      } else if (type === 'notice') {
        const data = await kvGet(NOTICE_KEY);
        return res.status(200).json(data);
      } else {
        const data = await kvGet(SCHEDULE_KEY);
        return res.status(200).json(data);
      }

    } else if (req.method === 'POST') {
      if (type === 'todo') {
        const b = req.body || {};
        const d = await kvGet(TODO_KEY);
        d.fixed = d.fixed || { open: [], close: [] };
        d.temp = d.temp || {};
        d.done = d.done || {};
        if (b.op === 'fixed') d.fixed = b.fixed;
        else if (b.op === 'temp') { d.temp[b.date] = b.list || []; }
        else if (b.op === 'tick') {
          d.done[b.date] = d.done[b.date] || {};
          if (b.val) d.done[b.date][b.key] = b.val; else delete d.done[b.date][b.key];
        } else return res.status(400).json({ error: 'bad op' });
        await kvSet(TODO_KEY, d);
        return res.status(200).json({ ok: true });
      } else if (type === 'notice') {
        // 存公告：{ year_month: '內容' }
        const { year_month, content } = req.body;
        if (!year_month) return res.status(400).json({ error: 'Missing year_month' });
        const existing = await kvGet(NOTICE_KEY);
        existing[year_month] = content || '';
        await kvSet(NOTICE_KEY, existing);
        return res.status(200).json({ ok: true });
      } else {
        // 存班表
        const { staff, shifts } = req.body;
        if (!staff || shifts === undefined) return res.status(400).json({ error: 'Missing params' });
        const existing = await kvGet(SCHEDULE_KEY);
        existing[staff] = shifts;
        await kvSet(SCHEDULE_KEY, existing);
        return res.status(200).json({ ok: true });
      }

    } else {
      return res.status(405).json({ error: 'Method not allowed' });
    }
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
