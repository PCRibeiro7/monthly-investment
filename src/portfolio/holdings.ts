// Group IDs are stored with saved holdings. Keep them stable.
export const GROUP = {
    UNMAPPED: -1,
    BRAZIL: 0,
    CRYPTO: 1,
    SMALL_CAP_EX_US: 2,
    SMALL_CAP_US: 3,
    GLOBAL: 4,
    EXCLUDED: 5
} as const;
export const categories = [
    { id: GROUP.BRAZIL, label: 'Stock BR', target: .20, color: '#367462', asset: 'BRAX11' },
    { id: GROUP.CRYPTO, label: 'Criptomoedas', target: .05, color: '#d99037' },
    { id: GROUP.SMALL_CAP_EX_US, label: 'Small Cap Value Ex-US', target: .15, color: '#75b7a5', asset: 'AVDV' },
    { id: GROUP.SMALL_CAP_US, label: 'Small Cap Value US', target: .15, color: '#9a86b3', asset: 'VBR' },
    { id: GROUP.GLOBAL, label: 'Mercado Global', target: .45, color: '#5785ac', asset: 'TUDO11' }
] as const;

export type GroupId = (typeof GROUP)[keyof typeof GROUP];
export type Currency = 'BRL' | 'USD';
export type Coin = 'BTC' | 'ETH';

export interface HoldingInput {
    ticker: string;
    sheet: string;
    value: number;
}

export interface Holding extends HoldingInput {
    group: GroupId;
    coin: Coin | '';
    currency: Currency;
}

export type HoldingOverrides = Partial<Pick<Holding, 'currency' | 'group'>>;

export function needsClassification({ group, coin }: Holding) {
    return group === GROUP.UNMAPPED || (group === GROUP.CRYPTO && !coin);
}

export function normalizeLabel(label: unknown) {
    return String(label).normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
}

function pickGroup(ticker: string, sheet: string): GroupId {
    if (['BTC', 'ETH'].includes(ticker)) return GROUP.CRYPTO;
    if (ticker === 'AVDV') return GROUP.SMALL_CAP_EX_US;
    if (ticker === 'VBR') return GROUP.SMALL_CAP_US;
    if (sheet === 'stocks' || ['VT', 'TUDO11', 'MUND11', 'WRLD11', 'VWRA'].includes(ticker)) {
        return GROUP.GLOBAL;
    }
    if (sheet === 'acoes' || ['JBSS32', 'PIBB11', 'BRAX11', 'BOVA11'].includes(ticker)
        || (sheet === 'fundos invest.' && normalizeLabel(ticker).includes('eletrobras'))) {
        return GROUP.BRAZIL;
    }
    return GROUP.UNMAPPED;
}

export function classify(holding: HoldingInput): Holding {
    const ticker = holding.ticker.toUpperCase();
    const sheet = normalizeLabel(holding.sheet);
    const group = pickGroup(ticker, sheet);
    return {
        ...holding,
        group,
        coin: ticker === 'BTC' || ticker === 'ETH' ? ticker : '',
        currency: ['stocks', 'etf exterior'].includes(sheet) ? 'USD' : 'BRL'
    };
}
