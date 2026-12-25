'use client';

import { useEffect, useRef, useState } from 'react';
import { Button, Choice, LinkButton, Loading, Notice, Section } from '@/components/ui';
import { cleanDocument } from '@/lib/documentFilter';
import { compress, cropCanvas, drawStrokes, fileToCanvas, releaseCanvas, rotateCanvas } from '@/lib/photo';

const START_CROP = { x: 0.04, y: 0.04, w: 0.92, h: 0.92 };
const MIN = 0.06;
const PREVIEW_SIDE = 1600; // Kırpma ekranında gösterilen kopya; asıl fotoğraf büyük kalır
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

// Kenar ve köşe tutamakları: x/y 0 sol-üst, 1 sağ-alt, 0.5 ortası (o yönde oynamaz)
const HANDLES = [
    { x: 0, y: 0, label: 'Sol üst köşe', cursor: 'cursor-nwse-resize' },
    { x: 1, y: 0, label: 'Sağ üst köşe', cursor: 'cursor-nesw-resize' },
    { x: 0, y: 1, label: 'Sol alt köşe', cursor: 'cursor-nesw-resize' },
    { x: 1, y: 1, label: 'Sağ alt köşe', cursor: 'cursor-nwse-resize' },
    { x: 0.5, y: 0, label: 'Üst kenar', cursor: 'cursor-ns-resize' },
    { x: 0.5, y: 1, label: 'Alt kenar', cursor: 'cursor-ns-resize' },
    { x: 0, y: 0.5, label: 'Sol kenar', cursor: 'cursor-ew-resize' },
    { x: 1, y: 0.5, label: 'Sağ kenar', cursor: 'cursor-ew-resize' },
];

function resize(rect, handle, dx, dy) {
    let { x, y, w, h } = rect;
    if (handle.x === 0) { const right = x + w; x = clamp(x + dx, 0, right - MIN); w = right - x; }
    if (handle.x === 1) w = clamp(w + dx, MIN, 1 - x);
    if (handle.y === 0) { const bottom = y + h; y = clamp(y + dy, 0, bottom - MIN); h = bottom - y; }
    if (handle.y === 1) h = clamp(h + dy, MIN, 1 - y);
    return { x, y, w, h };
}

const move = (rect, dx, dy) => ({ ...rect, x: clamp(rect.x + dx, 0, 1 - rect.w), y: clamp(rect.y + dy, 0, 1 - rect.h) });

const ARROWS = { ArrowLeft: [-0.01, 0], ArrowRight: [0.01, 0], ArrowUp: [0, -0.01], ArrowDown: [0, 0.01] };

// Tuvali ekrana sığdırır: en boy oranı korunur, telefonda düğmeler görünür kalır.
const fit = (canvas) => ({ aspectRatio: `${canvas.width} / ${canvas.height}`, width: `min(100%, ${canvas.width}px, calc(58vh * ${canvas.width / canvas.height}))` });

// Sürüklenebilen parça: alanın kendisi ya da bir tutamak. apply(rect, dx, dy) yeni alanı verir.
function DragPart({ rect, apply, onChange, ...props }) {
    const drag = useRef(null);
    const stop = () => { drag.current = null; };
    return (
        <button
            type="button"
            onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                const box = e.currentTarget.parentElement.getBoundingClientRect();
                drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, box, rect };
            }}
            onPointerMove={(e) => {
                const start = drag.current;
                if (start?.id !== e.pointerId) return;
                onChange(apply(start.rect, (e.clientX - start.x) / start.box.width, (e.clientY - start.y) / start.box.height));
            }}
            onPointerUp={stop}
            onPointerCancel={stop}
            onKeyDown={(e) => {
                if (!ARROWS[e.key]) return;
                e.preventDefault();
                onChange(apply(rect, ...ARROWS[e.key]));
            }}
            {...props}
        />
    );
}

