import { GROUP } from './portfolio';
import type { Holding, PortfolioInputs } from './portfolio';

const STORAGE_KEY = 'portfolio-rebalancer-v1';
const LEGACY_EXAMPLE_SOURCE = 'Fictional example portfolio';

interface PortfolioState {
    rows: Holding[];
    source: string;
    inputs: PortfolioInputs;
    marketSource: string;
}

export const emptyPortfolio: PortfolioState = {
    rows: [],
    source: '',
    inputs: { cash: '1000', fx: '5.50', bc: '1000', ec: '200' },
    marketSource: 'Default market assumptions. Refresh or edit before investing.'
};

function isHolding(value: unknown): value is Holding {
    if (!value || typeof value !== 'object') return false;
    const row = value as Record<string, unknown>;
    return typeof row.ticker === 'string'
        && typeof row.sheet === 'string'
        && typeof row.value === 'number' && Number.isFinite(row.value)
        && Object.values(GROUP).some(group => group === row.group)
        && (row.coin === '' || row.coin === 'BTC' || row.coin === 'ETH')
        && (row.currency === 'BRL' || row.currency === 'USD');
}

export function readPortfolio(): PortfolioState {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return emptyPortfolio;
        const saved: unknown = JSON.parse(raw);
        if (!saved || typeof saved !== 'object') return emptyPortfolio;

        const { rows, source, marketSource, ...values } = saved as Record<string, unknown>;
        if (source === LEGACY_EXAMPLE_SOURCE || !Array.isArray(rows) || !rows.length || !rows.every(isHolding)) {
            return emptyPortfolio;
        }

        const { inputs } = emptyPortfolio;
        function readInput(key: keyof PortfolioInputs) {
            const value = values[key];
            return typeof value === 'string' || typeof value === 'number' ? String(value) : inputs[key];
        }

        return {
            rows,
            source: typeof source === 'string' ? source : '',
            inputs: { cash: readInput('cash'), fx: readInput('fx'), bc: readInput('bc'), ec: readInput('ec') },
            marketSource: typeof marketSource === 'string' && marketSource
                ? marketSource
                : 'Saved market assumptions; refresh before investing.'
        };
    } catch {
        return emptyPortfolio;
    }
}

export function savePortfolio({ rows, source, inputs, marketSource }: PortfolioState) {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ rows, source, ...inputs, marketSource }));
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
