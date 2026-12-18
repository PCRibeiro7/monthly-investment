import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { ChartNoAxesCombined, ChevronDown, CircleAlert, Layers, Pencil, RefreshCw, Search } from 'lucide-react';
import { roundMoney } from './calculatePlan';
import { categories, GROUP, needsClassification } from './holdings';
import type { Currency, GroupId, Holding, HoldingOverrides } from './holdings';
import type { Plan, PortfolioInputs } from './calculatePlan';
import { Status } from '../components/Status';
import type { StatusMessage } from '../components/Status';
import type { MarketData } from './market';
import type { PortfolioState } from './storage';

const marketFields = [
    { name: 'exchangeRate', id: 'fx', label: 'USD / BRL' },
    { name: 'bitcoinMarketCap', id: 'bc', label: 'BTC market cap (USD billions)' },
    { name: 'etherMarketCap', id: 'ec', label: 'ETH market cap (USD billions)' }
] as const;

const currencies: Currency[] = ['BRL', 'USD'];
const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const equity = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const marketValue = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 4 });
const groupOptions = [
    { id: GROUP.UNMAPPED, label: 'Unmapped' },
    ...categories,
    { id: GROUP.EXCLUDED, label: 'Exclude' }
];

function HoldingsReview({ rows, onChange }: {
    rows: Holding[];
    onChange: (index: number, overrides: HoldingOverrides) => void;
}) {
    const review = useRef<HTMLDetailsElement>(null);
    const firstUnmapped = useRef<HTMLSelectElement>(null);
    const pending = rows.filter(needsClassification);

    useEffect(() => {
        if (pending.length && review.current) review.current.open = true;
    }, [pending.length]);

    return (
        <details id="review" ref={review}>
            <summary>
                <Layers size={18} /> Review holdings <span id="count">{rows.length}</span>
                {pending.length > 0 && <span className="pending">{pending.length} to classify</span>}
                <ChevronDown className="chevron" size={18} />
            </summary>
            <div className="review-help">
                <p className="small">Check each currency and category. USD values are converted to BRL.
                    Choose Exclude to leave a holding out of the plan.</p>
                {pending.length > 0 && (
                    <button type="button" className="find-unmapped" onClick={() => firstUnmapped.current?.focus()}>
                        <Search size={15} /> Find unclassified
                    </button>
                )}
            </div>
            <div className="holdings">
                <table aria-label="Imported holdings">
                    <thead>
                        <tr>
                            <th>Asset / source</th>
                            <th>Export value</th>
                            <th>Currency</th>
                            <th>Category</th>
                        </tr>
                    </thead>
                    <tbody id="holdings">
                        {rows.map((row, index) => {
                            const { ticker, sheet, value, currency, group, coin } = row;
                            return (
                                <tr key={index} className={needsClassification(row) ? 'unmapped' : undefined}>
                                    <td>{ticker} <span className="small">{sheet}</span></td>
                                    <td>{equity.format(value)}</td>
                                    <td>
                                        <select
                                            aria-label={`Currency for ${ticker}`}
                                            value={currency}
                                            onChange={event => onChange(index, { currency: event.currentTarget.value as Currency })}
                                        >
                                            {currencies.map(option => <option key={option}>{option}</option>)}
                                        </select>
                                    </td>
                                    <td>
                                        <select
                                            aria-label={`Category for ${ticker}`}
                                            ref={row === pending[0] ? firstUnmapped : null}
                                            aria-invalid={needsClassification(row)}
                                            value={group}
                                            onChange={event => onChange(index, { group: Number(event.currentTarget.value) as GroupId })}
                                        >
                                            {groupOptions.map(({ id, label }) => (
                                                <option key={id} value={id} disabled={id === GROUP.CRYPTO && !coin}>{label}</option>
                                            ))}
                                        </select>
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
        </details>
    );
}

interface PortfolioEditorProps {
    portfolio: PortfolioState;
    plan: Plan | null;
    issues: string[];
    cashInputRef: RefObject<HTMLInputElement | null>;
    marketData: MarketData | null;
    refreshing: boolean;
    onInputChange: (field: keyof PortfolioInputs, value: string) => void;
    onHoldingChange: (index: number, overrides: HoldingOverrides) => void;
    onMarketRefresh: () => Promise<void>;
}

export function PortfolioEditor({
    portfolio,
    plan,
    issues,
    cashInputRef,
    marketData,
    refreshing,
    onInputChange,
    onHoldingChange,
    onMarketRefresh
}: PortfolioEditorProps) {
    const [contributionDraft, setContributionDraft] = useState<string | null>(null);
    const editing = contributionDraft !== null;
    useLayoutEffect(() => {
        if (editing) cashInputRef.current?.select();
    }, [editing, cashInputRef]);

    const { rows, inputs } = portfolio;
    const contribution = roundMoney(Number(inputs.contribution));
    const formattedContribution = inputs.contribution.trim() !== '' && Number.isFinite(contribution)
        ? money.format(contribution)
        : inputs.contribution;
    const unavailableFields = !refreshing && marketData
        ? marketFields.filter(({ name }) => marketData.inputs[name] === undefined)
        : [];
    const refreshFailed = unavailableFields.length > 0;
    const missingValues = unavailableFields.some(({ name }) => !(Number(inputs[name]) > 0));
    const market = useRef<HTMLDetailsElement>(null);

    useEffect(() => {
        if (missingValues && market.current) market.current.open = true;
    }, [missingValues]);

    let marketStatus: StatusMessage | null = null;
    if (refreshing) {
        marketStatus = { message: 'Refreshing…' };
    } else if (refreshFailed) {
        marketStatus = {
            message: missingValues ? 'Values needed' : 'Using fallback values',
            type: 'error'
        };
    } else if (marketData) {
        marketStatus = { message: 'Updated', type: 'ok' };
    }

    function updateContribution(value: string) {
        const amount = value.trim().replace(/^(-?)R\$\s*/, '$1');
        if (!/^[+-]?[\d.,]*(?:e[+-]?\d*)?$/i.test(amount)) return;

        const ungrouped = /^-?\d{1,3}(?:\.\d{3})+(?:,\d*)?$/.test(amount)
            ? amount.replaceAll('.', '')
            : amount;
        setContributionDraft(value);
        onInputChange('contribution', ungrouped.replace(',', '.'));
    }

    return (
        <section id="inputs" className="panel" aria-label="Portfolio overview">
            <div className="summary-grid" aria-busy={refreshing}>
                <div className="metric">
                    <span>Current portfolio</span>
                    <strong id="total">{plan ? money.format(plan.currentTotal) : '—'}</strong>
                </div>
                <div className="metric contribution-input">
                    <label htmlFor="cash">Monthly contribution (BRL)</label>
                    <div className="cash-field">
                        <input
                            id="cash"
                            type="text"
                            inputMode="decimal"
                            placeholder={money.format(0)}
                            aria-invalid={!Number.isFinite(contribution) || contribution < 0}
                            ref={cashInputRef}
                            value={contributionDraft ?? formattedContribution}
                            onFocus={() => setContributionDraft(inputs.contribution.replace('.', ','))}
                            onBlur={() => setContributionDraft(null)}
                            onChange={event => updateContribution(event.currentTarget.value)}
                        />
                        <Pencil size={16} />
                    </div>
                </div>
                <div className="metric">
                    <span>Projected portfolio</span>
                    <strong id="projected" aria-live="polite">{plan ? money.format(plan.projectedTotal) : '—'}</strong>
                </div>
            </div>
            {issues.length > 0 && (
                <div id="problem" role="status" className="warn">
                    <CircleAlert size={18} />
                    <div>{issues.map(issue => <p key={issue}>{issue}</p>)}</div>
                </div>
            )}
            <HoldingsReview key={portfolio.source} rows={rows} onChange={onHoldingChange} />
            <details className="market-data" ref={market}>
                <summary>
                    <ChartNoAxesCombined size={18} /> Market data
                    <Status id="status" status={marketStatus} />
                    <ChevronDown className="chevron" size={18} />
                </summary>
                {refreshFailed && (
                    <p className="market-fallback">Live data is unavailable for the editable fields. Manual values apply until the next successful refresh.</p>
                )}
                <dl className="market-values">
                    {marketFields.map(field => {
                        const { name, id, label } = field;
                        const value = Number(inputs[name]);
                        const hasValue = Number.isFinite(value) && value > 0;
                        const manual = unavailableFields.includes(field);
                        return (
                            <div key={id} className={manual ? 'manual' : undefined}>
                                <dt>{manual ? <label htmlFor={id}>{label}</label> : label}</dt>
                                <dd>
                                    {manual ? (
                                        <input
                                            id={id}
                                            type="number"
                                            inputMode="decimal"
                                            min="0"
                                            step="any"
                                            aria-invalid={!hasValue}
                                            value={inputs[name]}
                                            onChange={event => onInputChange(name, event.currentTarget.value)}
                                        />
                                    ) : hasValue ? marketValue.format(value) : '—'}
                                </dd>
                            </div>
                        );
                    })}
                </dl>
                <div className="market-actions">
                    <p className="small">{marketData?.source}</p>
                    <button id="refresh" type="button" disabled={refreshing} onClick={onMarketRefresh}>
                        <RefreshCw size={15} /> {refreshFailed ? 'Retry refresh' : 'Refresh market data'}
                    </button>
                </div>
            </details>
        </section>
    );
}
