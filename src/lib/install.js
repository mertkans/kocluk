// Siteyi ana ekrana ekleme durumu: 'prompt' tarayıcı kendi kurulum penceresini açabilir,
// 'ios' ekleme elle yapılır, null kurulu ya da desteklenmiyor.
const DISMISSED_KEY = 'kocluk-install-dismissed';
const listeners = new Set();
let promptEvent = null;
let dismissed = false;

const notify = () => listeners.forEach((listener) => listener());

const isIos = () =>
    /iPad|iPhone|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

const isInstalled = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

if (typeof window !== 'undefined') {
    // Gizli gezintide depolama kapalı olabilir
    try { dismissed = localStorage.getItem(DISMISSED_KEY) === '1'; } catch { /* hatırlanmaz */ }

    window.addEventListener('beforeinstallprompt', (event) => {
        event.preventDefault();
        promptEvent = event;
        notify();
    });
    window.addEventListener('appinstalled', () => {
        promptEvent = null;
        notify();
    });
}

export const subscribeInstall = (listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
};

export function installMode() {
    if (isInstalled()) return null;
    if (promptEvent) return 'prompt';
    // Instagram gibi uygulamaların içindeki tarayıcıda ana ekrana ekleme yoktur
    return isIos() && /Safari\//.test(navigator.userAgent) ? 'ios' : null;
}

export const installDismissed = () => dismissed;

export function dismissInstall() {
    dismissed = true;
    try { localStorage.setItem(DISMISSED_KEY, '1'); } catch { /* hatırlanmaz */ }
    notify();
}

// Tarayıcı aynı pencereyi ikinci kez açtırmaz; izin verirse olayı yeniden gönderir.
export async function promptInstall() {
    const event = promptEvent;
    if (!event) return;
    promptEvent = null;
    await event.prompt();
    await event.userChoice;
    dismissInstall();
}

export const isInstalledIos = () => isIos() && isInstalled();
