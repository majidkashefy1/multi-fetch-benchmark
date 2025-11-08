package main

import (
	"encoding/json"
	"fmt"
	"net/http"
	"sync"
	"time"
	"io"
)

type BinanceResp struct {
	Symbol string `json:"symbol"`
	Price  string `json:"price"`
}

type SymbolResult struct {
	Price   string  `json:"price"`
	FetchMS float64 `json:"fetch_ms"`
	Error   string  `json:"error,omitempty"`
}

func fetchSymbol(symbol string, client *http.Client, out chan<- struct{
	Sym string
	Res SymbolResult
}) {
	url := "https://api.binance.com/api/v3/ticker/price?symbol=" + symbol
	start := time.Now()
	resp, err := client.Get(url)
	if err != nil {
		out <- struct{Sym string; Res SymbolResult}{Sym: symbol, Res: SymbolResult{Price:"", FetchMS:0, Error: err.Error()}}
		return
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(resp.Body)

	var b BinanceResp
	if err := json.Unmarshal(body, &b); err != nil {
		out <- struct{Sym string; Res SymbolResult}{Sym: symbol, Res: SymbolResult{Price:"", FetchMS:0, Error: err.Error()}}
		return
	}
	elapsed := time.Since(start).Seconds() * 1000.0
	out <- struct{Sym string; Res SymbolResult}{Sym: symbol, Res: SymbolResult{Price: b.Price, FetchMS: elapsed}}
}

func handler(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type","application/json")
	w.Header().Set("Access-Control-Allow-Origin","*")

	q := r.URL.Query().Get("symbols")
	if q == "" {
		q = r.URL.Query().Get("symbol")
	}
	if q == "" {
		q = "BTCUSDT"
	}
	symbols := make([]string,0)
	for _, s := range splitAndTrim(q) {
		if s != "" { symbols = append(symbols, s) }
	}

	client := &http.Client{ Timeout: 10 * time.Second }
	outCh := make(chan struct{
		Sym string
		Res SymbolResult
	}, len(symbols))

	var wg sync.WaitGroup
	for _, sym := range symbols {
		wg.Add(1)
		go func(sym string){
			defer wg.Done()
			fetchSymbol(sym, client, outCh)
		}(sym)
	}
	// wait then close
	go func(){ wg.Wait(); close(outCh) }()

	results := make(map[string]SymbolResult)
	for x := range outCh {
		results[x.Sym] = x.Res
	}

	resp := map[string]interface{}{"results": results}
	_ = json.NewEncoder(w).Encode(resp)
}

func splitAndTrim(s string) []string {
	var out []string
	for _, part := range SplitCommas(s) {
		out = append(out, part)
	}
	return out
}

func SplitCommas(s string) []string {
	var out []string
	cur := ""
	for i:=0;i<len(s);i++ {
		ch := s[i]
		if ch == ',' {
			out = append(out, trimSpaces(cur))
			cur = ""
		} else {
			cur += string(ch)
		}
	}
	if cur != "" { out = append(out, trimSpaces(cur)) }
	return out
}
func trimSpaces(s string) string {
	i := 0
	j := len(s)-1
	for i<=j && (s[i]==' '||s[i]=='\t'||s[i]=='\n'||s[i]=='\r') { i++ }
	for j>=i && (s[j]==' '||s[j]=='\t'||s[j]=='\n'||s[j]=='\r') { j-- }
	if i>j { return "" }
	return s[i:j+1]
}

func main() {
	http.HandleFunc("/fetch", handler)
	fmt.Println("Go service listening on :8082")
	http.ListenAndServe(":8082", nil)
}
