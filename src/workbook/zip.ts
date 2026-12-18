interface ZipEntry {
    compressionMethod: number;
    compressedSize: number;
    localHeaderOffset: number;
}

const DIRECTORY_END_SIGNATURE = 0x06054b50;
const DIRECTORY_ENTRY_SIGNATURE = 0x02014b50;
const DIRECTORY_END_SIZE = 22;
const MAX_COMMENT_LENGTH = 65535;
const DIRECTORY_ENTRY_SIZE = 46;
const LOCAL_HEADER_SIZE = 30;
const STORED = 0;
const DEFLATE = 8;

function findDirectoryEnd(view: DataView) {
    const firstOffset = view.byteLength - DIRECTORY_END_SIZE;
    const lastOffset = Math.max(0, firstOffset - MAX_COMMENT_LENGTH);
    for (let offset = firstOffset; offset >= lastOffset; offset--) {
        if (view.getUint32(offset, true) === DIRECTORY_END_SIGNATURE) return offset;
    }
    throw Error('Open the file in Excel and save a new copy as an .xlsx workbook.');
}

// Decompress entries on demand so only the parts read by the workbook parser are loaded.
export function openZip(buffer: ArrayBuffer) {
    const view = new DataView(buffer);
    const bytes = new Uint8Array(buffer);
    const decoder = new TextDecoder();
    const directoryEnd = findDirectoryEnd(view);
    const entryCount = view.getUint16(directoryEnd + 10, true);
    let offset = view.getUint32(directoryEnd + 16, true);
    const entries = new Map<string, ZipEntry>();

    for (let index = 0; index < entryCount; index++) {
        if (view.getUint32(offset, true) !== DIRECTORY_ENTRY_SIGNATURE) {
            throw Error('Invalid ZIP directory.');
        }
        const compressionMethod = view.getUint16(offset + 10, true);
        const compressedSize = view.getUint32(offset + 20, true);
        const nameLength = view.getUint16(offset + 28, true);
        const extraLength = view.getUint16(offset + 30, true);
        const commentLength = view.getUint16(offset + 32, true);
        const localHeaderOffset = view.getUint32(offset + 42, true);
        const nameStart = offset + DIRECTORY_ENTRY_SIZE;
        const name = decoder.decode(bytes.subarray(nameStart, nameStart + nameLength));
        entries.set(name, { compressionMethod, compressedSize, localHeaderOffset });
        offset = nameStart + nameLength + extraLength + commentLength;
    }

    return async function readEntry(name: string) {
        const entry = entries.get(name);
        if (!entry) return null;

        const { localHeaderOffset, compressedSize, compressionMethod } = entry;
        const nameLength = view.getUint16(localHeaderOffset + 26, true);
        const extraLength = view.getUint16(localHeaderOffset + 28, true);
        const start = localHeaderOffset + LOCAL_HEADER_SIZE + nameLength + extraLength;
        const content = bytes.subarray(start, start + compressedSize);
        if (compressionMethod === STORED) return decoder.decode(content);
        if (compressionMethod !== DEFLATE) throw Error('Unsupported ZIP compression.');
        const stream = new Blob([content]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
        return new Response(stream).text();
    };
}
