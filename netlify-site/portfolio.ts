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
    { id: GROUP.BRAZIL, label: 'Stock BR', target: .20, color: '#65778a', asset: 'PIBB11' },
    { id: GROUP.CRYPTO, label: 'Criptomoedas', target: .05, color: '#d38a22' },
    { id: GROUP.SMALL_CAP_EX_US, label: 'Small Cap Value Ex-US', target: .15, color: '#087b76', asset: 'AVDV' },
    { id: GROUP.SMALL_CAP_US, label: 'Small Cap Value US', target: .15, color: '#8766c2', asset: 'VBR' },
    { id: GROUP.GLOBAL, label: 'Mercado Global', target: .45, color: '#3778ce', asset: 'VT / TUDO11' }
] as const;

export type GroupId = (typeof GROUP)[keyof typeof GROUP];
export type Currency = 'BRL' | 'USD';
type Coin = 'BTC' | 'ETH';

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

export interface MarketInputs {
    fx: string;
    bc: string;
    ec: string;
}

export interface PortfolioInputs extends MarketInputs {
    cash: string;
}

type Allocation = (typeof categories)[number] & { value: number };
type FundedAllocation = Allocation & { buy: number };

export interface Order {
    asset: string;
    amount: number;
    color: string;
}

interface CryptoOrder extends Order {
    asset: Coin;
    value: number;
    target: number;
}

