'use client';

import { useState } from 'react';

export default function MistakePhoto({ src, alt, className = '' }) {
    const [failed, setFailed] = useState(null);
    if (!src) return <div className={`flex items-center justify-center bg-cream p-6 text-center text-caption ${className}`}>Öğrenildiği için fotoğrafı silindi.</div>;
    if (failed === src) return <div className={`flex items-center justify-center bg-cream p-6 text-center text-caption ${className}`}>Fotoğraf yüklenemedi. Sayfayı yenileyin.</div>;
    // Süreli bağlantı olduğu için next/image kullanılmaz
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={alt} loading="lazy" onError={() => setFailed(src)} className={`object-contain ${className}`} />;
}
