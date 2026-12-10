export type StatusMessage = { message: string; type?: 'ok' | 'error' };

export function Status({ id, status, className = '' }: {
    id: string;
    status: StatusMessage | null;
    className?: string;
}) {
    return (
        <div id={id} className={`status small ${className} ${status?.type ?? ''}`} role="status">
            {status?.message}
        </div>
    );
}
