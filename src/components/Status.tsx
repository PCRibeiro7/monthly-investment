export type StatusMessage = { message: string; type?: 'ok' | 'error' };

export function Status({ id, status, className = '' }: {
    id: string;
    status: StatusMessage | null;
    className?: string;
}) {
    return (
        <span id={id} className={`status small ${className} ${status?.type ?? ''}`} role="status">
            {status?.message}
        </span>
    );
}