function CropBox({ source, rect, onChange }) {
    const canvasRef = useRef(null);
    const scale = Math.min(1, PREVIEW_SIDE / Math.max(source.width, source.height));

    useEffect(() => {
        const canvas = canvasRef.current;
        canvas.getContext('2d').drawImage(source, 0, 0, canvas.width, canvas.height);
    }, [source]);

    const pct = (value) => `${value * 100}%`;
    const area = { left: pct(rect.x), top: pct(rect.y), width: pct(rect.w), height: pct(rect.h) };
    return (
        <div className="relative mx-auto select-none" style={fit(source)}>
            <canvas ref={canvasRef} width={Math.round(source.width * scale)} height={Math.round(source.height * scale)} className="block h-full w-full" />
            <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
                <div className="absolute border-2 border-brand" style={{ ...area, boxShadow: '0 0 0 9999px rgb(30 30 30 / 0.6)' }} />
            </div>
            <DragPart rect={rect} apply={move} onChange={onChange} aria-label="Seçili alanı taşı (ok tuşlarıyla da oynar)" className="absolute cursor-move touch-none" style={area} />
            {HANDLES.map((handle) => (
                <DragPart
                    key={handle.label}
                    rect={rect}
                    apply={(r, dx, dy) => resize(r, handle, dx, dy)}
                    onChange={onChange}
                    aria-label={`${handle.label} (ok tuşlarıyla da oynar)`}
                    className={`absolute flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 touch-none items-center justify-center ${handle.cursor}`}
                    style={{ left: pct(rect.x + rect.w * handle.x), top: pct(rect.y + rect.h * handle.y) }}
                >
                    <span className="h-4 w-4 border-2 border-surface-raised bg-brand" />
                </DragPart>
            ))}
        </div>
    );
}

function MaskBox({ source, strokes, brush, onChange }) {
    const canvasRef = useRef(null);
    const current = useRef(null);

    useEffect(() => {
        const ctx = canvasRef.current.getContext('2d');
        ctx.drawImage(source, 0, 0);
        drawStrokes(ctx, strokes);
    }, [source, strokes]);

    // Çizerken yalnız son parça eklenir; bütün fotoğraf her harekette yeniden çizilmez
    const drawTail = () => {
        const { width, points } = current.current;
        drawStrokes(canvasRef.current.getContext('2d'), [{ width, points: points.slice(-2) }]);
    };

    const point = (e) => {
        const box = canvasRef.current.getBoundingClientRect();
        const scale = source.width / box.width;
        return { scale, at: [(e.clientX - box.left) * scale, (e.clientY - box.top) * scale] };
    };

    const finish = (e) => {
        if (current.current?.id !== e.pointerId) return;
        const { width, points } = current.current;
        current.current = null;
        onChange([...strokes, { width, points }]);
    };

    return (
        <canvas
            ref={canvasRef}
            width={source.width}
            height={source.height}
            aria-label="Soru fotoğrafı. Kapatmak istediğiniz yerlerin üzerinden parmağınızla geçin."
            className="mx-auto block cursor-crosshair touch-none border border-border-strong select-none"
            style={fit(source)}
            onPointerDown={(e) => {
                if (current.current) return;
                e.preventDefault();
                e.currentTarget.setPointerCapture(e.pointerId);
                const { scale, at } = point(e);
                current.current = { id: e.pointerId, width: brush * scale, points: [at] };
                drawTail();
            }}
            onPointerMove={(e) => {
                if (current.current?.id !== e.pointerId) return;
                current.current.points.push(point(e).at);
                drawTail();
            }}
            onPointerUp={finish}
            onPointerCancel={finish}
        />
    );
}

