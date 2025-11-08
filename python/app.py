from flask import Flask, request, jsonify
import requests, time
from concurrent.futures import ThreadPoolExecutor, as_completed

app = Flask(__name__)

def fetch_symbol(symbol):
    url = f'https://api.binance.com/api/v3/ticker/price?symbol={symbol}'
    start = time.time()
    try:
        r = requests.get(url, timeout=10)
        elapsed = (time.time() - start) * 1000
        data = r.json()
        return symbol, {"price": data.get("price"), "fetch_ms": round(elapsed,2)}
    except Exception as e:
        return symbol, {"price": None, "fetch_ms": None, "error": str(e)}

@app.route('/fetch')
def fetch():
    symbols_param = request.args.get('symbols') or request.args.get('symbol') or 'BTCUSDT'
    symbols = [s.strip().upper() for s in symbols_param.split(',') if s.strip()]
    results = {}
    with ThreadPoolExecutor(max_workers=min(8, len(symbols))) as ex:
        futures = { ex.submit(fetch_symbol, s): s for s in symbols }
        for fut in as_completed(futures):
            sym, res = fut.result()
            results[sym] = res
    return jsonify({"results": results})

if __name__ == '__main__':
    app.run(host='0.0.0.0', port=8083)
