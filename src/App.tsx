import { useEffect, useRef } from 'react';
import { PlanResults } from './portfolio/PlanResults';
import { calculatePlan } from './portfolio/calculatePlan';
import { PortfolioEditor } from './portfolio/PortfolioEditor';
import { Status } from './components/Status';
import { usePortfolio } from './portfolio/usePortfolio';
import { WorkbookImport } from './workbook/WorkbookImport';

export function App() {
    const uploadButton = useRef<HTMLButtonElement>(null);
    const cashInput = useRef<HTMLInputElement>(null);
    const focusAfterPortfolioChange = useRef<'upload' | 'cash' | null>(null);

    const {
        portfolio,
        hasPortfolio,
        importStatus,
        marketData,
        refreshing,
        updateInput,
        updateHolding,
        importWorkbook,
        refreshMarket,
        clearPortfolio
    } = usePortfolio(focusContributionAfterImport);
    const { rows, inputs } = portfolio;
    const { issues, plan } = hasPortfolio && !refreshing ? calculatePlan(rows, inputs) : { issues: [], plan: null };

    useEffect(() => {
        if (focusAfterPortfolioChange.current === 'cash') cashInput.current?.focus();
        if (focusAfterPortfolioChange.current === 'upload') uploadButton.current?.focus();
        focusAfterPortfolioChange.current = null;
    }, [hasPortfolio]);

    function focusContributionAfterImport() {
        const upload = uploadButton.current;
        if (upload && document.activeElement === upload) focusAfterPortfolioChange.current = 'cash';
    }

    function handleClearPortfolio() {
        focusAfterPortfolioChange.current = 'upload';
        clearPortfolio();
    }

    return (
        <main className={hasPortfolio ? undefined : 'import-screen'}>
            <WorkbookImport hasPortfolio={hasPortfolio} uploadButtonRef={uploadButton} onImport={importWorkbook} />
            <Status id="importStatus" className="import-status" status={importStatus} />
            {!hasPortfolio && <p className="setup-privacy">Your workbook is read locally in this browser.</p>}

            {hasPortfolio && (
                <PortfolioEditor
                    portfolio={portfolio}
                    issues={issues}
                    cashInputRef={cashInput}
                    marketData={marketData}
                    refreshing={refreshing}
                    onInputChange={updateInput}
                    onHoldingChange={updateHolding}
                    onMarketRefresh={refreshMarket}
                    onClear={handleClearPortfolio}
                />
            )}

            {plan && <PlanResults plan={plan} />}

            {hasPortfolio && (
                <p id="method" className="footer">Method: minimize squared percentage-point deviations across the five asset
                    classes, then minimize the BTC/ETH ratio deviation within the crypto contribution. No sales. Prices are
                    from your uploaded export. The app refreshes crypto market caps from CoinGecko and the USD/BRL
                    exchange rate from Frankfurter using public data. Your workbook stays in your browser. The plan
                    shows purchase amounts before fees and taxes.</p>
            )}
        </main>
    );
}
