import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { refreshMarketData } from './market';
import { calculate, categories, classify, GROUP } from './portfolio';
import type { Currency, GroupId, Holding, PortfolioInputs } from './portfolio';
import { PlanResults } from './PlanResults';
import { clearSavedPortfolio, emptyPortfolio, readPortfolio, savePortfolio } from './storage';
import { readHoldings } from './workbook';

const inputFields = [
    { id: 'cash', label: 'Monthly contribution (BRL)', min: 0, step: 100 },
    { id: 'fx', label: 'USD / BRL', min: 0.0001, step: 0.0001 },
    { id: 'bc', label: 'BTC market cap (USD billions)', min: 0.001, step: 0.01 },
    { id: 'ec', label: 'ETH market cap (USD billions)', min: 0.001, step: 0.01 }
] as const satisfies ReadonlyArray<{ id: keyof PortfolioInputs; label: string; min: number; step: number }>;

const currencies: Currency[] = ['BRL', 'USD'];
const equity = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const groupOptions = [
    { id: GROUP.UNMAPPED, label: 'Unmapped' },
    ...categories,
    { id: GROUP.EXCLUDED, label: 'Exclude' }
];

type StatusMessage = { message: string; type?: 'ok' | 'error' };

function Status({ id, status, className = '' }: {
    id: string;
    status: StatusMessage | null;
    className?: string;
}) {
    return (
        <div id={id} className={`status small ${className} ${status?.type ?? ''}`} role="status">
            {status?.message}
        </div>
    );
}

