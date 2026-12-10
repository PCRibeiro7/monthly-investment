import type { MarketInputs } from './portfolio';

const COINGECKO_URL = 'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin%2Cethereum&vs_currencies=usd&include_market_cap=true';
const FRANKFURTER_URL = 'https://api.frankfurter.dev/v1/latest?base=USD&symbols=BRL';

interface MarketCaps {
    bitcoin?: { usd_market_cap?: number };
    ethereum?: { usd_market_cap?: number };
}

interface ExchangeRates {
    rates?: { BRL?: number };
    date?: string;
}

async function fetchJson<T>(url: string): Promise<T> {
    const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw Error('HTTP ' + response.status);
    return response.json();
}

function isPositive(value: unknown): value is number {
    return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

export async function refreshMarketData() {
    const [caps, rates] = await Promise.allSettled([
        fetchJson<MarketCaps>(COINGECKO_URL),
        fetchJson<ExchangeRates>(FRANKFURTER_URL)
    ]);
    const inputs: Partial<MarketInputs> = {};
    const messages = [];

    const marketCaps = caps.status === 'fulfilled' ? caps.value : undefined;
    const bitcoinCap = marketCaps?.bitcoin?.usd_market_cap;
    const etherCap = marketCaps?.ethereum?.usd_market_cap;
    if (isPositive(bitcoinCap) && isPositive(etherCap)) {
        inputs.bc = (bitcoinCap / 1e9).toFixed(4);
        inputs.ec = (etherCap / 1e9).toFixed(4);
        messages.push('CoinGecko caps: ' + new Date().toLocaleString());
    } else {
        messages.push('CoinGecko unavailable; caps unchanged.');
    }

    const exchangeRates = rates.status === 'fulfilled' ? rates.value : undefined;
    const exchangeRate = exchangeRates?.rates?.BRL;
    if (isPositive(exchangeRate)) {
        inputs.fx = String(exchangeRate);
        messages.push(exchangeRates?.date ? 'Frankfurter FX: ' + exchangeRates.date : 'Frankfurter FX');
    } else {
        messages.push('FX unavailable; rate unchanged.');
    }

    return {
        inputs,
        message: messages.join(' · '),
        failed: caps.status === 'rejected' || rates.status === 'rejected'
    };
}
