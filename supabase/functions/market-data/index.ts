const assets = {
  crypto: new Set(["BTC","ETH","BNB","SOL","XRP","ADA","DOGE","AVAX","LINK","DOT","LTC","SUI"]),
  us: new Set(["AAPL","MSFT","NVDA","AMZN","GOOGL","META","TSLA","JPM"]),
  id: new Set(["BBCA","BBRI","BMRI","BBNI","TLKM","ASII","ICBP","UNVR"]),
};
type Market = keyof typeof assets;
type Candle = unknown[];
type ChartResult = {
  meta: {
    currency: string;
    symbol: string;
    currentTradingPeriod: {regular: {start: number; end: number}};
  };
  timestamp: number[];
  indicators: {quote: Record<"high"|"low"|"close"|"volume", (number|null)[]>[]};
};
const intervals = new Set(["1h","4h","1d"]);
const cache = new Map<string, {body: Candle[]; expires: number}>();
const pending = new Map<string, Promise<Candle[]>>();
const maxAge = 60_000;
const allowedOrigin = Deno.env.get("ALLOWED_ORIGIN") || "*";
const cors = {
  "Access-Control-Allow-Origin": allowedOrigin,
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Vary": "Origin",
};

async function fetchJSON(url: string, headers?: HeadersInit) {
  const response = await fetch(url, {headers, signal: AbortSignal.timeout(4500)});
  if (!response.ok) throw new Error("Provider HTTP " + response.status);
  return response.json();
}

async function cryptoCandles(symbol: string, interval: string): Promise<Candle[]> {
  const query = new URLSearchParams({symbol: symbol + "USDT", interval, limit: "200"});
  const rows = await fetchJSON("https://data-api.binance.vision/api/v3/klines?" + query);
  if (!Array.isArray(rows)) throw new Error("Invalid Binance response");
  return rows;
}

async function stockChart(ticker: string): Promise<ChartResult> {
  for (const host of ["query1.finance.yahoo.com","query2.finance.yahoo.com"]) {
    try {
      const data = await fetchJSON(
        "https://" + host + "/v8/finance/chart/" + ticker + "?interval=1d&range=1y",
        {"User-Agent": "Mozilla/5.0"},
      );
      const result = data.chart.result[0];
      if (result) return result;
    } catch {
      // Try the secondary Yahoo Finance host.
    }
  }
  throw new Error("Yahoo Finance unavailable");
}

async function stockCandles(symbol: string, market: "id"|"us"): Promise<Candle[]> {
  const ticker = market === "id" ? symbol + ".JK" : symbol;
  const {meta, timestamp, indicators} = await stockChart(ticker);
  if (meta.symbol !== ticker || meta.currency !== (market === "id" ? "IDR" : "USD")) {
    throw new Error("Unexpected ticker or currency");
  }
  const date = new Intl.DateTimeFormat("en-CA", {
    timeZone: market === "id" ? "Asia/Jakarta" : "America/New_York",
    year: "numeric", month: "2-digit", day: "2-digit",
  });
  const now = Date.now();
  const today = date.format(now);
  const session = meta.currentTradingPeriod.regular;
  const sessionDate = date.format(session.start * 1000);
  const sessionClosed = now >= session.end * 1000;
  const quote = indicators.quote[0];
  const rows: Candle[] = [];
  for (const [index, stamp] of timestamp.entries()) {
    const time = stamp * 1000;
    if (time >= now) continue;
    const tradeDate = date.format(time);
    if (tradeDate === today && (tradeDate !== sessionDate || !sessionClosed)) continue;
    const {high, low, close, volume} = quote;
    if (![high[index], low[index], close[index], volume[index]].every(Number.isFinite)) continue;
    rows.push([time,null,high[index],low[index],close[index],null,time,volume[index]]);
  }
  return rows.slice(-200);
}

async function candles(market: Market, symbol: string, interval: string): Promise<Candle[]> {
  const key = [market,symbol,interval].join(":");
  const cached = cache.get(key);
  if (cached && cached.expires > Date.now()) return cached.body;
  const ongoing = pending.get(key);
  if (ongoing) return ongoing;
  const request = market === "crypto" ? cryptoCandles(symbol, interval) : stockCandles(symbol, market);
  pending.set(key, request);
  try {
    const body = await request;
    cache.set(key, {body, expires: Date.now() + maxAge});
    return body;
  } finally {
    pending.delete(key);
  }
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response(null, {status:204, headers:cors});
  const respond = (body: unknown, status: number) => Response.json(body, {
    status, headers: {...cors, "Cache-Control": status === 200 ? "public, max-age=30" : "no-store"},
  });
  if (request.method !== "GET") return respond({error:"Gunakan GET"}, 405);
  const params = new URL(request.url).searchParams;
  const market = params.get("market") ?? "";
  const symbol = params.get("symbol") ?? "";
  const interval = params.get("interval") ?? (market === "crypto" ? "4h" : "1d");
  if (!Object.hasOwn(assets, market) || !assets[market as Market].has(symbol) ||
      !intervals.has(interval) || (market !== "crypto" && interval !== "1d")) {
    return respond({error:"Pasar, simbol, atau timeframe tidak valid"}, 400);
  }
  try {
    return respond(await candles(market as Market, symbol, interval), 200);
  } catch (error) {
    console.error("Market data error", market, symbol, error);
    return respond({error:"Data pasar sementara tidak tersedia"}, 502);
  }
});
