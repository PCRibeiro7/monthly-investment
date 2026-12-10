'use strict';

const workbook = (() => {
    const DIRECTORY_END_SIGNATURE = 0x06054b50;
    const DIRECTORY_ENTRY_SIGNATURE = 0x02014b50;
    const WORKBOOK_RELATIONSHIPS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

    // An XLSX is an Open XML ZIP archive. Decompress only the parts we read.
    function findDirectoryEnd(view) {
        const firstOffset = view.byteLength - 22;
        const lastOffset = Math.max(0, firstOffset - 65535);
        for (let offset = firstOffset; offset >= lastOffset; offset--) {
            if (view.getUint32(offset, true) === DIRECTORY_END_SIGNATURE) return offset;
        }
        throw Error('Not a valid XLSX ZIP archive.');
    }

    function openZip(buffer) {
        const view = new DataView(buffer);
        const bytes = new Uint8Array(buffer);
        const decoder = new TextDecoder();
        const directoryEnd = findDirectoryEnd(view);
        const entryCount = view.getUint16(directoryEnd + 10, true);
        let offset = view.getUint32(directoryEnd + 16, true);
        const entries = new Map();

        for (let index = 0; index < entryCount; index++) {
            if (view.getUint32(offset, true) !== DIRECTORY_ENTRY_SIGNATURE) {
                throw Error('Invalid ZIP directory.');
            }
            const method = view.getUint16(offset + 10, true);
            const size = view.getUint32(offset + 20, true);
            const nameLength = view.getUint16(offset + 28, true);
            const extraLength = view.getUint16(offset + 30, true);
            const commentLength = view.getUint16(offset + 32, true);
            const localOffset = view.getUint32(offset + 42, true);
            const nameStart = offset + 46;
            const name = decoder.decode(bytes.subarray(nameStart, nameStart + nameLength));
            entries.set(name, { method, size, localOffset });
            offset = nameStart + nameLength + extraLength + commentLength;
        }

        return async function readEntry(name) {
            const entry = entries.get(name);
            if (!entry) return null;

            const { localOffset, size, method } = entry;
            const nameLength = view.getUint16(localOffset + 26, true);
            const extraLength = view.getUint16(localOffset + 28, true);
            const start = localOffset + 30 + nameLength + extraLength;
            const content = bytes.subarray(start, start + size);
            if (method === 0) return decoder.decode(content);
            if (method !== 8) throw Error('Unsupported ZIP compression.');
            const stream = new Blob([content]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
            return new Response(stream).text();
        };
    }

    function parseXml(content) {
        if (!content) throw Error('Missing spreadsheet XML.');
        const document = new DOMParser().parseFromString(content, 'application/xml');
        if (document.querySelector('parsererror')) throw Error('Invalid spreadsheet XML.');
        return document;
    }

    function elements(root, name) {
        return Array.from(root.getElementsByTagNameNS('*', name));
    }

    function elementText(root, name) {
        return elements(root, name).map(element => element.textContent).join('');
    }

    function resolvePath(base, target) {
        if (target.startsWith('/')) return target.slice(1);
        const parts = (base + '/' + target).split('/');
        const resolved = [];
        for (const part of parts) {
            if (part === '..') resolved.pop();
            else if (part !== '.') resolved.push(part);
        }
        return resolved.join('/');
    }

    function readCell(cell, sharedStrings) {
        const type = cell.getAttribute('t');
        if (type === 'inlineStr') return elementText(cell, 't');
        const value = elementText(cell, 'v');
        return type === 's' ? sharedStrings[Number(value)] : value;
    }

    function readRows(sheet, sharedStrings) {
        return elements(sheet, 'row').map(row => {
            const record = {};
            for (const cell of elements(row, 'c')) {
                const column = (cell.getAttribute('r') || '').replace(/\d/g, '');
                record[column] = readCell(cell, sharedStrings);
            }
            return record;
        });
    }

    function findColumns(rows) {
        for (const [index, row] of rows.entries()) {
            const headers = Object.entries(row).map(([column, value]) => [column, portfolio.normalizeLabel(value)]);
            const ticker = headers.find(([, label]) => label === 'ativo');
            const value = headers.find(([, label]) => label === 'patrimonio atual');
            if (ticker && value) {
                return { firstDataRow: index + 1, tickerColumn: ticker[0], valueColumn: value[0] };
            }
        }
        return null;
    }

    function readHoldingRows(rows, { firstDataRow, tickerColumn, valueColumn }, sheet) {
        const holdings = [];
        for (const row of rows.slice(firstDataRow)) {
            const ticker = String(row[tickerColumn] || '').trim();
            const rawValue = row[valueColumn];
            if (!ticker || rawValue === undefined || rawValue === '') continue;
            if (['total', 'subtotal'].includes(portfolio.normalizeLabel(ticker))) continue;

            const value = Number(rawValue);
            if (!Number.isFinite(value) || value < 0) {
                throw Error(`Invalid value for ${ticker} in ${sheet}.`);
            }
            holdings.push({ ticker, sheet, value });
        }
        return holdings;
    }

    async function readHoldings(buffer) {
        const readEntry = openZip(buffer);
        const sheets = parseXml(await readEntry('xl/workbook.xml'));
        const relationships = parseXml(await readEntry('xl/_rels/workbook.xml.rels'));
        const paths = new Map(elements(relationships, 'Relationship').map(relationship => [
            relationship.getAttribute('Id'),
            resolvePath('xl', relationship.getAttribute('Target'))
        ]));
        const sharedStringsXml = await readEntry('xl/sharedStrings.xml');
        const sharedStrings = sharedStringsXml
            ? elements(parseXml(sharedStringsXml), 'si').map(item => elementText(item, 't'))
            : [];

        const holdings = [];
        const skipped = [];
        for (const sheet of elements(sheets, 'sheet')) {
            const name = sheet.getAttribute('name');
            const relationshipId = sheet.getAttributeNS(WORKBOOK_RELATIONSHIPS, 'id') || sheet.getAttribute('r:id');
            const path = paths.get(relationshipId);
            if (!path) throw Error('Missing worksheet: ' + name);

            const rows = readRows(parseXml(await readEntry(path)), sharedStrings);
            const columns = findColumns(rows);
            if (columns) {
                for (const holding of readHoldingRows(rows, columns, name)) {
                    holdings.push(holding);
                }
            } else {
                skipped.push(name);
            }
        }

        if (!holdings.length) throw Error('No portfolio holdings found. Expected ATIVO and PATRIMÔNIO ATUAL columns.');
        return { holdings, skipped };
    }

    return { readHoldings };
})();
