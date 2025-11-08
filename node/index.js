const express = require('express');
const fetch = require('node-fetch');
const app = express();

app.use((req,res,next)=>{
  res.setHeader('Access-Control-Allow-Origin','*');
  next();
});

app.get('/fetch', async (req, res) => {
  const symbolsParam = req.query.symbols || req.query.symbol || 'BTCUSDT';
  const symbols = symbolsParam.split(',').map(s=>s.trim().toUpperCase()).filter(Boolean);
  const results = {};
  const startAll = Date.now();
  // fetch in parallel
  await Promise.all(symbols.map(async (sym) => {
    const url = `https://api.binance.com/api/v3/ticker/price?symbol=${sym}`;
    const start = Date.now();
    try {
      const r = await fetch(url, { timeout: 10000 });
      const json = await r.json();
      const ms = Date.now() - start;
      results[sym] = { price: json.price ?? null, fetch_ms: ms };
    } catch (e) {
      results[sym] = { price: null, fetch_ms: null, error: (e && e.message) ? e.message : String(e) };
    }
  }));
  res.json({ results });
});

app.listen(8084, ()=>console.log('Node service listening on 8084'));
