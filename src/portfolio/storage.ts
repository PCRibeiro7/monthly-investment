import { GROUP } from './holdings';
import type { Holding } from './holdings';
import type { PortfolioInputs } from './calculatePlan';

const STORAGE_KEY = 'portfolio-rebalancer-v1';
const LEGACY_EXAMPLE_SOURCE = 'Fictional example portfolio';
const groupIds = Object.values(GROUP);

export interface PortfolioState {
    rows: Holding[];
    source: string;
    inputs: PortfolioInputs;
    marketSource: string;
}

const defaultInputs: PortfolioInputs = {
    contribution: '1000',
    exchangeRate: '5.50',
    bitcoinMarketCap: '1000',
    etherMarketCap: '200'
};

export const emptyPortfolio: PortfolioState = {
    rows: [],
    source: '',
    inputs: defaultInputs,
    marketSource: 'Default market assumptions. Refresh or edit before investing.'
};

function isHolding(value: unknown): value is Holding {
    if (!value || typeof value !== 'object') return false;
    const row = value as Record<string, unknown>;
    return typeof row.ticker === 'string'
        && typeof row.sheet === 'string'
        && typeof row.value === 'number' && Number.isFinite(row.value)
        && groupIds.some(group => group === row.group)
        && (row.coin === '' || row.coin === 'BTC' || row.coin === 'ETH')
        && (row.currency === 'BRL' || row.currency === 'USD');
}

function readInput(value: unknown, fallback: string) {
    return typeof value === 'string' || typeof value === 'number' ? String(value) : fallback;
}

export function readPortfolio(): PortfolioState {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return emptyPortfolio;
        const saved: unknown = JSON.parse(raw);
        if (!saved || typeof saved !== 'object') return emptyPortfolio;

        const { rows, source, marketSource, cash, fx, bc, ec } = saved as Record<string, unknown>;
        if (source === LEGACY_EXAMPLE_SOURCE || !Array.isArray(rows) || !rows.length || !rows.every(isHolding)) {
            return emptyPortfolio;
        }

        return {
            rows,
            source: typeof source === 'string' ? source : '',
            inputs: {
                contribution: readInput(cash, defaultInputs.contribution),
                exchangeRate: readInput(fx, defaultInputs.exchangeRate),
                bitcoinMarketCap: readInput(bc, defaultInputs.bitcoinMarketCap),
                etherMarketCap: readInput(ec, defaultInputs.etherMarketCap)
            },
            marketSource: typeof marketSource === 'string' && marketSource
                ? marketSource
                : 'Saved market assumptions; refresh before investing.'
        };
    } catch {
        return emptyPortfolio;
    }
}

export function savePortfolio({ rows, source, inputs, marketSource }: PortfolioState) {
    const { contribution, exchangeRate, bitcoinMarketCap, etherMarketCap } = inputs;
    // Preserve the v1 storage keys for existing portfolios.
    const saved = { rows, source, cash: contribution, fx: exchangeRate, bc: bitcoinMarketCap, ec: etherMarketCap, marketSource };
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
    } catch {
        // The page still works when storage is unavailable.
    }
}

export function clearSavedPortfolio() {
    try {
        localStorage.removeItem(STORAGE_KEY);
    } catch {
        // The page still works when storage is unavailable.
    }
}
