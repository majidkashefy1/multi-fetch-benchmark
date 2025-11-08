use actix_web::{get, web, App, HttpServer, Responder, HttpResponse};
use serde::{Serialize, Deserialize};
use reqwest::Client;
use std::time::Instant;
use futures::future::join_all;

#[derive(Serialize)]
struct SymbolResult {
    price: Option<String>,
    fetch_ms: Option<f64>,
    error: Option<String>
}

#[derive(Serialize)]
struct Resp {
    results: std::collections::HashMap<String, SymbolResult>
}

#[get("/fetch")]
async fn fetch(web::Query(q): web::Query<std::collections::HashMap<String,String>>) -> impl Responder {
    let symbols_param = q.get("symbols")
        .or_else(|| q.get("symbol"))
        .map(|s| s.clone())
        .unwrap_or_else(|| "BTCUSDT".to_string());
    let symbols: Vec<String> = symbols_param.split(',')
        .map(|s| s.trim().to_uppercase())
        .filter(|s| !s.is_empty())
        .collect();

    let client = Client::builder().timeout(std::time::Duration::from_secs(10)).build().unwrap();

    let futures = symbols.into_iter().map(|sym| {
        let c = client.clone();
        async move {
            let url = format!("https://api.binance.com/api/v3/ticker/price?symbol={}", sym);
            let start = Instant::now();
            let res = c.get(&url).send().await;
            match res {
                Ok(r) => {
                    let text = r.text().await.unwrap_or_default();
                    let price = serde_json::from_str::<serde_json::Value>(&text)
                        .ok().and_then(|v| v.get("price").and_then(|p| p.as_str()).map(|s| s.to_string()));
                    let ms = (Instant::now().duration_since(start).as_secs_f64()) * 1000.0;
                    (sym, SymbolResult { price, fetch_ms: Some(ms), error: None })
                }
                Err(e) => (sym, SymbolResult { price: None, fetch_ms: None, error: Some(e.to_string()) })
            }
        }
    });

    let results_vec = join_all(futures).await;
    let results = results_vec.into_iter().collect::<std::collections::HashMap<_,_>>();
    HttpResponse::Ok().json(Resp { results })
}

#[actix_web::main]
async fn main() -> std::io::Result<()> {
    println!("Rust service listening on :8085");
    HttpServer::new(|| App::new().service(fetch))
        .bind(("0.0.0.0", 8085))?
        .run()
        .await
}
