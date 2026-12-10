import { useState } from 'react';
import type { Ref } from 'react';
import { roundMoney } from './calculatePlan';
import { categories, GROUP } from './holdings';
import type { Currency, GroupId, Holding, HoldingOverrides } from './holdings';
import type { PortfolioInputs } from './calculatePlan';
import { Status } from '../components/Status';
import type { StatusMessage } from '../components/Status';
import type { MarketData } from './market';
import type { PortfolioState } from './storage';

const marketFields = [
    { name: 'exchangeRate', id: 'fx', label: 'USD / BRL', min: 0.0001, step: 0.0001 },
    { name: 'bitcoinMarketCap', id: 'bc', label: 'BTC market cap (USD billions)', min: 0.001, step: 0.01 },
    { name: 'etherMarketCap', id: 'ec', label: 'ETH market cap (USD billions)', min: 0.001, step: 0.01 }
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
    return (
        <details id="review">
            <summary>Review imported holdings and classification (<span id="count">{rows.length}</span>)</summary>
            <p className="small">The export's current equity values are used as-is; foreign stocks and ETFs are
                converted from USD. Correct any unmapped or misclassified holdings before calculating.</p>
            <div className="holdings">
                <table>
                    <thead>
                        <tr>
                            <th>Asset / source</th>
                            <th>Export value</th>
                            <th>Currency</th>
                            <th>Category</th>
                        </tr>
                    </thead>
                    <tbody id="holdings">
                        {rows.map(({ ticker, sheet, value, currency, group }, index) => {
                            const displayTicker = ticker.length > 34 ? ticker.slice(0, 32) + '…' : ticker;
                            return (
                                <tr key={index}>
                                    <td title={ticker}>{displayTicker} <span className="small">{sheet}</span></td>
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
                                            value={group}
                                            onChange={event => onChange(index, { group: Number(event.currentTarget.value) as GroupId })}
                                        >
                                            {groupOptions.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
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
    issues: string[];
    cashInputRef: Ref<HTMLInputElement>;
    marketData: MarketData | null;
    refreshing: boolean;
    onInputChange: (field: keyof PortfolioInputs, value: string) => void;
    onHoldingChange: (index: number, overrides: HoldingOverrides) => void;
    onMarketRefresh: () => Promise<void>;
    onClear: () => void;
}

export function PortfolioEditor({
    portfolio,
    issues,
    cashInputRef,
    marketData,
    refreshing,
    onInputChange,
    onHoldingChange,
    onMarketRefresh,
    onClear
}: PortfolioEditorProps) {
    const [contributionDraft, setContributionDraft] = useState<string | null>(null);
    const { rows, source, inputs } = portfolio;
    const contribution = roundMoney(Number(inputs.contribution));
    const formattedContribution = inputs.contribution.trim() !== '' && Number.isFinite(contribution)
        ? money.format(contribution)
        : inputs.contribution;
    const unavailableFields = !refreshing && marketData
        ? marketFields.filter(({ name }) => marketData.inputs[name] === undefined)
        : [];
    const refreshFailed = unavailableFields.length > 0;

    let marketStatus: StatusMessage | null = null;
    if (refreshing) {
        marketStatus = { message: 'Refreshing market data…' };
    } else if (refreshFailed) {
        marketStatus = {
            message: unavailableFields.length === marketFields.length
                ? 'Market data is unavailable.'
                : 'Some market data is unavailable.',
            type: 'error'
        };
    } else if (marketData) {
        marketStatus = { message: `Market data updated. ${marketData.source}`, type: 'ok' };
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
        <section id="inputs" className="panel">
            <div className="portfolio-heading">
                <div>
                    <h2>Portfolio settings</h2>
                    <p id="source">{source}</p>
                </div>
                <button id="clear" type="button" onClick={onClear}>Clear portfolio</button>
            </div>
            <div className="contribution-input">
                <label htmlFor="cash">Monthly contribution (BRL)</label>
                <input
                    id="cash"
                    type="text"
                    inputMode="decimal"
                    ref={cashInputRef}
                    value={contributionDraft ?? formattedContribution}
                    onFocus={() => setContributionDraft(inputs.contribution.replace('.', ','))}
                    onBlur={() => setContributionDraft(null)}
                    onChange={event => updateContribution(event.currentTarget.value)}
                />
            </div>
            <section className="market-data" aria-labelledby="market-heading">
                <div className="market-heading">
                    <div>
                        <h3 id="market-heading">Market data</h3>
                        <Status id="status" status={marketStatus} />
                    </div>
                    <button
                        id="refresh"
                        className={refreshFailed ? 'primary' : undefined}
                        type="button"
                        disabled={refreshing}
                        onClick={onMarketRefresh}
                    >
                        {refreshFailed ? 'Retry refresh' : 'Refresh market data'}
                    </button>
                </div>
                <dl className="market-values">
                    {marketFields.map(field => {
                        const value = Number(inputs[field.name]);
                        const hasValue = Number.isFinite(value) && value > 0;
                        return (
                            <div key={field.id}>
                                <dt>{field.label}</dt>
                                <dd>
                                    <span>{hasValue ? marketValue.format(value) : '—'}</span>
                                    {unavailableFields.includes(field) && (
                                        <small>{hasValue ? 'Fallback value' : 'Unavailable'}</small>
                                    )}
                                </dd>
                            </div>
                        );
                    })}
                </dl>
                {refreshFailed && (
                    <details className="market-fallback">
                        <summary>Enter unavailable values manually</summary>
                        <p className="small">Manual values are used until a refresh succeeds.</p>
                        <div className="market-fields">
                            {unavailableFields.map(({ name, id, label, min, step }) => (
                                <div key={id}>
                                    <label htmlFor={id}>{label}</label>
                                    <input
                                        id={id}
                                        type="number"
                                        min={min}
                                        step={step}
                                        value={inputs[name]}
                                        onChange={event => onInputChange(name, event.currentTarget.value)}
                                    />
                                </div>
                            ))}
                        </div>
                    </details>
                )}
            </section>
            <HoldingsReview rows={rows} onChange={onHoldingChange} />
            {issues.length > 0 && <div id="problem" className="warn">{issues.join(' ')}</div>}
        </section>
    );
}
