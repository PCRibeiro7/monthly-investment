import type { MarketInputs } from './calculatePlan';

const COINGECKO_URL = 'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin%2Cethereum&vs_currencies=usd&include_market_cap=true';
const FRANKFURTER_URL = 'https://api.frankfurter.dev/v1/latest?base=USD&symbols=BRL';
const REQUEST_TIMEOUT_MS = 15000;
const DOLLARS_PER_BILLION = 1e9;

interface MarketCaps {
    bitcoin?: { usd_market_cap?: number };
    ethereum?: { usd_market_cap?: number };
}

interface ExchangeRates {
    rates?: { BRL?: number };
    date?: string;
}

async function fetchJson<T>(url: string, signal: AbortSignal): Promise<T> {
    const response = await fetch(url, { signal: AbortSignal.any([signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)]) });
    if (!response.ok) throw Error('HTTP ' + response.status);
    return response.json();
}

function isPositive(value: unknown): value is number {
    return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

export interface MarketData {
    inputs: Partial<MarketInputs>;
    source: string;
}

export async function refreshMarketData(signal: AbortSignal): Promise<MarketData> {
    const [capsResponse, ratesResponse] = await Promise.allSettled([
        fetchJson<MarketCaps>(COINGECKO_URL, signal),
        fetchJson<ExchangeRates>(FRANKFURTER_URL, signal)
    ]);
    const inputs: Partial<MarketInputs> = {};
    const sources: string[] = [];

    const marketCaps = capsResponse.status === 'fulfilled' ? capsResponse.value : undefined;
    const bitcoinCap = marketCaps?.bitcoin?.usd_market_cap;
    const etherCap = marketCaps?.ethereum?.usd_market_cap;
    if (isPositive(bitcoinCap)) inputs.bitcoinMarketCap = (bitcoinCap / DOLLARS_PER_BILLION).toFixed(4);
    if (isPositive(etherCap)) inputs.etherMarketCap = (etherCap / DOLLARS_PER_BILLION).toFixed(4);
    if (inputs.bitcoinMarketCap || inputs.etherMarketCap) {
        sources.push('CoinGecko caps ' + new Date().toLocaleString());
    }

    const exchangeRates = ratesResponse.status === 'fulfilled' ? ratesResponse.value : undefined;
    const exchangeRate = exchangeRates?.rates?.BRL;
    if (isPositive(exchangeRate)) {
        inputs.exchangeRate = String(exchangeRate);
        const date = exchangeRates?.date;
        sources.push(typeof date === 'string' && date ? 'Frankfurter FX ' + date : 'Frankfurter FX');
    }

    return { inputs, source: sources.join(' · ') };
}
