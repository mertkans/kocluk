import Image from 'next/image';

// Giriş ve kayıt sayfalarının ortak düzeni: üstte beyaz logo şeridi, solda karşılama, sağda form.
export default function AuthLayout({ title, children }) {
    return (
        <div className="flex min-h-screen flex-col">
            <header className="bg-surface-raised">
                <div className="mx-auto flex h-[79px] max-w-[1338px] items-center justify-between gap-6 px-4 sm:px-6">
                    <a href="https://dersi.tr" aria-label="dersi.tr ana sitesi">
                        <Image src="/dersi-logo.png" alt="dersi.tr" width={500} height={130} priority className="h-12 w-auto sm:h-[65px]" />
                    </a>
                    <a href="https://dersi.tr" className="font-display text-nav text-ink hover:text-brand-text">Ana Site</a>
                </div>
            </header>

            <main className="flex-1 bg-cream">
                <div className="mx-auto grid max-w-[1338px] gap-10 px-4 py-10 sm:px-6 lg:grid-cols-[1fr_500px] lg:gap-20 lg:py-20">
                    <div className="order-2 lg:order-1 lg:pt-10">
                        <p className="font-display text-[30px] leading-[40px] font-semibold text-ink-strong capitalize lg:text-[52px] lg:leading-[66px]">
                            Sizi en iyi anlayan öğretmenle aranızdaki en kısa yol
                        </p>
                        <p className="mt-6 max-w-[520px] text-ink">
                            Ödevlerinizi çözün, ders programınızı görün ve sonuçlarınızı öğretmeninizle birlikte takip edin.
                        </p>
                    </div>
                    <div className="order-1 bg-surface-raised p-6 sm:p-10 lg:order-2">
                        <h1 className="mb-6 text-[29px] leading-[43px] capitalize">{title}</h1>
                        {children}
                    </div>
                </div>
            </main>
        </div>
    );
}
