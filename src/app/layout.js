import localFont from 'next/font/local';
import './globals.css';
import AuthProvider from '@/context/AuthProvider';
import PwaSetup from '@/components/PwaSetup';

const rubik = localFont({ src: '../fonts/rubik.woff2', weight: '300 900', variable: '--font-rubik', display: 'swap' });
const roboto = localFont({ src: '../fonts/roboto.woff2', weight: '100 900', variable: '--font-roboto', display: 'swap' });

export const metadata = {
  title: 'Dersi.tr | Öğrenci ve Öğretmen Paneli',
  description: 'Dersi.tr öğrencileri ve öğretmenleri için ödev, ders programı ve sonuç takibi.',
  applicationName: 'Dersi.tr',
  appleWebApp: { capable: true, title: 'Dersi.tr', statusBarStyle: 'default' },
};

export const viewport = {
  themeColor: '#ffffff',
};

export default function RootLayout({ children }) {
  return (
    <html lang="tr" className={`${rubik.variable} ${roboto.variable}`}>
      <body>
        <PwaSetup />
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
