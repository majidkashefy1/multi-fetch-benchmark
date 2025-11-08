// fetch.js
// Polls every 5s, fetches prices from Binance directly (optional) and from each backend service.
// Updates table and a Chart.js line chart showing average latency per service over time.

const SYMBOLS = ["BTCUSDT","ETHUSDT","BNBUSDT"]; // add symbols here
const POLL_INTERVAL_MS = 5000;
const MAX_POINTS = 20;

const services = {
  js: { label: "JS", enabled: true },
  php: { label: "PHP", url: "http://localhost:8081/fetch.php?symbols=", enabled: true },
  go: { label: "Go", url: "http://localhost:8082/fetch?symbols=", enabled: true },
  py: { label: "Python", url: "http://localhost:8083/fetch?symbols=", enabled: true },
  node: { label: "Node", url: "http://localhost:8084/fetch?symbols=", enabled: true },
  rust: { label: "Rust", url: "http://localhost:8085/fetch?symbols=", enabled: true }
};

document.getElementById('intervalLabel').textContent = `${POLL_INTERVAL_MS/1000}s`;
const directToggle = document.getElementById('directToggle');

const tbody = document.querySelector('#table tbody');

// create rows
SYMBOLS.forEach(sym => {
  const tr = document.createElement('tr');
  tr.id = `row-${sym}`;
  tr.innerHTML = `
    <td>${sym}</td>
    <td class="price">—</td>
    <td class="js">—</td>
    <td class="php">—</td>
    <td class="go">—</td>
    <td class="py">—</td>
    <td class="node">—</td>
    <td class="rust">—</td>
    <td class="winner">—</td>
    <td class="last">—</td>
  `;
  tbody.appendChild(tr);
});

// Chart.js setup
const ctx = document.getElementById('latencyChart').getContext('2d');
const chartData = {
  labels: [],
  datasets: [
    { label: 'JS', data: [], tension:0.25 },
    { label: 'PHP', data: [], tension:0.25 },
    { label: 'Go', data: [], tension:0.25 },
    { label: 'Python', data: [], tension:0.25 },
    { label: 'Node', data: [], tension:0.25 },
    { label: 'Rust', data: [], tension:0.25 }
  ]
};
const latencyChart = new Chart(ctx, {
  type: 'line',
  data: chartData,
  options: {
    responsive: true,
    maintainAspectRatio: false,
    scales: {
      y: { title: { display: true, text: 'avg latency (ms)' }, beginAtZero: true }
    }
  }
});

function pushChartPoint(label, valuesObj) {
  chartData.labels.push(label);
  if (chartData.labels.length > MAX_POINTS) chartData.labels.shift();
  const keys = ['js','php','go','py','node','rust'];
  keys.forEach((k,i) => {
    const v = valuesObj[k];
    chartData.datasets[i].data.push(v == null ? null : Math.round(v));
    if (chartData.datasets[i].data.length > MAX_POINTS) chartData.datasets[i].data.shift();
  });
  latencyChart.update();
}

// helper to fetch and measure
async function fetchWithTime(url) {
  const start = performance.now();
  const res = await fetch(url, { cache: 'no-store' });
  const end = performance.now();
  const roundtrip = end - start;
  const body = await res.json();
  // Expect backend to return { results: {SYM: {price, fetch_ms}} } for multi-symbol endpoints
  return { roundtrip, body };
}

// calls single-symbol direct from Binance (client JS)
async function clientFetch(symbol) {
  const url = `https://api.binance.com/api/v3/ticker/price?symbol=${symbol}`;
  const start = performance.now();
  try {
    const res = await fetch(url, { cache: 'no-store' });
    const end = performance.now();
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const j = await res.json();
    return { price: j.price, jsMs: end - start };
  } catch (e) {
    console.warn('clientFetch error', e);
    return { price: null, jsMs: null };
  }
}

// fetch all backends in parallel (each backend handles multiple symbols)
async function fetchBackends(symbols) {
  const q = encodeURIComponent(symbols.join(','));
  const promises = Object.entries(services)
    .filter(([k,v]) => k !== 'js' && v.enabled)
    .map(async ([k,v]) => {
      try {
        const { roundtrip, body } = await fetchWithTime(v.url + q);
        // We expect backend to respond: { results: { BTCUSDT: { price, fetch_ms }, ... } }
        const results = body.results || {};
        return { key: k, roundtrip, results }; 
      } catch (err) {
        console.warn('backend fetch error', k, err);
        return { key: k, roundtrip: null, results: {} };
      }
    });
  return Promise.all(promises);
}

