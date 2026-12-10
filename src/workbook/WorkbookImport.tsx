import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent, DragEvent as ReactDragEvent, Ref } from 'react';

interface WorkbookImportProps {
    hasPortfolio: boolean;
    uploadButtonRef: Ref<HTMLButtonElement>;
    onImport: (files: FileList) => Promise<void>;
}

export function WorkbookImport({ hasPortfolio, uploadButtonRef, onImport }: WorkbookImportProps) {
    const fileInput = useRef<HTMLInputElement>(null);
    const [draggingWorkbook, setDraggingWorkbook] = useState(false);
    const dragDepth = useRef(0);

    useEffect(() => {
        if (hasPortfolio) return;

        function preventFileNavigation(event: DragEvent) {
            if (event.dataTransfer?.types.includes('Files')) event.preventDefault();
        }

        window.addEventListener('dragover', preventFileNavigation);
        window.addEventListener('drop', preventFileNavigation);
        return () => {
            window.removeEventListener('dragover', preventFileNavigation);
            window.removeEventListener('drop', preventFileNavigation);
        };
    }, [hasPortfolio]);

    function selectWorkbook(event: ChangeEvent<HTMLInputElement>) {
        const input = event.currentTarget;
        if (input.files?.length) void onImport(input.files);
        input.value = '';
    }

    function enterDropzone(event: ReactDragEvent<HTMLDivElement>) {
        if (!event.dataTransfer.types.includes('Files')) return;

        event.preventDefault();
        dragDepth.current++;
        setDraggingWorkbook(true);
    }

    function leaveDropzone() {
        if (dragDepth.current === 0) return;

        dragDepth.current--;
        if (dragDepth.current === 0) setDraggingWorkbook(false);
    }

    function allowWorkbookDrop(event: ReactDragEvent<HTMLDivElement>) {
        if (!event.dataTransfer.types.includes('Files')) return;

        event.preventDefault();
        event.dataTransfer.dropEffect = 'copy';
    }

    function dropWorkbook(event: ReactDragEvent<HTMLDivElement>) {
        const { dataTransfer } = event;
        if (!dataTransfer.types.includes('Files')) return;

        event.preventDefault();
        dragDepth.current = 0;
        setDraggingWorkbook(false);
        void onImport(dataTransfer.files);
    }

    const openFilePicker = () => fileInput.current?.click();

    return (
        <>
            <header>
                {hasPortfolio ? (
                    <>
                        <div>
                            <div className="eyebrow">Personal investing tool</div>
                            <h1>Portfolio Rebalancer</h1>
                            <p>Monthly contributions · Buy-only optimization</p>
                        </div>
                        <button id="replace" className="primary" type="button" onClick={openFilePicker}>
                            Upload updated XLSX
                        </button>
                    </>
                ) : (
                    <div className="setup-brand">
                        <span className="setup-brand-mark" aria-hidden="true"><span /></span>
                        <h1>Portfolio Rebalancer</h1>
                    </div>
                )}
            </header>
            <input id="file" type="file" accept=".xlsx" hidden ref={fileInput} onChange={selectWorkbook} />
            {!hasPortfolio && (
                <section id="setup" className="panel setup" aria-labelledby="setup-title">
                    <div className="setup-intro">
                        <h2 id="setup-title">Import your portfolio</h2>
                        <p>Add your holdings to see your allocation and build a monthly purchase plan. Market data refreshes automatically.</p>
                    </div>
                    <div
                        className={draggingWorkbook ? 'workbook-dropzone is-dragging' : 'workbook-dropzone'}
                        onDragEnter={enterDropzone}
                        onDragOver={allowWorkbookDrop}
                        onDragLeave={leaveDropzone}
                        onDrop={dropWorkbook}
                    >
                        <span className="workbook-icon" aria-hidden="true" />
                        <p className="workbook-dropzone-title">
                            {draggingWorkbook ? 'Release to import your workbook' : 'Drop your Excel workbook here'}
                        </p>
                        <button
                            id="upload"
                            className="primary"
                            type="button"
                            aria-describedby="workbook-format workbook-requirements"
                            onClick={openFilePicker}
                            ref={uploadButtonRef}
                        >
                            Choose workbook
                        </button>
                        <p id="workbook-format" className="workbook-format">Excel workbook (.xlsx)</p>
                    </div>
                    <div id="workbook-requirements" className="workbook-requirements">
                        <div>
                            <strong>Required columns</strong>
                            <p>Include at least one holding.</p>
                        </div>
                        <div className="workbook-columns">
                            <code>ATIVO</code>
                            <code>PATRIMÔNIO ATUAL</code>
                        </div>
                    </div>
                </section>
            )}
        </>
    );
}