/** Kırpma, belge filtresi, sonra çözüm izlerini kapatma. Bitince onDone(blob) çağrılır. */
export default function PhotoEditor({ file, onDone, onCancel }) {
    const [source, setSource] = useState(null);
    const [crop, setCrop] = useState(START_CROP);
    const [cropped, setCropped] = useState(null); // { original, cleaned }; filtre uygulanamadıysa cleaned null
    const [version, setVersion] = useState('cleaned');
    const [strokes, setStrokes] = useState([]);
    const [brush, setBrush] = useState(30);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);

    useEffect(() => {
        let cancelled = false;
        fileToCanvas(file)
            .then((canvas) => { if (!cancelled) setSource(canvas); })
            .catch(() => { if (!cancelled) setError('Bu fotoğraf açılamadı. JPG ya da PNG bir fotoğraf seçin, ya da sorunun ekran görüntüsünü alın.'); });
        return () => { cancelled = true; };
    }, [file]);

    const photo = cropped && ((version === 'cleaned' && cropped.cleaned) || cropped.original);

    const cropAndClean = async () => {
        setBusy(true);
        // Filtre telefonda bir iki saniye sürebilir; önce düğmenin yazısı değişsin
        await new Promise((resolve) => setTimeout(resolve, 50));
        try {
            const original = cropCanvas(source, crop);
            setCropped({ original, cleaned: cleanDocument(original) });
            setVersion('cleaned');
            setStrokes([]);
        } catch {
            setError('Fotoğraf hazırlanamadı. Başka bir fotoğraf deneyin.');
        }
        setBusy(false);
    };

    const finish = async () => {
        setBusy(true);
        try {
            const canvas = cropCanvas(photo, { x: 0, y: 0, w: 1, h: 1 });
            drawStrokes(canvas.getContext('2d'), strokes);
            const blob = await compress(canvas);
            releaseCanvas(source);
            onDone(blob);
        } catch {
            setError('Fotoğraf hazırlanamadı. Başka bir fotoğraf deneyin.');
            setBusy(false);
        }
    };

    const rotate = () => {
        const turned = rotateCanvas(source);
        releaseCanvas(source);
        setSource(turned);
        setCrop(START_CROP);
    };

    if (error) {
        return (
            <div className="space-y-4">
                <Notice>{error}</Notice>
                <Button onClick={onCancel}>Başka fotoğraf seç</Button>
            </div>
        );
    }
    if (!source) return <Loading>Fotoğraf açılıyor…</Loading>;

    if (!cropped) {
        return (
            <Section title="Soruyu kırpın">
                <p className="mb-6">Köşelerden çekerek yalnız soruyu ve şıklarını bırakın.</p>
                <CropBox source={source} rect={crop} onChange={setCrop} />
                <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
                    <Button onClick={cropAndClean} disabled={busy}>{busy ? 'Netleştiriliyor…' : 'Devam et'}</Button>
                    <LinkButton onClick={rotate} disabled={busy}>Fotoğrafı döndür</LinkButton>
                    <LinkButton onClick={onCancel} disabled={busy}>Başka fotoğraf seç</LinkButton>
                </div>
            </Section>
        );
    }

    return (
        <Section title="Çözüm izlerini kapatın">
            <p className="mb-6">İşaretlediğiniz şıkkın ve yazdığınız işlemlerin üzerinden parmağınızla geçin. Böylece soru yeniden geldiğinde cevabı görmezsiniz. Fotoğrafta iz yoksa bu adımı geçin.</p>
            <div className="mb-6">
                {cropped.cleaned
                    ? <Choice label="Fotoğrafın görünümü" options={[{ value: 'cleaned', label: 'Netleştirilmiş' }, { value: 'original', label: 'Orijinal' }]} value={version} onChange={setVersion} />
                    : <Notice tone="info">Bu fotoğraf netleştirilemedi, çekildiği gibi kaydedilecek. Üzerinde gölge varsa ışığı değiştirip yeniden çekebilirsiniz.</Notice>}
            </div>
            <MaskBox source={photo} strokes={strokes} brush={brush} onChange={setStrokes} />
            <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
                <Choice label="Kalem kalınlığı" hideLabel options={[{ value: 14, label: 'İnce' }, { value: 30, label: 'Kalın' }]} value={brush} onChange={setBrush} />
                <LinkButton onClick={() => setStrokes(strokes.slice(0, -1))} disabled={!strokes.length}>Son çizgiyi geri al</LinkButton>
            </div>
            <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
                <Button onClick={finish} disabled={busy}>{busy ? 'Hazırlanıyor…' : 'Fotoğraf hazır'}</Button>
                <LinkButton onClick={() => setCropped(null)} disabled={busy}>Kırpmaya dön</LinkButton>
            </div>
        </Section>
    );
}