function updateRow(sym, data) {
  const tr = document.getElementById(`row-${sym}`);
  if (!tr) return;
  tr.querySelector('.price').textContent = data.price ?? '—';
  tr.querySelector('.js').textContent = data.jsMs != null ? `${Math.round(data.jsMs)} ms` : '—';
  tr.querySelector('.php').textContent = data.phpServerMs != null ? `${Math.round(data.phpServerMs)} ms` : '—';
  tr.querySelector('.go').textContent = data.goServerMs != null ? `${Math.round(data.goServerMs)} ms` : '—';
  tr.querySelector('.py').textContent = data.pyServerMs != null ? `${Math.round(data.pyServerMs)} ms` : '—';
  tr.querySelector('.node').textContent = data.nodeServerMs != null ? `${Math.round(data.nodeServerMs)} ms` : '—';
  tr.querySelector('.rust').textContent = data.rustServerMs != null ? `${Math.round(data.rustServerMs)} ms` : '—';
  tr.querySelector('.last').textContent = new Date().toLocaleTimeString();

  const winnerCell = tr.querySelector('.winner');
  const compare = {};
  if (data.jsMs != null) compare.js = data.jsMs;
  if (data.phpRoundtripMs != null) compare.php = data.phpRoundtripMs;
  if (data.goRoundtripMs != null) compare.go = data.goRoundtripMs;
  if (data.pyRoundtripMs != null) compare.py = data.pyRoundtripMs;
  if (data.nodeRoundtripMs != null) compare.node = data.nodeRoundtripMs;
  if (data.rustRoundtripMs != null) compare.rust = data.rustRoundtripMs;

  // Determine fastest by roundtrip (client experienced)
  const entries = Object.entries(compare);
  if (entries.length === 0) {
    winnerCell.innerHTML = '—';
    return;
  }
  entries.sort((a,b) => a[1] - b[1]);
  const fastest = entries[0][0];
  const label = fastest === 'js' ? 'JS is faster' : `${fastest.toUpperCase()} is faster`;
  winnerCell.innerHTML = `<span class="${fastest==='js' ? 'fast' : 'slow'}">${label}</span>`;
}

async function pollOnce() {
  const useDirect = directToggle.checked;
  // Step 1: client direct fetches per symbol (in parallel)
  const clientPromises = SYMBOLS.map(sym => clientFetch(sym));
  // Step 2: call backends (each backend returns results for all symbols)
  const backendResultsPromise = fetchBackends(SYMBOLS);

  const clientResults = await Promise.all(clientPromises);
  const backendResponses = await backendResultsPromise;

  // Convert backends into easy lookup per-symbol
  const backendMap = {}; // backendMap[key] = { roundtrip, results }
  backendResponses.forEach(r => backendMap[r.key] = r);

  // For chart: compute average roundtrip per service across symbols (skip JS here, compute avg of client jsMs)
  const avg = { js: null, php: null, go: null, py: null, node: null, rust: null };

  // compute avg js
  const jsTimes = clientResults.map(r => r.jsMs).filter(t => t != null);
  if (jsTimes.length) avg.js = jsTimes.reduce((a,b)=>a+b,0)/jsTimes.length;

  // for each backend, compute average of roundtrip times or backend.provided fetch_ms
  for (const key of ['php','go','py','node','rust']) {
    const br = backendMap[key];
    if (!br) continue;
    // br.results is expected to be { SYM: { price, fetch_ms } }
    const times = SYMBOLS.map(sym => {
      const s = (br.results && br.results[sym]) ? (br.results[sym].fetch_ms ?? null) : null;
      return s;
    }).filter(t => t != null);
    // if backend returns server fetch_ms per symbol use that; else fallback to client roundtrip / symbols count
    if (times.length) {
      avg[key] = times.reduce((a,b)=>a+b,0)/times.length;
    } else {
      // fallback: use br.roundtrip (one call returned all symbols) — divide by symbols count to approximate per-symbol
      if (br.roundtrip != null) avg[key] = br.roundtrip / SYMBOLS.length;
    }
  }

  // Update table rows
  SYMBOLS.forEach((sym, idx) => {
    const out = { price: null, jsMs: null, phpServerMs: null, goServerMs: null, pyServerMs: null, nodeServerMs: null, rustServerMs: null,
                  phpRoundtripMs: null, goRoundtripMs: null, pyRoundtripMs: null, nodeRoundtripMs: null, rustRoundtripMs: null };

    // client data
    out.price = clientResults[idx].price ?? null;
    out.jsMs = clientResults[idx].jsMs ?? null;

    // from each backend, check results
    ['php','go','py','node','rust'].forEach(key => {
      const br = backendMap[key];
      if (!br) return;
      // roundtrip experienced by client for this multi-symbol request:
      if (br.roundtrip != null) out[`${key}RoundtripMs`] = br.roundtrip;
      const serverEntry = (br.results && br.results[sym]) ? br.results[sym] : null;
      if (serverEntry) {
        out[`${key}ServerMs`] = serverEntry.fetch_ms ?? null;
        out.price = out.price ?? serverEntry.price ?? null;
      }
    });

    // Assign to named fields used by updateRow
    const data = {
      price: out.price,
      jsMs: out.jsMs,
      phpServerMs: out.phpServerMs || null,
      goServerMs: out.goServerMs || null,
      pyServerMs: out.pyServerMs || null,
      nodeServerMs: out.nodeServerMs || null,
      rustServerMs: out.rustServerMs || null,
      phpRoundtripMs: out.phpRoundtripMs || null,
      goRoundtripMs: out.goRoundtripMs || null,
      pyRoundtripMs: out.pyRoundtripMs || null,
      nodeRoundtripMs: out.nodeRoundtripMs || null,
      rustRoundtripMs: out.rustRoundtripMs || null,
    };

    updateRow(sym, data);
  });

  // push chart point
  pushChartPoint(new Date().toLocaleTimeString(), {
    js: avg.js, php: avg.php, go: avg.go, py: avg.py, node: avg.node, rust: avg.rust
  });
}

// initial poll + schedule
pollOnce();
setInterval(pollOnce, POLL_INTERVAL_MS);
