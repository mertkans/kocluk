// Telefona uygulama gibi kurulurken kullanılan ad, simge ve renkler.
export default function manifest() {
  return {
    id: '/',
    name: 'Dersi.tr',
    short_name: 'Dersi.tr',
    description: 'Ödevler, hata defteri, ders programı ve sonuç takibi.',
    lang: 'tr',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#f5e9dc',
    theme_color: '#ffffff',
    icons: [
      { src: '/icons/app-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/app-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
