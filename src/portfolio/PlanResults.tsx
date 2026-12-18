import { Fragment, useState } from 'react';
import { Download, Info } from 'lucide-react';
import type { Order, Plan } from './calculatePlan';

const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

function percent(share: number) {
    if (share > 0 && share < .00005) return '<0.01%';
    return (share * 100).toFixed(2) + '%';
}

function BarSegment({ share, color, title }: { share: number; color: string; title?: string }) {
    return <div style={{ width: `${share * 100}%`, background: color }} title={title} />;
}

function Dot({ color }: { color: string }) {
    return <span className="dot" style={{ background: color }} aria-hidden="true" />;
}

function exportPurchases(orders: Order[]) {
    const lines = orders.map(({ asset, amount }) => `${asset};${amount.toFixed(2).replace('.', ',')}`);
    const csv = ['Asset;Amount (BRL)', ...lines].join('\n');
    const url = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'portfolio-purchases.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function PurchaseOrders({ orders, contribution }: Pick<Plan, 'orders' | 'contribution'>) {
    const purchases = orders.map(order => ({
        ...order,
        share: contribution ? order.amount / contribution : 0
    }));

    return (
        <section className="panel purchases">
            <div className="section-heading">
                <h2>What to buy</h2>
                <button id="csv" className="primary" type="button" onClick={() => exportPurchases(orders)}>
                    <Download size={16} /> Export CSV
                </button>
            </div>
            <div className="bar" id="buyBar">
                {purchases.map(({ asset, color, share }) => (
                    <BarSegment key={asset} share={share} color={color} title={`${asset} · ${percent(share)}`} />
                ))}
            </div>
            {contribution === 0 && <p className="small">Enter a contribution above R$ 0 to see purchases.</p>}
            <div className="scroll">
                <table aria-label="Monthly purchases">
                    <thead>
                        <tr>
                            <th>Asset</th>
                            <th>Amount (BRL)</th>
                            <th>Share</th>
                        </tr>
                    </thead>
                    <tbody id="buys">
                        {purchases.map(({ asset, amount, color, share }) => (
                            <tr key={asset} className={amount ? undefined : 'unfunded'}>
                                <td><Dot color={color} />{asset}</td>
                                <td className={amount > .005 ? 'buy' : undefined}>{money.format(amount)}</td>
                                <td>{percent(share)}</td>
                            </tr>
                        ))}
                    </tbody>
                    <tfoot>
                        <tr><td>Total</td><td id="contribution">{money.format(contribution)}</td><td>{contribution ? '100%' : '0%'}</td></tr>
                    </tfoot>
                </table>
            </div>
        </section>
    );
}

