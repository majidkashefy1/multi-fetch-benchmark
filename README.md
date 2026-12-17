# Multi-Fetch Benchmark: PHP vs Go vs Python vs Node.js vs Rust

A small benchmark that compares how fast five languages fetch the same data from the Binance public API. Each service fetches the price of the same symbols (`BTCUSDT`, `ETHUSDT`, `BNBUSDT`) and reports the time in milliseconds. A web page polls every service every 5 seconds and draws the latency on a chart.

## Services

| Service | Folder | Port | Endpoint |
|---|---|---|---|
| Frontend (dashboard) | `frontend/` | 8080 | http://localhost:8080 |
| PHP | `php/` | 8081 | `/fetch.php?symbols=BTCUSDT,ETHUSDT` |
| Go | `go/` | 8082 | `/fetch?symbols=BTCUSDT,ETHUSDT` |
| Python (Flask) | `python/` | 8083 | `/fetch?symbols=BTCUSDT,ETHUSDT` |
| Node.js | `node/` | 8084 | `/fetch?symbols=BTCUSDT,ETHUSDT` |
| Rust | `rust/` | 8085 | `/fetch?symbols=BTCUSDT,ETHUSDT` |

Each service calls `https://api.binance.com/api/v3/ticker/price?symbol=...` for every symbol and returns the price plus `fetch_ms`.

## How each service works

- **Go** fetches all symbols at the same time with goroutines.
- **Python** uses a thread pool (`ThreadPoolExecutor`).
- **Node.js** uses async `fetch` calls.
- **PHP** and **Rust** fetch the symbols one by one.

## Run

You need Docker and Docker Compose. Your machine also needs internet access to reach the Binance API.

```bash
docker compose up --build
```

Open [http://localhost:8080](http://localhost:8080).

The page shows a table of prices and fetch times for each language, a line chart with the average latency per service over time, and a toggle to fetch prices directly from the browser for comparison.

## Change the symbols

Edit the `SYMBOLS` list in `frontend/fetch.js`:

```js
const SYMBOLS = ["BTCUSDT", "ETHUSDT", "BNBUSDT"];
```

## Notes

- Wait for all containers to start before you read the chart. The first samples include cold-start time.
- Results depend on network speed, so run it a few times before you compare languages.
