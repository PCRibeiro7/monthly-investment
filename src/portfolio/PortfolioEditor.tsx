import type { Ref } from 'react';
import { categories, GROUP } from './holdings';
import type { Currency, GroupId, Holding, HoldingOverrides } from './holdings';
import type { PortfolioInputs } from './calculatePlan';
import { Status } from '../components/Status';
import type { StatusMessage } from '../components/Status';
import type { PortfolioState } from './storage';

const inputFields = [
    { name: 'contribution', id: 'cash', label: 'Monthly contribution (BRL)', min: 0, step: 100 },
    { name: 'exchangeRate', id: 'fx', label: 'USD / BRL', min: 0.0001, step: 0.0001 },
    { name: 'bitcoinMarketCap', id: 'bc', label: 'BTC market cap (USD billions)', min: 0.001, step: 0.01 },
    { name: 'etherMarketCap', id: 'ec', label: 'ETH market cap (USD billions)', min: 0.001, step: 0.01 }
] as const;

const currencies: Currency[] = ['BRL', 'USD'];
const equity = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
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
    marketStatus: StatusMessage | null;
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
    marketStatus,
    refreshing,
    onInputChange,
    onHoldingChange,
    onMarketRefresh,
    onClear
}: PortfolioEditorProps) {
    const { rows, source, inputs, marketSource } = portfolio;

    return (
        <section id="inputs" className="panel">
            <div className="eyebrow">01 · Inputs</div>
            <h2>Portfolio &amp; market data</h2>
            <p id="source">{source}</p>
            <div className="grid">
                {inputFields.map(({ name, id, label, min, step }) => (
                    <div key={id}>
                        <label htmlFor={id}>{label}</label>
                        <input
                            id={id}
                            type="number"
                            min={min}
                            step={step}
                            ref={name === 'contribution' ? cashInputRef : undefined}
                            value={inputs[name]}
                            onChange={event => onInputChange(name, event.currentTarget.value)}
                        />
                    </div>
                ))}
            </div>
            <div className="actions">
                <button id="refresh" className="primary" type="button" disabled={refreshing} onClick={onMarketRefresh}>
                    Refresh market data
                </button>
                <button id="clear" type="button" onClick={onClear}>Clear portfolio</button>
                <span id="marketSource" className="small">{marketSource}</span>
            </div>
            <Status id="status" status={marketStatus} />
            {issues.length > 0 && <div id="problem" className="warn">{issues.join(' ')}</div>}
            <HoldingsReview rows={rows} onChange={onHoldingChange} />
        </section>
    );
}