function CryptoDistribution({ coins, currentTotal, projectedTotal, currentShare, projectedShare, gap }: Plan['crypto']) {
    const [bitcoin, ether] = coins;
    const bars = [
        { label: 'Current', share: currentShare, visible: currentTotal > 0 },
        { label: 'Projected', share: projectedShare, visible: projectedTotal > 0 },
        { label: 'Target', share: bitcoin.target, visible: true }
    ];

    let gapLabel = 'Market-cap target achieved.';
    if (projectedTotal === 0) {
        gapLabel = 'No projected crypto holdings.';
    } else if (gap && gap.amount < .01) {
        gapLabel = 'The projected split is within R$ 0,01 of the market-cap target.';
    } else if (gap) {
        gapLabel = `Reaching the ratio would take another ${money.format(gap.amount)} in ${gap.asset}, ignoring the overall crypto target.`;
    }

    return (
        <section className="panel crypto">
            <div className="section-heading">
                <h2>BTC / ETH split</h2>
                <span className="small">By market cap</span>
            </div>
            <div id="cryptoBars">
                {bars.map(({ label, share, visible }) => (
                    <Fragment key={label}>
                        <div className="crypto-label">
                            <span>{label}</span>
                            <strong>
                                {visible ? (
                                    <>BTC <span id={label === 'Target' ? 'ratio' : undefined}>{percent(share)}</span> / ETH {percent(1 - share)}</>
                                ) : 'No holdings'}
                            </strong>
                        </div>
                        <div className="bar">
                            <BarSegment share={visible ? share : 0} color={bitcoin.color} />
                            <BarSegment share={visible ? 1 - share : 0} color={ether.color} />
                        </div>
                    </Fragment>
                ))}
            </div>
            <div className="scroll">
                <table aria-label="Crypto holdings">
                    <thead>
                        <tr>
                            <th>Coin</th>
                            <th>Current</th>
                            <th>Projected</th>
                            <th>Target</th>
                        </tr>
                    </thead>
                    <tbody id="cryptoTable">
                        {coins.map(({ asset, value, amount, target, color }) => (
                            <tr key={asset}>
                                <td><Dot color={color} />{asset}</td>
                                <td>{money.format(value)}</td>
                                <td>{money.format(value + amount)}</td>
                                <td>{percent(target)}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            <p id="cryptoGap" className="small"><Info size={16} />{gapLabel}</p>
        </section>
    );
}

const visibleTickerCount = 4;

function AllocationHoldings({ label, tickers }: Pick<Plan['allocations'][number], 'label' | 'tickers'>) {
    const [expanded, setExpanded] = useState(false);
    const names = [...tickers].sort((a, b) => a.localeCompare(b, 'pt-BR'));
    const remaining = names.length - visibleTickerCount;
    const toggleLabel = expanded ? 'Show less' : `+${remaining} more`;

    return (
        <div className="allocation-holdings small">
            {!names.length && 'No holdings'}
            {(expanded ? names : names.slice(0, visibleTickerCount)).map(ticker => (
                <span key={ticker}>{ticker}</span>
            ))}
            {remaining > 0 && (
                <button
                    type="button"
                    aria-expanded={expanded}
                    aria-label={`${toggleLabel} (${label} holdings)`}
                    onClick={() => setExpanded(!expanded)}
                >
                    {toggleLabel}
                </button>
            )}
        </div>
    );
}

const allocationBars = [
    { label: 'Current', key: 'currentShare' },
    { label: 'Projected', key: 'projectedShare' },
    { label: 'Target', key: 'target' }
] as const;

function PortfolioAllocation({ allocations, currentTotal, projectedTotal }: Pick<Plan, 'allocations' | 'currentTotal' | 'projectedTotal'>) {
    const shares = allocations.map(allocation => ({
        ...allocation,
        currentShare: currentTotal ? allocation.value / currentTotal : 0,
        projectedShare: (allocation.value + allocation.buy) / projectedTotal
    }));

    return (
        <section className="panel allocation">
            <h2>Portfolio allocation</h2>
            <div id="allocationBars">
                {allocationBars.map(({ label, key }) => (
                    <Fragment key={key}>
                        <span>{label}</span>
                        <div className="bar">
                            {shares.map(category => (
                                <BarSegment
                                    key={category.id}
                                    share={category[key]}
                                    color={category.color}
                                    title={`${category.label} · ${percent(category[key])}`}
                                />
                            ))}
                        </div>
                    </Fragment>
                ))}
            </div>
            <div className="scroll">
                <table aria-label="Portfolio allocation by category">
                    <thead>
                        <tr>
                            <th>Category / holdings</th>
                            <th>Current value</th>
                            <th>Current</th>
                            <th>Buy</th>
                            <th>Projected</th>
                            <th>Target</th>
                            <th>Gap (pp)</th>
                        </tr>
                    </thead>
                    <tbody id="allocation">
                        {shares.map(({ id, label, color, tickers, value, buy, target, currentShare, projectedShare }) => {
                            const gap = (projectedShare - target) * 100;
                            return (
                                <tr key={id}>
                                    <td>
                                        <Dot color={color} />{label}
                                        <AllocationHoldings label={label} tickers={tickers} />
                                    </td>
                                    <td data-label="Current value">{money.format(value)}</td>
                                    <td data-label="Current">{percent(currentShare)}</td>
                                    <td data-label="Buy" className={buy ? 'buy' : undefined}>{money.format(buy)}</td>
                                    <td data-label="Projected"><strong>{percent(projectedShare)}</strong></td>
                                    <td data-label="Target">{percent(target)}</td>
                                    <td data-label="Gap (pp)">{gap >= 0 ? '+' : ''}{gap.toFixed(2)}</td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
            <p className="small">Gap shows the projected share minus the target in percentage points.</p>
        </section>
    );
}

export function PlanResults({ plan }: { plan: Plan }) {
    return (
        <div id="results">
            <div className="two">
                <PurchaseOrders orders={plan.orders} contribution={plan.contribution} />
                <CryptoDistribution {...plan.crypto} />
            </div>
            <PortfolioAllocation {...plan} />
        </div>
    );
}
