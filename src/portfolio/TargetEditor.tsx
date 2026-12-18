import { useRef, useState } from 'react';
import { Check, Pencil, RotateCcw } from 'lucide-react';
import { categories } from './holdings';
import { defaultTargets, isTargetPercentage, targetTotal } from './targets';
import type { TargetAllocation } from './targets';

function targetFields(targets: TargetAllocation) {
    return Object.fromEntries(categories.map(({ id }) => [id, String(targets[id])]));
}

function parsePercentage(text: string) {
    const value = text.trim().replace(',', '.');
    return /^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(value) ? Number(value) : NaN;
}

export function TargetEditor({ targets, onSave }: {
    targets: TargetAllocation;
    onSave: (targets: TargetAllocation) => void;
}) {
    const dialog = useRef<HTMLDialogElement>(null);
    const [fields, setFields] = useState(() => targetFields(targets));
    const draft = { ...targets };
    for (const { id } of categories) draft[id] = parsePercentage(fields[id]);

    const total = targetTotal(draft);
    const valid = total === 100;

    function openEditor() {
        setFields(targetFields(targets));
        dialog.current?.showModal();
    }

    return (
        <>
            <button type="button" className="text-button edit-targets" aria-haspopup="dialog" onClick={openEditor}>
                <Pencil size={14} /> Edit targets
            </button>
            <dialog className="target-editor" ref={dialog} aria-labelledby="target-title" aria-describedby="target-hint">
                <form onSubmit={event => {
                    event.preventDefault();
                    if (!valid) return;
                    onSave(draft);
                    dialog.current?.close();
                }}>
                    <h2 id="target-title">Target allocation</h2>
                    <p id="target-hint">Set percentages that add up to 100%. These targets stay in use when you replace your workbook.</p>
                    <div className="target-fields">
                        {categories.map(({ id, label, color }) => (
                            <div key={id}>
                                <label htmlFor={`target-${id}`}>
                                    <span className="dot" style={{ background: color }} />{label}
                                </label>
                                <div className="percent-field">
                                    <input
                                        id={`target-${id}`}
                                        inputMode="decimal"
                                        value={fields[id]}
                                        aria-invalid={!isTargetPercentage(draft[id])}
                                        aria-describedby="target-total"
                                        onFocus={event => event.currentTarget.select()}
                                        onChange={event => setFields({ ...fields, [id]: event.currentTarget.value })}
                                    />
                                    <span aria-hidden="true">%</span>
                                </div>
                            </div>
                        ))}
                    </div>
                    <div id="target-total" role="status" className={valid ? 'balanced' : undefined}>
                        {total === null ? 'Enter 0 to 100 with up to two decimal places.' : (
                            <>
                                <span>
                                    Total
                                    {!valid && ` · ${Number(Math.abs(100 - total).toFixed(2))}% ${total < 100 ? 'remaining' : 'over'}`}
                                </span>
                                <strong>{valid && <Check size={17} />}{total}%</strong>
                            </>
                        )}
                    </div>
                    <div className="actions">
                        <button type="button" className="text-button" onClick={() => setFields(targetFields(defaultTargets))}>
                            <RotateCcw size={14} /> Restore defaults
                        </button>
                        <button type="button" onClick={() => dialog.current?.close()}>Cancel</button>
                        <button type="submit" className="primary" disabled={!valid}>Save targets</button>
                    </div>
                </form>
            </dialog>
        </>
    );
}
