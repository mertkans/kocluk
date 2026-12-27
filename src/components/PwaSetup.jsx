'use client';

import { useEffect } from 'react';
// Tarayıcının kurulum olayı sayfa açılırken gelir; dinleyici her sayfada hazır olsun
import '@/lib/install';

export default function PwaSetup() {
    useEffect(() => {
        if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
        navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' })
            .catch((err) => console.warn('Çevrimdışı sayfa hazırlanamadı:', err));
    }, []);

    return null;
}
