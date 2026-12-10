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
        marketStatus,
        refreshing,
        updateInput,
        updateHolding,
        importWorkbook,
        refreshMarket,
        clearPortfolio
    } = usePortfolio(focusContributionAfterImport);
    const { rows, inputs } = portfolio;
    const { issues, plan } = hasPortfolio ? calculatePlan(rows, inputs) : { issues: [], plan: null };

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
                    marketStatus={marketStatus}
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
                    from your uploaded export; FX and market caps are editable. No brokerage fees or taxes are included.
                    The app does not upload your spreadsheet. Market refresh sends only public-data requests to CoinGecko
                    and Frankfurter. Purchases are amounts, not executed trades.</p>
            )}
        </main>
    );
}
