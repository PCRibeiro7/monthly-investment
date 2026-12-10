'use strict';

const market = (() => {
    const COINGECKO_URL = 'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin%2Cethereum&vs_currencies=usd&include_market_cap=true';
    const FRANKFURTER_URL = 'https://api.frankfurter.dev/v1/latest?base=USD&symbols=BRL';

    async function fetchJson(url) {
        const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
        if (!response.ok) throw Error('HTTP ' + response.status);
        return response.json();
    }

    async function refresh() {
        const [caps, rates] = await Promise.allSettled([
            fetchJson(COINGECKO_URL),
            fetchJson(FRANKFURTER_URL)
        ]);
        const inputs = {};
        const messages = [];
        const bitcoinCap = caps.value?.bitcoin?.usd_market_cap;
        const etherCap = caps.value?.ethereum?.usd_market_cap;
        if (bitcoinCap > 0 && etherCap > 0) {
            inputs.bc = (bitcoinCap / 1e9).toFixed(4);
            inputs.ec = (etherCap / 1e9).toFixed(4);
            messages.push('CoinGecko caps: ' + new Date().toLocaleString());
        } else {
            messages.push('CoinGecko unavailable; caps unchanged.');
        }

        const exchangeRate = rates.value?.rates?.BRL;
        if (exchangeRate > 0) {
            inputs.fx = exchangeRate;
            messages.push('Frankfurter FX: ' + rates.value.date);
        } else {
            messages.push('FX unavailable; rate unchanged.');
        }

        return {
            inputs,
            message: messages.join(' · '),
            failed: caps.status === 'rejected' || rates.status === 'rejected'
        };
    }

    return { refresh };
})();
