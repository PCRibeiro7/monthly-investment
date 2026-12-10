import { normalizeLabel } from '../portfolio/holdings';
import type { HoldingInput } from '../portfolio/holdings';
import { openZip } from './zip';

type WorksheetRow = Record<string, string | undefined>;

interface HoldingColumns {
    firstDataRow: number;
    tickerColumn: string;
    valueColumn: string;
}

const WORKBOOK_RELATIONSHIPS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

function parseXml(content: string | null) {
    if (!content) throw Error('Missing spreadsheet XML.');
    const xml = new DOMParser().parseFromString(content, 'application/xml');
    if (xml.querySelector('parsererror')) throw Error('Invalid spreadsheet XML.');
    return xml;
}

function elements(root: Document | Element, name: string) {
    return Array.from(root.getElementsByTagNameNS('*', name));
}

function elementText(root: Element, name: string) {
    return elements(root, name).map(element => element.textContent).join('');
}

function resolvePath(base: string, target: string) {
    if (target.startsWith('/')) return target.slice(1);
    const parts = (base + '/' + target).split('/');
    const resolved = [];
    for (const part of parts) {
        if (part === '..') resolved.pop();
        else if (part !== '.') resolved.push(part);
    }
    return resolved.join('/');
}

function readCell(cell: Element, sharedStrings: string[]): string | undefined {
    const type = cell.getAttribute('t');
    if (type === 'inlineStr') return elementText(cell, 't');
    const value = elementText(cell, 'v');
    return type === 's' ? sharedStrings[Number(value)] : value;
}

function readRows(sheet: Document, sharedStrings: string[]) {
    return elements(sheet, 'row').map(row => {
        const record: WorksheetRow = {};
        for (const cell of elements(row, 'c')) {
            const column = (cell.getAttribute('r') || '').replace(/\d/g, '');
            record[column] = readCell(cell, sharedStrings);
        }
        return record;
    });
}

function findColumns(rows: WorksheetRow[]): HoldingColumns | null {
    for (const [index, row] of rows.entries()) {
        const headers = Object.entries(row).map(([column, value]) => [column, normalizeLabel(value)] as const);
        const ticker = headers.find(([, label]) => label === 'ativo');
        const value = headers.find(([, label]) => label === 'patrimonio atual');
        if (ticker && value) {
            return { firstDataRow: index + 1, tickerColumn: ticker[0], valueColumn: value[0] };
        }
    }
    return null;
}

function readHoldingRows(
    rows: WorksheetRow[],
    { firstDataRow, tickerColumn, valueColumn }: HoldingColumns,
    sheet: string
) {
    const holdings: HoldingInput[] = [];
    for (const row of rows.slice(firstDataRow)) {
        const ticker = String(row[tickerColumn] || '').trim();
        const rawValue = row[valueColumn];
        if (!ticker || rawValue === undefined || rawValue === '') continue;
        if (['total', 'subtotal'].includes(normalizeLabel(ticker))) continue;

        const value = Number(rawValue);
        if (!Number.isFinite(value) || value < 0) {
            throw Error(`Invalid value for ${ticker} in ${sheet}.`);
        }
        holdings.push({ ticker, sheet, value });
    }
    return holdings;
}

function readWorksheetPaths(relationships: Document) {
    const paths = new Map<string, string>();
    for (const relationship of elements(relationships, 'Relationship')) {
        const id = relationship.getAttribute('Id');
        const target = relationship.getAttribute('Target');
        if (id && target) paths.set(id, resolvePath('xl', target));
    }
    return paths;
}

export async function readHoldings(buffer: ArrayBuffer) {
    const readEntry = openZip(buffer);
    const workbook = parseXml(await readEntry('xl/workbook.xml'));
    const relationships = parseXml(await readEntry('xl/_rels/workbook.xml.rels'));
    const worksheetPaths = readWorksheetPaths(relationships);
    const sharedStringsXml = await readEntry('xl/sharedStrings.xml');
    const sharedStrings = sharedStringsXml
        ? elements(parseXml(sharedStringsXml), 'si').map(item => elementText(item, 't'))
        : [];

    const holdings: HoldingInput[] = [];
    const skipped: string[] = [];
    for (const sheet of elements(workbook, 'sheet')) {
        const name = sheet.getAttribute('name') ?? '';
        const relationshipId = sheet.getAttributeNS(WORKBOOK_RELATIONSHIPS, 'id') || sheet.getAttribute('r:id');
        const path = relationshipId ? worksheetPaths.get(relationshipId) : undefined;
        if (!path) throw Error('Missing worksheet: ' + name);

        const rows = readRows(parseXml(await readEntry(path)), sharedStrings);
        const columns = findColumns(rows);
        if (!columns) {
            skipped.push(name);
            continue;
        }
        for (const holding of readHoldingRows(rows, columns, name)) {
            holdings.push(holding);
        }
    }

    if (!holdings.length) throw Error('No portfolio holdings found. Expected ATIVO and PATRIMÔNIO ATUAL columns.');
    return { holdings, skipped };
}
