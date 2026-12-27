'use client';

import { useState, useSyncExternalStore } from 'react';
import { Button, Dialog, DialogActions, LinkButton } from '@/components/ui';
import { dismissInstall, installDismissed, installMode, promptInstall, subscribeInstall } from '@/lib/install';

const useInstallMode = () => useSyncExternalStore(subscribeInstall, installMode, () => null);

function IosSteps({ onClose }) {
    return (
        <Dialog title="Ana ekrana ekleme" titleCase={false} onClose={onClose}>
            <ol className="list-decimal space-y-3 pl-6 text-ink">
                <li>Tarayıcının <strong>Paylaş</strong> düğmesine (yukarı oklu kare) dokunun. Göremiyorsanız önce <strong>…</strong> düğmesine dokunun.</li>
                <li>Açılan listeyi kaydırıp <strong>Ana Ekrana Ekle</strong>&apos;yi seçin.</li>
                <li>Sağ üstteki <strong>Ekle</strong>&apos;ye dokunun.</li>
            </ol>
            <p className="mt-6">Ana ekrandaki simgeden ilk açılışta bir kez daha giriş yapmanız gerekir.</p>
            <DialogActions>
                <Button onClick={onClose}>Tamam</Button>
            </DialogActions>
        </Dialog>
    );
}

// Telefon menüsündeki satır; ekleme mümkün değilse hiç görünmez.
export function InstallMenuItem() {
    const mode = useInstallMode();
    const [showSteps, setShowSteps] = useState(false);
    if (!mode) return null;
    return (
        <>
            <button type="button" onClick={mode === 'ios' ? () => setShowSteps(true) : promptInstall} className="link block py-2.5">
                Ana ekrana ekle
            </button>
            {showSteps && <IosSteps onClose={() => setShowSteps(false)} />}
        </>
    );
}

// Panelin ana sayfasında, ekranın altında duran öneri. Kapatılınca bir daha çıkmaz.
export function InstallBanner() {
    const mode = useInstallMode();
    const dismissed = useSyncExternalStore(subscribeInstall, installDismissed, () => true);
    const [showSteps, setShowSteps] = useState(false);
    if (showSteps) return <IosSteps onClose={() => { setShowSteps(false); dismissInstall(); }} />;
    if (!mode || dismissed) return null;
    return (
        <aside aria-label="Ana ekrana ekleme" className="sticky bottom-0 z-20 border-t border-ink bg-cream px-4 py-4 sm:px-6 md:hidden">
            <p className="font-display font-semibold text-ink">Dersi.tr telefonunuzda dursun</p>
            <p className="text-caption">Ana ekrana ekleyin, simgesine dokununca uygulama gibi açılsın.</p>
            <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2">
                <Button onClick={mode === 'ios' ? () => setShowSteps(true) : promptInstall} className="px-5 py-2 normal-case">Ana ekrana ekle</Button>
                <LinkButton onClick={dismissInstall}>Şimdi değil</LinkButton>
            </div>
        </aside>
    );
}
