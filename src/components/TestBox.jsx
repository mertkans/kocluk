import Icon from '@/components/Icon';
import { LinkButton } from '@/components/ui';

// Ödev formlarında açılıp kapanan tek bir test.
export default function TestBox({ test, index, expanded, onToggle, onRemove, children }) {
    const filled = Object.keys(test.answer_key || {}).length;
    return (
        <div className="bg-surface-raised">
            <div className="flex items-center gap-4 px-6 sm:px-10">
                <button type="button" aria-expanded={expanded} onClick={onToggle} className="flex min-w-0 flex-1 items-center gap-3 py-5 text-left">
                    <Icon name={expanded ? 'down' : 'right'} size={22} className="-ml-1 text-ink" />
                    <span className="min-w-0">
                        <span className="row-name block">{test.name || `Test ${index + 1}`}</span>
                        <span className="block text-caption">
                            {test.question_count} soru, {test.option_count} şık, {filled === test.question_count ? 'cevapların tamamı girildi' : `${filled} cevap girildi`}
                        </span>
                    </span>
                </button>
                {onRemove && <LinkButton onClick={onRemove}>Kaldır</LinkButton>}
            </div>
            {expanded && <div className="space-y-6 border-t border-border px-6 py-6 sm:px-10 sm:py-8">{children}</div>}
        </div>
    );
}
