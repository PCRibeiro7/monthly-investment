import { useEffect, useRef } from 'react';
import { PlanResults } from './portfolio/PlanResults';
import { calculatePlan } from './portfolio/calculatePlan';
import { PortfolioEditor } from './portfolio/PortfolioEditor';
import { AppHeader } from './components/AppHeader';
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
        updateTargets,
        updateHolding,
        importWorkbook,
        refreshMarket,
        clearPortfolio
    } = usePortfolio(focusContributionAfterImport);
    const { rows, inputs, targets } = portfolio;
    const { issues, plan } = hasPortfolio && !refreshing ? calculatePlan(rows, inputs, targets) : { issues: [], plan: null };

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
        <div className={hasPortfolio ? 'plan-screen' : 'import-screen'}>
            <AppHeader targets={targets} />
            <main>
                <WorkbookImport
                    source={hasPortfolio ? portfolio.source : null}
                    uploadButtonRef={uploadButton}
                    onImport={importWorkbook}
                    onClear={handleClearPortfolio}
                    status={importStatus}
                />
                {hasPortfolio && (
                    <>
                        <Status id="importStatus" className="import-status" status={importStatus} />
                        <PortfolioEditor
                            portfolio={portfolio}
                            plan={plan}
                            issues={issues}
                            cashInputRef={cashInput}
                            marketData={marketData}
                            refreshing={refreshing}
                            onInputChange={updateInput}
                            onHoldingChange={updateHolding}
                            onMarketRefresh={refreshMarket}
                        />
                        {plan && <PlanResults plan={plan} targets={targets} onTargetsChange={updateTargets} />}
                        <footer id="method">
                            <h2>How the plan is calculated</h2>
                            <p>Purchases minimize the sum of squared percentage-point gaps across five asset classes, without selling.
                                The crypto portion then targets the BTC and ETH market-cap ratio. Amounts exclude fees and taxes.</p>
                            <p>Holdings use your workbook values. CoinGecko provides market caps and Frankfurter provides the USD/BRL rate.
                                Your workbook stays in this browser.</p>
                        </footer>
                    </>
                )}
            </main>
        </div>
    );
}
