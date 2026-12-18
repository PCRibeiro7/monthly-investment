import { useState } from 'react';
import { Download, Info } from 'lucide-react';
import type { Order, Plan } from './calculatePlan';
import type { Coin } from './holdings';
import { TargetEditor } from './TargetEditor';
import type { TargetAllocation } from './targets';

interface PlanResultsProps {
    plan: Plan;
    targets: TargetAllocation;
    onTargetsChange: (targets: TargetAllocation) => void;
}

const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

function percent(share: number) {
    if (share > 0 && share < .00005) return '<0.01%';
    return (share * 100).toFixed(2) + '%';
}

function Dot({ color }: { color: string }) {
    return <span className="dot" style={{ background: color }} aria-hidden="true" />;
}

function exportPurchases(orders: Order[]) {
    const lines = orders.map(({ asset, amount }) => `${asset},${amount.toFixed(2)}`);
    const csv = ['Asset,Amount (BRL)', ...lines].join('\r\n') + '\r\n';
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
            <div id="buyBar">
                {purchases.map(({ asset, color, share }) => (
                    <div
                        key={asset}
                        style={{ width: `${share * 100}%`, background: color }}
                        title={`${asset} · ${percent(share)}`}
                    />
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

function coinShare(asset: Coin, total: number, bitcoinShare: number) {
    if (!total) return '—';
    return percent(asset === 'BTC' ? bitcoinShare : 1 - bitcoinShare);
}

function CryptoDistribution({ coins, currentTotal, projectedTotal, currentShare, projectedShare, gap }: Plan['crypto']) {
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
                                <td>
                                    {money.format(value)}
                                    <span className="small">{coinShare(asset, currentTotal, currentShare)}</span>
                                </td>
                                <td>
                                    {money.format(value + amount)}
                                    <strong>{coinShare(asset, projectedTotal, projectedShare)}</strong>
                                </td>
                                <td id={asset === 'BTC' ? 'ratio' : undefined}>{percent(target)}</td>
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

function HoldingsByCategory({ allocations }: Pick<Plan, 'allocations'>) {
    return (
        <section className="panel category-holdings">
            <h2 className="section-heading">Holdings by category</h2>
            <dl>
                {allocations.map(({ id, label, color, tickers }) => (
                    <div key={id}>
                        <dt><Dot color={color} />{label}</dt>
                        <dd><AllocationHoldings label={label} tickers={tickers} /></dd>
                    </div>
                ))}
            </dl>
        </section>
    );
}

function PortfolioAllocation({ plan, targets, onTargetsChange }: PlanResultsProps) {
    const { allocations, currentTotal, projectedTotal } = plan;
    return (
        <section className="panel allocation">
            <div className="section-heading">
                <h2>Portfolio allocation</h2>
                <TargetEditor targets={targets} onSave={onTargetsChange} />
            </div>
            <div className="scroll">
                <table aria-label="Portfolio allocation by category">
                    <thead>
                        <tr>
                            <th>Category</th>
                            <th>Current value</th>
                            <th>Current</th>
                            <th>Buy</th>
                            <th>Projected</th>
                            <th>Target</th>
                            <th>Gap (pp)</th>
                        </tr>
                    </thead>
                    <tbody id="allocation">
                        {allocations.map(({ id, label, color, value, buy, target }) => {
                            const currentShare = currentTotal ? value / currentTotal : 0;
                            const projectedShare = (value + buy) / projectedTotal;
                            const gap = (projectedShare - target) * 100;
                            return (
                                <tr key={id}>
                                    <td><Dot color={color} />{label}</td>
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

export function PlanResults(props: PlanResultsProps) {
    const { plan } = props;
    return (
        <div id="results">
            <div className="two">
                <PurchaseOrders orders={plan.orders} contribution={plan.contribution} />
                <HoldingsByCategory allocations={plan.allocations} />
            </div>
            <PortfolioAllocation {...props} />
            <CryptoDistribution {...plan.crypto} />
        </div>
    );
}
