// Tek renkli, dolgulu ikonlar (fill: currentColor).
const PATHS = {
    menu: 'M3 13h18c.55 0 1-.45 1-1s-.45-1-1-1H3c-.55 0-1 .45-1 1s.45 1 1 1zM3 7h18c.55 0 1-.45 1-1s-.45-1-1-1H3c-.55 0-1 .45-1 1s.45 1 1 1zM3 19h18c.55 0 1-.45 1-1s-.45-1-1-1H3c-.55 0-1 .45-1 1s.45 1 1 1z',
    close: 'M18.7 6.7 13.4 12l5.3 5.3-1.4 1.4-5.3-5.3-5.3 5.3-1.4-1.4 5.3-5.3-5.3-5.3 1.4-1.4 5.3 5.3 5.3-5.3z',
    check: 'M9.5 18.2 3.6 12.3 5 10.9l4.5 4.5L19 5.9l1.4 1.4z',
    down: 'M12 15.7 5.3 9l1.4-1.4 5.3 5.3 5.3-5.3L18.7 9z',
    left: 'M15 18.7 8.3 12 15 5.3l1.4 1.4-5.3 5.3 5.3 5.3z',
    right: 'M9 18.7l-1.4-1.4 5.3-5.3-5.3-5.3L9 5.3l6.7 6.7z',
    trash: 'M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z',
    edit: 'M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z',
};

export default function Icon({ name, size = 20, className = '' }) {
    return (
        <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden="true" className={`shrink-0 ${className}`}>
            <path d={PATHS[name]} />
        </svg>
    );
}
