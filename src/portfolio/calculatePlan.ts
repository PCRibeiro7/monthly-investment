import { categories, GROUP, needsClassification } from './holdings';
import type { Coin, GroupId, Holding } from './holdings';
import { defaultTargets } from './targets';
import type { TargetAllocation } from './targets';

export interface MarketInputs {
    exchangeRate: string;
    bitcoinMarketCap: string;
    etherMarketCap: string;
}

export interface PortfolioInputs extends MarketInputs {
    contribution: string;
}

type Allocation = (typeof categories)[number] & { target: number; value: number; tickers: Set<string> };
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

function sum(amounts: number[]) {
    return amounts.reduce((total, amount) => total + amount, 0);
}

export function roundMoney(amount: number) {
    return Math.round(amount * 100) / 100;
}

function summarizeHoldings(holdings: Holding[], exchangeRate: number, targets: TargetAllocation) {
    const allocations: Allocation[] = categories.map(category => ({
        ...category,
        target: targets[category.id] / 100,
        value: 0,
        tickers: new Set<string>()
    }));
    const byGroup = new Map<GroupId, Allocation>(allocations.map(allocation => [allocation.id, allocation]));
    const crypto = { BTC: 0, ETH: 0 };
    let unmappedCount = 0;

    for (const holding of holdings) {
        const { ticker, group, coin, currency, value } = holding;
        const isCrypto = group === GROUP.CRYPTO;
        if (needsClassification(holding)) unmappedCount++;
        const allocation = byGroup.get(group);
        if (!allocation) continue;

        const valueInBrl = value * (currency === 'USD' ? exchangeRate : 1);
        allocation.value += valueInBrl;
        allocation.tickers.add(ticker);
        if (isCrypto && coin) {
            crypto[coin] += valueInBrl;
        }
    }

    return { allocations, crypto, unmappedCount };
}

function allocateContribution(allocations: Allocation[], contribution: number, projectedTotal: number) {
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

function roundBuysToCents(buys: number[], contribution: number) {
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

export function calculatePlan(
    holdings: Holding[],
    { contribution, exchangeRate, bitcoinMarketCap, etherMarketCap }: PortfolioInputs,
    targets: TargetAllocation = defaultTargets
): { issues: string[]; plan: Plan | null } {
    const rate = Number(exchangeRate);
    const bitcoinCap = Number(bitcoinMarketCap);
    const etherCap = Number(etherMarketCap);
    const contributionAmount = roundMoney(Number(contribution));
    const { allocations, crypto, unmappedCount } = summarizeHoldings(holdings, rate, targets);
    const currentTotal = sum(allocations.map(({ value }) => value));
    const projectedTotal = currentTotal + contributionAmount;
    const issues: string[] = [];

    if (unmappedCount) {
        issues.push(`Select a category or exclude ${unmappedCount === 1 ? 'the highlighted holding' : 'the highlighted holdings'}. Only BTC and ETH can be classified as crypto.`);
    }
    if (![rate, bitcoinCap, etherCap].every(value => Number.isFinite(value) && value > 0)) {
        issues.push('Refresh market data or enter positive values for the exchange rate and both market caps.');
    }
    if (!Number.isFinite(contributionAmount) || contributionAmount < 0) {
        issues.push('Enter a monthly contribution of R$ 0 or more.');
    }
    if (!issues.length && !(projectedTotal > 0)) issues.push('The portfolio and contribution must add up to more than R$ 0.');
    if (issues.length) return { issues, plan: null };

    const optimalBuys = allocateContribution(allocations, contributionAmount, projectedTotal);
    const buys = roundBuysToCents(optimalBuys, contributionAmount);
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
            contribution: contributionAmount,
            projectedTotal,
            bitcoinTarget,
            orders,
            allocations: fundedAllocations,
            crypto: cryptoPlan
        }
    };
}
