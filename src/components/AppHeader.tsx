import { useRef } from 'react';
import { ChevronDown, CircleHelp, LockKeyhole, X } from 'lucide-react';
import mark from '../assets/mark.svg';
import { categories } from '../portfolio/holdings';
import type { TargetAllocation } from '../portfolio/targets';

export function AppHeader({ targets }: { targets: TargetAllocation }) {
    const guide = useRef<HTMLDialogElement>(null);

    return (
        <header className="app-header">
            <div className="brand">
                <img src={mark} width="40" height="40" alt="" />
                Portfolio Rebalancer
            </div>
            <button className="help-button" type="button" aria-haspopup="dialog" onClick={() => guide.current?.showModal()}>
                <CircleHelp size={18} /> How it works
            </button>
            <dialog ref={guide} aria-labelledby="guide-title">
                <div className="section-heading">
                    <h2 id="guide-title">How it works</h2>
                    <button className="icon-button" type="button" aria-label="Close guide" onClick={() => guide.current?.close()}>
                        <X size={20} />
                    </button>
                </div>
                <ol className="guide">
                    <li>
                        <h3>Import an Excel workbook</h3>
                        <p>Include a ticker in <b>ATIVO</b> and its total value in <b>PATRIMÔNIO ATUAL</b>. Each sheet with both columns is included.</p>
                    </li>
                    <li>
                        <h3>Review your holdings</h3>
                        <p>Check each currency and category. Sheets named Stocks or ETF Exterior default to USD. Other sheets default to BRL.</p>
                    </li>
                    <li>
                        <h3>Set your monthly contribution</h3>
                        <p>Enter an amount in reais to see how to move closer to the target allocation without selling. You can export purchases as a CSV. No trades are placed.</p>
                    </li>
                </ol>
                <details className="targets">
                    <summary>Target allocation <ChevronDown className="chevron" size={17} /></summary>
                    <dl>
                        {categories.map(category => (
                            <div key={category.id}>
                                <dt><span className="dot" style={{ background: category.color }} />{category.label}</dt>
                                <dd>{targets[category.id]}%</dd>
                            </div>
                        ))}
                    </dl>
                    <p>To change these percentages, select <b>Edit targets</b> in Portfolio allocation on your monthly plan.</p>
                </details>
                <p className="privacy-note"><LockKeyhole size={17} />Holdings and settings are saved in this browser. You can remove them with Clear portfolio.</p>
            </dialog>
        </header>
    );
}
