import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { ChangeEvent, Ref } from 'react';
import { ChevronDown, Download, FileSpreadsheet, LockKeyhole, Table2, Trash2, Upload } from 'lucide-react';
import workbook from '../assets/workbook.svg';
import { Status } from '../components/Status';
import type { StatusMessage } from '../components/Status';

interface WorkbookImportProps {
    source: string | null;
    uploadButtonRef: Ref<HTMLButtonElement>;
    onImport: (files: FileList) => Promise<void>;
    onClear: () => void;
    status: StatusMessage | null;
}

export function WorkbookImport({ source, uploadButtonRef, onImport, onClear, status }: WorkbookImportProps) {
    const fileInput = useRef<HTMLInputElement>(null);
    const importZone = useRef<HTMLDivElement>(null);
    const clearDialog = useRef<HTMLDialogElement>(null);
    const hasPortfolio = source !== null;
    const [draggingWorkbook, setDraggingWorkbook] = useState(false);
    const [showFormat, setShowFormat] = useState(false);

    const importDroppedWorkbook = useEffectEvent((files: FileList) => {
        if (hasPortfolio) window.scrollTo({ top: 0 });
        void onImport(files);
    });

    useEffect(() => {
        const controller = new AbortController();
        const { signal } = controller;
        let dragDepth = 0;

        function isDropTarget(event: DragEvent) {
            if (document.querySelector('dialog[open]')) return false;
            return !importZone.current || (event.target instanceof Node && importZone.current.contains(event.target));
        }

        function enterDropzone(event: DragEvent) {
            if (!event.dataTransfer?.types.includes('Files') || !isDropTarget(event)) return;
            event.preventDefault();
            dragDepth++;
            if (dragDepth > 1) return;
            setDraggingWorkbook(true);
            // An external drag can be canceled without a final dragleave or dragend.
            window.addEventListener('pointermove', resetDrag, { once: true, signal });
        }

        function leaveDropzone(event: DragEvent) {
            if (!dragDepth || !isDropTarget(event)) return;
            dragDepth--;
            if (!dragDepth) setDraggingWorkbook(false);
        }

        function resetDrag() {
            dragDepth = 0;
            setDraggingWorkbook(false);
        }

        function allowWorkbookDrop(event: DragEvent) {
            if (!event.dataTransfer?.types.includes('Files')) return;
            event.preventDefault();
            event.dataTransfer.dropEffect = isDropTarget(event) ? 'copy' : 'none';
        }

        function dropWorkbook(event: DragEvent) {
            if (!event.dataTransfer?.types.includes('Files')) return;
            event.preventDefault();
            resetDrag();
            if (isDropTarget(event)) importDroppedWorkbook(event.dataTransfer.files);
        }

        window.addEventListener('dragenter', enterDropzone, { signal });
        window.addEventListener('dragleave', leaveDropzone, { signal });
        window.addEventListener('dragover', allowWorkbookDrop, { signal });
        window.addEventListener('dragend', resetDrag, { signal });
        window.addEventListener('drop', dropWorkbook, { signal });
        return () => controller.abort();
    }, []);

    function selectWorkbook(event: ChangeEvent<HTMLInputElement>) {
        const input = event.currentTarget;
        if (input.files?.length) void onImport(input.files);
        input.value = '';
    }

    const openFilePicker = () => fileInput.current?.click();

    return (
        <>
            <input id="file" type="file" accept=".xlsx" hidden ref={fileInput} onChange={selectWorkbook} />
            {hasPortfolio ? (
                <div className="plan-heading">
                    <div>
                        <h1>Monthly plan</h1>
                        <p id="source"><FileSpreadsheet size={16} />{source || 'Saved portfolio'}</p>
                    </div>
                    <div className="actions">
                        <button id="replace" type="button" onClick={openFilePicker}
                            title="Choose a workbook or drop an .xlsx file anywhere on the plan">
                            <Upload size={16} /> Replace workbook
                        </button>
                        <button id="clear" className="icon-button" type="button" aria-label="Clear portfolio" title="Clear portfolio"
                            aria-haspopup="dialog" onClick={() => clearDialog.current?.showModal()}>
                            <Trash2 size={17} />
                        </button>
                    </div>
                    {draggingWorkbook && (
                        <div className="replace-overlay" role="status">
                            <div className="panel">
                                <div className="workbook-dropzone is-dragging">
                                    <img src={workbook} width="122" height="94" alt="" draggable="false" />
                                    <h2>Drop to replace your workbook</h2>
                                    <p>Drop one .xlsx file. Your monthly contribution stays the same.</p>
                                </div>
                            </div>
                        </div>
                    )}
                    <dialog ref={clearDialog} aria-labelledby="clear-title" aria-describedby="clear-info">
                        <h2 id="clear-title">Clear this portfolio?</h2>
                        <p id="clear-info">This removes the holdings, custom targets and settings saved in this browser. Your original Excel file stays unchanged.</p>
                        <div className="actions">
                            <button type="button" onClick={() => clearDialog.current?.close()}>Cancel</button>
                            <button type="button" className="danger" onClick={onClear}>Clear portfolio</button>
                        </div>
                    </dialog>
                </div>
            ) : (
                <section id="setup" aria-labelledby="setup-title">
                    <h1 id="setup-title">Import your portfolio</h1>
                    <p className="intro">Turn your current holdings into a monthly purchase plan.</p>
                    <div className="panel import-panel">
                        <div
                            ref={importZone}
                            className={draggingWorkbook ? 'workbook-dropzone is-dragging' : 'workbook-dropzone'}
                        >
                            <img src={workbook} width="122" height="94" alt="" draggable="false" />
                            <h2>{draggingWorkbook ? 'Release to import your workbook' : 'Drop your Excel workbook here'}</h2>
                            <p id="workbook-format">Supports .xlsx files</p>
                            <button
                                id="upload"
                                className="primary"
                                type="button"
                                aria-describedby="workbook-format workbook-requirements"
                                onClick={openFilePicker}
                                ref={uploadButtonRef}
                            >
                                <Upload size={18} /> Choose workbook
                            </button>
                        </div>
                        <Status id="importStatus" className="import-status" status={status} />
                        <div className="workbook-tools">
                            <button type="button" className="text-button" aria-expanded={showFormat}
                                aria-controls="workbook-requirements" onClick={() => setShowFormat(!showFormat)}>
                                <Table2 size={17} /> Workbook format <ChevronDown size={15} className="chevron" />
                            </button>
                            <a download href={import.meta.env.BASE_URL + 'portfolio-template.xlsx'}>
                                <Download size={16} /> Download template
                            </a>
                        </div>
                        <div id="workbook-requirements" hidden={!showFormat}>
                            <p>Use these two column names and add at least one holding. Enter the total value of each holding as a number.</p>
                            <table aria-label="Example workbook">
                                <thead><tr><th>ATIVO</th><th>PATRIMÔNIO ATUAL</th></tr></thead>
                                <tbody><tr><td>BRAX11</td><td>2.500,00</td></tr></tbody>
                            </table>
                        </div>
                    </div>
                    <p className="setup-privacy"><LockKeyhole size={15} /> Your workbook stays in this browser.</p>
                </section>
            )}
        </>
    );
}
