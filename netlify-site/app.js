'use strict';

(() => {
    const { GROUP, categories, classify, exampleHoldings } = portfolio;
    const STORAGE_KEY = 'portfolio-rebalancer-v1';
    const EXAMPLE_SOURCE = 'Fictional example portfolio';
    const byId = id => document.getElementById(id);
    const inputIds = ['cash', 'fx', 'bc', 'ec'];
    const exampleMarketSource = byId('marketSource').textContent;
    const currencies = ['BRL', 'USD'];
    const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
    const equity = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const groupOptions = [
        { id: GROUP.UNMAPPED, label: 'Unmapped' },
        ...categories,
        { id: GROUP.EXCLUDED, label: 'Exclude' }
    ];

    let rows;
    let source;
    let orders = [];
    let importVersion = 0;

    function percent(share) {
        return (share * 100).toFixed(2) + '%';
    }

    function escapeHtml(value) {
        const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
        return String(value).replace(/[&<>"']/g, character => entities[character]);
    }

    function showStatus(message, type = '') {
        const status = byId('status');
        status.textContent = message;
        status.className = 'status small ' + type;
    }

    function setInputs(values) {
        for (const id of inputIds) {
            if (Object.hasOwn(values, id)) byId(id).value = values[id];
        }
    }

    function restoreExample() {
        rows = exampleHoldings.map(classify);
        source = EXAMPLE_SOURCE;
        for (const id of inputIds) {
            const input = byId(id);
            input.value = input.defaultValue;
        }
        byId('marketSource').textContent = exampleMarketSource;
    }

    function readSavedPortfolio() {
        try {
            const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
            if (Array.isArray(saved?.rows) && saved.rows.length) return saved;
        } catch {
            // Storage can be unavailable, or the saved data can be invalid.
        }
        return null;
    }

    function savePortfolio(inputs) {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify({
                rows,
                source,
                ...inputs,
                marketSource: byId('marketSource').textContent
            }));
        } catch {
            // The page still works when storage is unavailable.
        }
    }

    function renderHoldings() {
        byId('source').textContent = source;
        byId('count').textContent = rows.length;
        byId('holdings').innerHTML = rows.map(({ ticker, sheet, value, currency, group }, index) => {
            const title = escapeHtml(ticker);
            const label = escapeHtml(ticker.length > 34 ? ticker.slice(0, 32) + '…' : ticker);
            const selectedGroup = group < 0 ? GROUP.UNMAPPED : group;
            const currencyOptions = currencies.map(option => (
                `<option ${option === currency ? 'selected' : ''}>${option}</option>`
            )).join('');
            const categoryOptions = groupOptions.map(({ id, label }) => (
                `<option value="${id}" ${id === selectedGroup ? 'selected' : ''}>${escapeHtml(label)}</option>`
            )).join('');

            return `
                <tr>
                    <td title="${title}">${label} <span class="small">${escapeHtml(sheet)}</span></td>
                    <td>${equity.format(value)}</td>
                    <td><select aria-label="Currency for ${title}" data-i="${index}" data-kind="currency">${currencyOptions}</select></td>
                    <td><select aria-label="Category for ${title}" data-i="${index}" data-kind="group">${categoryOptions}</select></td>
                </tr>`;
        }).join('');
    }

    function barSegment(share, color, title) {
        const tooltip = title === undefined ? '' : ` title="${escapeHtml(title)}"`;
        return `<div style="width:${share * 100}%;background:${color}"${tooltip}></div>`;
    }

    function renderSummary({ currentTotal, contribution, projectedTotal, bitcoinTarget }) {
        byId('total').textContent = money.format(currentTotal);
        byId('contribution').textContent = money.format(contribution);
        byId('projected').textContent = money.format(projectedTotal);
        byId('ratio').textContent = percent(bitcoinTarget);
    }

    function renderOrders(orders, contribution) {
        const purchases = orders.map(order => ({
            ...order,
            share: contribution ? order.amount / contribution : 0
        }));
        byId('buys').innerHTML = purchases.map(({ asset, amount, color, share }) => `
            <tr>
                <td><span class="dot" style="background:${color}"></span>${asset}</td>
                <td class="${amount > .005 ? 'buy' : ''}">${money.format(amount)}</td>
                <td>${percent(share)}</td>
            </tr>`).join('');
        byId('buyBar').innerHTML = purchases.map(({ share, color, asset }) => barSegment(share, color, asset)).join('');
    }

    function renderCrypto({ coins, currentTotal, projectedTotal, currentShare, projectedShare, gap }) {
        const [bitcoin, ether] = coins;
        const bars = [
            { label: 'Current', share: currentShare, visible: currentTotal > 0 },
            { label: 'Projected', share: projectedShare, visible: projectedTotal > 0 },
            { label: 'Target', share: bitcoin.target, visible: true }
        ];
        byId('cryptoBars').innerHTML = bars.map(({ label, share, visible }) => {
            const summary = visible ? `BTC ${percent(share)} / ETH ${percent(1 - share)}` : 'No holdings';
            return `
                <div class="crypto-label"><span>${label}</span><strong>${summary}</strong></div>
                <div class="bar">
                    ${barSegment(visible ? share : 0, bitcoin.color)}
                    ${barSegment(visible ? 1 - share : 0, ether.color)}
                </div>`;
        }).join('');
        byId('cryptoTable').innerHTML = coins.map(({ asset, value, amount, target }) => `
            <tr>
                <td>${asset}</td>
                <td>${money.format(value)}</td>
                <td>${money.format(value + amount)}</td>
                <td>${percent(target)}</td>
            </tr>`).join('');

        const gapLabel = byId('cryptoGap');
        if (projectedTotal === 0) {
            gapLabel.textContent = 'No projected crypto holdings.';
        } else if (gap) {
            gapLabel.textContent = `Additional ${gap.asset} needed to reach the ratio: ${money.format(gap.amount)} (ignores overall crypto target).`;
        } else {
            gapLabel.textContent = 'Market-cap target achieved.';
        }
    }

    function renderAllocation(allocations, currentTotal, projectedTotal) {
        const shares = allocations.map(allocation => ({
            ...allocation,
            currentShare: currentTotal ? allocation.value / currentTotal : 0,
            projectedShare: (allocation.value + allocation.buy) / projectedTotal
        }));
        byId('allocation').innerHTML = shares.map(({ label, color, value, buy, target, currentShare, projectedShare }) => {
            const gap = (projectedShare - target) * 100;
            return `
                <tr>
                    <td><span class="dot" style="background:${color}"></span>${label}</td>
                    <td>${money.format(value)}</td>
                    <td>${percent(currentShare)}</td>
                    <td>${money.format(buy)}</td>
                    <td><strong>${percent(projectedShare)}</strong></td>
                    <td>${percent(target)}</td>
                    <td>${gap >= 0 ? '+' : ''}${gap.toFixed(2)}</td>
                </tr>`;
        }).join('');

        byId('allocationBars').innerHTML = [
            { label: 'Current', key: 'currentShare' },
            { label: 'Projected', key: 'projectedShare' },
            { label: 'Target', key: 'target' }
        ].map(({ label, key }) => {
            const segments = shares.map(category => (
                barSegment(category[key], category.color, `${category.label}: ${percent(category[key])}`)
            )).join('');
            return `
                <div class="small" style="margin-top:14px">${label}</div>
                <div class="bar">${segments}</div>`;
        }).join('');
    }

    function render() {
        const inputs = Object.fromEntries(inputIds.map(id => [id, byId(id).value]));
        savePortfolio(inputs);
        const { issues, plan } = portfolio.calculate(rows, inputs);

        const problem = byId('problem');
        problem.textContent = issues.join(' ');
        problem.classList.toggle('hidden', !!plan);
        byId('results').classList.toggle('hidden', !plan);
        orders = plan?.orders ?? [];
        if (!plan) return;

        renderSummary(plan);
        renderOrders(orders, plan.contribution);
        renderCrypto(plan.crypto);
        renderAllocation(plan.allocations, plan.currentTotal, plan.projectedTotal);
    }

    function changeHolding(event) {
        const { i, kind } = event.target.dataset;
        if (kind) {
            rows[i][kind] = kind === 'group' ? Number(event.target.value) : event.target.value;
            render();
        }
    }

    function reset() {
        importVersion++;
        restoreExample();
        renderHoldings();
        render();
        showStatus('Example restored.', 'ok');
    }

    function exportPurchases() {
        const lines = orders.map(({ asset, amount }) => `${asset};${amount.toFixed(2).replace('.', ',')}`);
        const csv = ['Asset;Amount (BRL)', ...lines].join('\n');
        const url = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = 'portfolio-purchases.csv';
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    async function refreshMarket(event) {
        const button = event.currentTarget;
        button.disabled = true;
        showStatus('Retrieving public market data…');

        try {
            const { inputs, message, failed } = await market.refresh();
            setInputs(inputs);
            byId('marketSource').textContent = message;
            showStatus(message, failed ? 'error' : 'ok');
            render();
        } finally {
            button.disabled = false;
        }
    }

    async function importWorkbook(event) {
        const input = event.currentTarget;
        const file = input.files[0];
        if (!file) return;

        // A newer selection or reset supersedes this asynchronous read.
        const version = ++importVersion;
        input.value = '';
        showStatus('Reading workbook…');
        try {
            const { holdings, skipped } = await workbook.readHoldings(await file.arrayBuffer());
            if (version !== importVersion) return;

            rows = holdings.map(classify);
            source = file.name + ' — imported ' + new Date().toLocaleString();
            if (skipped.length) source += ' · Sheets without expected headers excluded: ' + skipped.join(', ');
            renderHoldings();
            render();
            showStatus(`Imported ${rows.length} holdings. Review classifications and refresh market assumptions.`, 'ok');
        } catch (error) {
            if (version === importVersion) {
                showStatus('Import failed: ' + error.message + ' Previous portfolio retained.', 'error');
            }
        }
    }

    const saved = readSavedPortfolio();
    if (saved) {
        rows = saved.rows;
        source = saved.source;
        setInputs(saved);
        byId('marketSource').textContent = saved.marketSource || 'Saved market assumptions; refresh before investing.';
    } else {
        restoreExample();
    }

    byId('holdings').addEventListener('change', changeHolding);
    for (const id of inputIds) byId(id).addEventListener('input', render);
    byId('reset').addEventListener('click', reset);
    byId('csv').addEventListener('click', exportPurchases);
    byId('refresh').addEventListener('click', refreshMarket);
    byId('file').addEventListener('change', importWorkbook);
    renderHoldings();
    render();
})();