function HoldingsReview({ rows, onChange }: {
    rows: Holding[];
    onChange: (index: number, overrides: Partial<Pick<Holding, 'currency' | 'group'>>) => void;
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
                            const label = ticker.length > 34 ? ticker.slice(0, 32) + '…' : ticker;
                            return (
                                <tr key={index}>
                                    <td title={ticker}>{label} <span className="small">{sheet}</span></td>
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

export function App() {
    const [portfolio, setPortfolio] = useState(readPortfolio);
    const [importStatus, setImportStatus] = useState<StatusMessage | null>(null);
    const [marketStatus, setMarketStatus] = useState<StatusMessage | null>(null);
    const [refreshing, setRefreshing] = useState(false);
    const fileInput = useRef<HTMLInputElement>(null);
    const uploadButton = useRef<HTMLButtonElement>(null);
    const cashInput = useRef<HTMLInputElement>(null);
    const focusAfterPortfolioChange = useRef<'upload' | 'cash' | null>(null);
    const importVersion = useRef(0);
    const marketVersion = useRef(0);

    const { rows, source, inputs, marketSource } = portfolio;
    const hasPortfolio = rows.length > 0;
    const hadPortfolio = useRef(hasPortfolio);
    const { issues, plan } = hasPortfolio ? calculate(rows, inputs) : { issues: [], plan: null };

    useEffect(() => {
        if (hasPortfolio) savePortfolio(portfolio);
        else if (hadPortfolio.current) clearSavedPortfolio();
        hadPortfolio.current = hasPortfolio;
    }, [hasPortfolio, portfolio]);

    useEffect(() => {
        if (focusAfterPortfolioChange.current === 'cash') cashInput.current?.focus();
        if (focusAfterPortfolioChange.current === 'upload') uploadButton.current?.focus();
        focusAfterPortfolioChange.current = null;
    }, [hasPortfolio]);

    function changeInput(id: keyof PortfolioInputs, value: string) {
        setPortfolio(previous => ({ ...previous, inputs: { ...previous.inputs, [id]: value } }));
    }

    function changeHolding(index: number, overrides: Partial<Pick<Holding, 'currency' | 'group'>>) {
        setPortfolio(previous => ({
            ...previous,
            rows: previous.rows.map((row, rowIndex) => rowIndex === index ? { ...row, ...overrides } : row)
        }));
    }

    function clearPortfolio() {
        importVersion.current++;
        marketVersion.current++;
        focusAfterPortfolioChange.current = 'upload';
        setPortfolio(emptyPortfolio);
        setRefreshing(false);
        setMarketStatus(null);
        setImportStatus({ message: 'Portfolio cleared.', type: 'ok' });
    }

    async function refreshMarket() {
        const version = ++marketVersion.current;
        setRefreshing(true);
        setMarketStatus({ message: 'Retrieving public market data…' });

        try {
            const { inputs: updates, message, failed } = await refreshMarketData();
            if (version !== marketVersion.current) return;

            setPortfolio(previous => ({
                ...previous,
                inputs: { ...previous.inputs, ...updates },
                marketSource: message
            }));
            setMarketStatus({ message, type: failed ? 'error' : 'ok' });
        } finally {
            if (version === marketVersion.current) setRefreshing(false);
        }
    }

    async function importWorkbook(event: ChangeEvent<HTMLInputElement>) {
        const input = event.currentTarget;
        const file = input.files?.[0];
        if (!file) return;

        // A newer selection or clearing the portfolio supersedes this asynchronous read.
        const version = ++importVersion.current;
        input.value = '';
        setImportStatus({ message: 'Reading workbook…' });
        try {
            const { holdings, skipped } = await readHoldings(await file.arrayBuffer());
            if (version !== importVersion.current) return;

            const importedRows = holdings.map(classify);
            let importedSource = file.name + ' — imported ' + new Date().toLocaleString();
            if (skipped.length) importedSource += ' · Sheets without expected headers excluded: ' + skipped.join(', ');

            const upload = uploadButton.current;
            if (upload && document.activeElement === upload) focusAfterPortfolioChange.current = 'cash';
            setPortfolio(previous => ({ ...previous, rows: importedRows, source: importedSource }));

            const holdingLabel = importedRows.length === 1 ? 'holding' : 'holdings';
            setImportStatus({
                message: `Imported ${importedRows.length} ${holdingLabel}. Review classifications and refresh market assumptions.`,
                type: 'ok'
            });
        } catch (error) {
            if (version !== importVersion.current) return;

            const detail = error instanceof Error ? error.message : String(error);
            const retained = hasPortfolio ? ' Previous portfolio retained.' : '';
            setImportStatus({ message: 'Could not import the workbook. ' + detail + retained, type: 'error' });
        }
    }

    const openFilePicker = () => fileInput.current?.click();

    return (
        <main>
            <header>
                <div>
                    <div className="eyebrow">Personal investing tool</div>
                    <h1>Portfolio Rebalancer</h1>
                    <p>Monthly contributions · Buy-only optimization</p>
                </div>
                {hasPortfolio && (
                    <button id="replace" className="primary" type="button" onClick={openFilePicker}>
                        Upload updated XLSX
                    </button>
                )}
            </header>
            <input id="file" type="file" accept=".xlsx" hidden ref={fileInput} onChange={importWorkbook} />
            {!hasPortfolio && (
                <section id="setup" className="panel setup" aria-labelledby="setup-title">
                    <h2 id="setup-title">Import your portfolio</h2>
                    <p>Update your holdings in Excel, then upload the XLSX file to generate your portfolio overview and
                        purchase plan.</p>
                    <p>Include at least one holding under the <strong>ATIVO</strong> and <strong>PATRIMÔNIO ATUAL</strong>
                        {' '}column headers.</p>
                    <button id="upload" className="primary" type="button" onClick={openFilePicker} ref={uploadButton}>
                        Upload XLSX
                    </button>
                </section>
            )}
            <Status id="importStatus" className="import-status" status={importStatus} />

            {hasPortfolio && (
                <section id="inputs" className="panel">
                    <div className="eyebrow">01 · Inputs</div>
                    <h2>Portfolio &amp; market data</h2>
                    <p id="source">{source}</p>
                    <div className="grid">
                        {inputFields.map(({ id, label, min, step }) => (
                            <div key={id}>
                                <label htmlFor={id}>{label}</label>
                                <input
                                    id={id}
                                    type="number"
                                    min={min}
                                    step={step}
                                    ref={id === 'cash' ? cashInput : undefined}
                                    value={inputs[id]}
                                    onChange={event => changeInput(id, event.currentTarget.value)}
                                />
                            </div>
                        ))}
                    </div>
                    <div className="actions">
                        <button id="refresh" className="primary" type="button" disabled={refreshing} onClick={refreshMarket}>
                            Refresh market data
                        </button>
                        <button id="clear" type="button" onClick={clearPortfolio}>Clear portfolio</button>
                        <span id="marketSource" className="small">{marketSource}</span>
                    </div>
                    <Status id="status" status={marketStatus} />
                    {issues.length > 0 && <div id="problem" className="warn">{issues.join(' ')}</div>}
                    <HoldingsReview rows={rows} onChange={changeHolding} />
                </section>
            )}

            {plan && <PlanResults plan={plan} />}

            {hasPortfolio && (
                <p id="method" className="footer">Method: minimize squared percentage-point deviations across the five asset
                    classes, then minimize the BTC/ETH ratio deviation within the crypto contribution. No sales. Prices are
                    from your uploaded export; FX and market caps are editable. No brokerage fees or taxes are included.
                    The app does not upload your spreadsheet. Market refresh sends only public-data requests to CoinGecko
                    and Frankfurter. Purchases are amounts, not executed trades.</p>
            )}
        </main>
    );
}
