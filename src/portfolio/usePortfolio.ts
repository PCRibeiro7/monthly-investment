import { useEffect, useRef, useState } from 'react';
import { classify } from './holdings';
import type { HoldingOverrides } from './holdings';
import { refreshMarketData } from './market';
import type { PortfolioInputs } from './calculatePlan';
import type { StatusMessage } from '../components/Status';
import { clearSavedPortfolio, emptyPortfolio, readPortfolio, savePortfolio } from './storage';
import { readHoldings } from '../workbook/readHoldings';

function getWorkbookFile(files: FileList) {
    if (files.length !== 1) throw Error('Choose one Excel workbook at a time.');
    const file = files[0];
    if (!file.name.toLowerCase().endsWith('.xlsx')) throw Error('Choose an Excel workbook with the .xlsx extension.');
    if (file.size === 0) throw Error('The workbook is empty. Choose a workbook with holdings.');
    return file;
}

export function usePortfolio(onWorkbookImported: () => void) {
    const [portfolio, setPortfolio] = useState(readPortfolio);
    const [importStatus, setImportStatus] = useState<StatusMessage | null>(null);
    const [marketStatus, setMarketStatus] = useState<StatusMessage | null>(null);
    const [refreshing, setRefreshing] = useState(false);

    // Only the latest import or market request can update the portfolio.
    const importVersion = useRef(0);
    const marketVersion = useRef(0);
    const hasPortfolio = portfolio.rows.length > 0;
    const hadPortfolio = useRef(hasPortfolio);

    useEffect(() => {
        if (hasPortfolio) savePortfolio(portfolio);
        else if (hadPortfolio.current) clearSavedPortfolio();
        hadPortfolio.current = hasPortfolio;
    }, [hasPortfolio, portfolio]);

    function updateInput(field: keyof PortfolioInputs, value: string) {
        setPortfolio(previous => ({ ...previous, inputs: { ...previous.inputs, [field]: value } }));
    }

    function updateHolding(index: number, overrides: HoldingOverrides) {
        setPortfolio(previous => ({
            ...previous,
            rows: previous.rows.map((row, rowIndex) => rowIndex === index ? { ...row, ...overrides } : row)
        }));
    }

    function clearPortfolio() {
        importVersion.current++;
        marketVersion.current++;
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
            const { inputs: updates, message, requestFailed } = await refreshMarketData();
            if (version !== marketVersion.current) return;

            setPortfolio(previous => ({
                ...previous,
                inputs: { ...previous.inputs, ...updates },
                marketSource: message
            }));
            setMarketStatus({ message, type: requestFailed ? 'error' : 'ok' });
        } finally {
            if (version === marketVersion.current) setRefreshing(false);
        }
    }

    async function importWorkbook(files: FileList) {
        const version = ++importVersion.current;

        try {
            const file = getWorkbookFile(files);
            setImportStatus({ message: `Reading ${file.name}…` });
            const buffer = await file.arrayBuffer();
            if (version !== importVersion.current) return;

            const { holdings, skipped } = await readHoldings(buffer);
            if (version !== importVersion.current) return;

            const rows = holdings.map(classify);
            let source = `${file.name} — imported ${new Date().toLocaleString()}`;
            if (skipped.length) source += ' · Sheets without expected headers excluded: ' + skipped.join(', ');

            onWorkbookImported();
            setPortfolio(previous => ({ ...previous, rows, source }));

            const holdingLabel = rows.length === 1 ? 'holding' : 'holdings';
            setImportStatus({
                message: `Imported ${rows.length} ${holdingLabel}. Review classifications and refresh market assumptions.`,
                type: 'ok'
            });
        } catch (error) {
            if (version !== importVersion.current) return;

            const detail = error instanceof Error ? error.message : String(error);
            const retained = hasPortfolio ? ' Previous portfolio retained.' : '';
            setImportStatus({ message: 'Could not import the workbook. ' + detail + retained, type: 'error' });
        }
    }

    return {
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
    };
}
