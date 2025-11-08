<?php
// fetch.php
header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');

$symbolsParam = isset($_GET['symbols']) ? $_GET['symbols'] : (isset($_GET['symbol']) ? $_GET['symbol'] : 'BTCUSDT');
$symbols = array_filter(array_map('trim', explode(',', strtoupper($symbolsParam))));

if (count($symbols) == 0) {
    http_response_code(400);
    echo json_encode(['error' => 'No symbols']);
    exit;
}

$results = [];
foreach ($symbols as $symbol) {
    if (!preg_match('/^[A-Z0-9]{3,12}$/', $symbol)) {
        $results[$symbol] = ['error' => 'invalid symbol'];
        continue;
    }
    $url = "https://api.binance.com/api/v3/ticker/price?symbol=" . urlencode($symbol);
    $start = microtime(true);

    $ch = curl_init();
    curl_setopt($ch, CURLOPT_URL, $url);
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_TIMEOUT, 10);
    $body = curl_exec($ch);
    $err = curl_error($ch);
    curl_close($ch);

    $end = microtime(true);
    $ms = round(($end - $start) * 1000, 2);

    if ($body === false || $err) {
        $results[$symbol] = ['price' => null, 'fetch_ms' => null, 'error' => 'curl error: ' . $err];
        continue;
    }
    $json = json_decode($body, true);
    $price = $json['price'] ?? null;
    $results[$symbol] = ['price' => $price, 'fetch_ms' => $ms];
}

echo json_encode(['results' => $results]);