export interface Plan {
    currentTotal: number;
    contribution: number;
    projectedTotal: number;
    bitcoinTarget: number;
    orders: Order[];
    allocations: FundedAllocation[];
    crypto: ReturnType<typeof planCryptoBuys>;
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

function sum(amounts: number[]) {
    return amounts.reduce((total, amount) => total + amount, 0);
}

function roundMoney(amount: number) {
    return Math.round(amount * 100) / 100;
}

function summarizeHoldings(holdings: Holding[], exchangeRate: number) {
    const allocations: Allocation[] = categories.map(category => ({ ...category, value: 0 }));
    const byGroup = new Map<GroupId, Allocation>(allocations.map(allocation => [allocation.id, allocation]));
    const crypto = { BTC: 0, ETH: 0 };
    let unmapped = 0;

    for (const { group, coin, currency, value } of holdings) {
        const isCrypto = group === GROUP.CRYPTO;
        const hasKnownCoin = coin === 'BTC' || coin === 'ETH';
        if (group < 0 || (isCrypto && !hasKnownCoin)) {
            unmapped++;
        }
        const allocation = byGroup.get(group);
        if (!allocation) continue;

        const valueInBrl = value * (currency === 'USD' ? exchangeRate : 1);
        allocation.value += valueInBrl;
        if (isCrypto && hasKnownCoin) {
            crypto[coin] += valueInBrl;
        }
    }

    return { allocations, crypto, unmapped };
}

function optimizeBuys(allocations: Allocation[], contribution: number, projectedTotal: number) {
    if (!contribution) return allocations.map(() => 0);

    const deficits = allocations.map(({ value, target }) => target * projectedTotal - value);
    const buysAt = (cutoff: number) => deficits.map(deficit => Math.max(0, deficit - cutoff));
    let low = 0;
    let high = Math.max(0, ...deficits);

    // Find the common deficit cutoff that spends the contribution without selling.
    for (let step = 0; step < 100; step++) {
        const cutoff = (low + high) / 2;
        if (sum(buysAt(cutoff)) > contribution) {
            low = cutoff;
        } else {
            high = cutoff;
        }
    }

    const buys = buysAt(high);
    const largest = buys.indexOf(Math.max(...buys));
    buys[largest] += contribution - sum(buys);
    return buys;
}

function roundBuys(buys: number[], contribution: number) {
    const cents = buys.map(amount => Math.floor(Math.max(0, amount) * 100 + 1e-8));
    const remainder = buys.map((amount, index) => amount * 100 - cents[index]);
    const roundingOrder = buys.map((_, index) => index).sort((a, b) => remainder[b] - remainder[a]);
    const remainingCents = Math.round(contribution * 100) - sum(cents);

    // Give spare cents to the buys that lost the largest fractions when rounding down.
    for (let index = 0; index < remainingCents; index++) {
        cents[roundingOrder[index % roundingOrder.length]]++;
    }
    return cents.map(amount => amount / 100);
}

function planCryptoBuys(
    { BTC: bitcoinValue, ETH: etherValue }: Record<Coin, number>,
    contribution: number,
    bitcoinTarget: number
) {
    const currentTotal = bitcoinValue + etherValue;
    const projectedTotal = currentTotal + contribution;
    const bitcoinBuy = Math.min(contribution, Math.max(0, roundMoney(projectedTotal * bitcoinTarget - bitcoinValue)));
    const etherBuy = roundMoney(contribution - bitcoinBuy);
    const currentShare = currentTotal ? bitcoinValue / currentTotal : 0;
    const projectedShare = projectedTotal ? (bitcoinValue + bitcoinBuy) / projectedTotal : 0;

    const coins: [CryptoOrder, CryptoOrder] = [
        { asset: 'BTC', color: '#e49b25', value: bitcoinValue, amount: bitcoinBuy, target: bitcoinTarget },
        { asset: 'ETH', color: '#8182d8', value: etherValue, amount: etherBuy, target: 1 - bitcoinTarget }
    ];

    let gap: Pick<CryptoOrder, 'asset' | 'amount'> | null = null;
    const targetAchieved = Math.abs(projectedShare - bitcoinTarget) < 1e-7;
    if (projectedTotal !== 0 && !targetAchieved) {
        const needsBitcoin = projectedShare < bitcoinTarget;
        const otherCoin = needsBitcoin ? coins[1] : coins[0];
        gap = {
            asset: needsBitcoin ? 'BTC' : 'ETH',
            amount: Math.max(0, (otherCoin.value + otherCoin.amount) / otherCoin.target - projectedTotal)
        };
    }
    return { coins, currentTotal, projectedTotal, currentShare, projectedShare, gap };
}

export function calculate(
    holdings: Holding[],
    { cash, fx, bc, ec }: PortfolioInputs
): { issues: string[]; plan: Plan | null } {
    const exchangeRate = Number(fx);
    const bitcoinCap = Number(bc);
    const etherCap = Number(ec);
    const contribution = roundMoney(Number(cash));
    const { allocations, crypto, unmapped } = summarizeHoldings(holdings, exchangeRate);
    const currentTotal = sum(allocations.map(({ value }) => value));
    const projectedTotal = currentTotal + contribution;
    const issues: string[] = [];

    if (unmapped) {
        issues.push(`${unmapped} holding(s) need classification; crypto must be BTC or ETH. Review holdings above.`);
    }
    if (![exchangeRate, bitcoinCap, etherCap].every(value => Number.isFinite(value) && value > 0)
        || !Number.isFinite(contribution) || contribution < 0 || cash === '') {
        issues.push('Enter positive exchange rate and market caps, and a non-negative contribution.');
    }
    if (!(projectedTotal > 0)) issues.push('Portfolio plus contribution must be positive.');
    if (issues.length) return { issues, plan: null };

    const buys = roundBuys(optimizeBuys(allocations, contribution, projectedTotal), contribution);
    const fundedAllocations = allocations.map((allocation, index) => ({ ...allocation, buy: buys[index] }));
    const cryptoBuy = fundedAllocations.find(({ id }) => id === GROUP.CRYPTO)?.buy ?? 0;
    const bitcoinTarget = bitcoinCap / (bitcoinCap + etherCap);
    const cryptoPlan = planCryptoBuys(crypto, cryptoBuy, bitcoinTarget);
    const orders = fundedAllocations.flatMap<Order>(allocation => {
        if (allocation.id === GROUP.CRYPTO) return cryptoPlan.coins;
        const { asset, buy, color } = allocation;
        return [{ asset, amount: buy, color }];
    });

    return {
        issues,
        plan: {
            currentTotal,
            contribution,
            projectedTotal,
            bitcoinTarget,
            orders,
            allocations: fundedAllocations,
            crypto: cryptoPlan
        }
    };
}
