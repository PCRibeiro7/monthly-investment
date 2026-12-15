import { Fragment, useState } from 'react';
import type { Order, Plan } from './calculatePlan';

const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

function percent(share: number) {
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

function PortfolioSummary({ currentTotal, contribution, projectedTotal, bitcoinTarget }: Plan) {
    return (
        <section className="panel">
            <div className="eyebrow">02 · Summary</div>
            <h2>Portfolio overview</h2>
            <div className="grid">
                <div className="metric"><span>Current portfolio</span><strong id="total">{money.format(currentTotal)}</strong></div>
                <div className="metric"><span>Contribution</span><strong id="contribution">{money.format(contribution)}</strong></div>
                <div className="metric"><span>Projected portfolio</span><strong id="projected">{money.format(projectedTotal)}</strong></div>
                <div className="metric"><span>BTC target within crypto</span><strong id="ratio">{percent(bitcoinTarget)}</strong></div>
            </div>
        </section>
    );
}

function PurchaseOrders({ orders, contribution }: Pick<Plan, 'orders' | 'contribution'>) {
    const purchases = orders.map(order => ({
        ...order,
        share: contribution ? order.amount / contribution : 0
    }));

    return (
        <section className="panel">
            <div className="eyebrow">03 · Orders</div>
            <h2>What to buy</h2>
            <div className="bar" id="buyBar">
                {purchases.map(({ asset, color, share }) => (
                    <BarSegment key={asset} share={share} color={color} title={asset} />
                ))}
            </div>
            <div className="scroll">
                <table>
                    <thead>
                        <tr>
                            <th>Asset</th>
                            <th>Amount (BRL)</th>
                            <th>Share</th>
                        </tr>
                    </thead>
                    <tbody id="buys">
                        {purchases.map(({ asset, amount, color, share }) => (
                            <tr key={asset}>
                                <td><Dot color={color} />{asset}</td>
                                <td className={amount > .005 ? 'buy' : undefined}>{money.format(amount)}</td>
                                <td>{percent(share)}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            <div className="actions">
                <button id="csv" type="button" onClick={() => exportPurchases(orders)}>Export purchases CSV</button>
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
    } else if (gap) {
        gapLabel = `Additional ${gap.asset} needed to reach the ratio: ${money.format(gap.amount)} (ignores overall crypto target).`;
    }

    return (
        <section className="panel">
            <div className="eyebrow">04 · Crypto</div>
            <h2>BTC / ETH distribution</h2>
            <div id="cryptoBars">
                {bars.map(({ label, share, visible }) => (
                    <Fragment key={label}>
                        <div className="crypto-label">
                            <span>{label}</span>
                            <strong>{visible ? `BTC ${percent(share)} / ETH ${percent(1 - share)}` : 'No holdings'}</strong>
                        </div>
                        <div className="bar">
                            <BarSegment share={visible ? share : 0} color={bitcoin.color} />
                            <BarSegment share={visible ? 1 - share : 0} color={ether.color} />
                        </div>
                    </Fragment>
                ))}
            </div>
            <div className="scroll">
                <table>
                    <thead>
                        <tr>
                            <th>Coin</th>
                            <th>Current</th>
                            <th>Projected</th>
                            <th>Target</th>
                        </tr>
                    </thead>
                    <tbody id="cryptoTable">
                        {coins.map(({ asset, value, amount, target }) => (
                            <tr key={asset}>
                                <td>{asset}</td>
                                <td>{money.format(value)}</td>
                                <td>{money.format(value + amount)}</td>
                                <td>{percent(target)}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            <p id="cryptoGap" className="small">{gapLabel}</p>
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
        <section className="panel">
            <div className="eyebrow">05 · Allocation</div>
            <h2>Current vs projected vs target</h2>
            <div className="scroll">
                <table>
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
                                    <td>{money.format(value)}</td>
                                    <td>{percent(currentShare)}</td>
                                    <td>{money.format(buy)}</td>
                                    <td><strong>{percent(projectedShare)}</strong></td>
                                    <td>{percent(target)}</td>
                                    <td>{gap >= 0 ? '+' : ''}{gap.toFixed(2)}</td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
            <div id="allocationBars">
                {allocationBars.map(({ label, key }) => (
                    <Fragment key={key}>
                        <div className="small" style={{ marginTop: 14 }}>{label}</div>
                        <div className="bar">
                            {shares.map(category => (
                                <BarSegment
                                    key={category.id}
                                    share={category[key]}
                                    color={category.color}
                                    title={`${category.label}: ${percent(category[key])}`}
                                />
                            ))}
                        </div>
                    </Fragment>
                ))}
            </div>
        </section>
    );
}

export function PlanResults({ plan }: { plan: Plan }) {
    return (
        <div id="results">
            <PortfolioSummary {...plan} />
            <div className="two">
                <PurchaseOrders orders={plan.orders} contribution={plan.contribution} />
                <CryptoDistribution {...plan.crypto} />
            </div>
            <PortfolioAllocation {...plan} />
        </div>
    );
}
