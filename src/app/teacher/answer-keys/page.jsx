'use client';

import { useState, useEffect, useMemo } from 'react';
import { useAuth } from '@/context/AuthProvider';
import { apiFetch } from '@/lib/apiFetch';
import { supabase } from '@/lib/supabaseClient';
import Icon from '@/components/Icon';
import OpticalForm from '@/components/OpticalForm';
import { Button, Choice, ConfirmDialog, Dialog, DialogActions, Empty, Field, LinkButton, Loading, Notice, Page, PageTitle } from '@/components/ui';
import { keepValidAnswers, OPTION_GROUPS } from '@/lib/gradeLevel';

// ─── Yardımcı: dolu cevap sayısı ────────────────────────────────────────────
const answeredCount = (ak) => Object.values(ak || {}).filter(Boolean).length;

// ─── Dosya yükleme alanı bileşeni ───────────────────────────────────────────
function DropZone({ file, onFile }) {
    const [dragging, setDragging] = useState(false);

    const handleDrop = (e) => {
        e.preventDefault();
        setDragging(false);
        const f = e.dataTransfer.files[0];
        if (f) onFile(f);
    };

    return (
        <label
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            className={`block cursor-pointer border border-dashed border-subtle px-5 py-6 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ink hover:bg-cream ${dragging ? 'bg-cream' : ''}`}
        >
            <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/heic,image/heif,application/pdf"
                className="sr-only"
                onChange={(e) => e.target.files[0] && onFile(e.target.files[0])}
            />
            {file ? (
                <>
                    <span className="block text-ink [overflow-wrap:anywhere]">{file.name}</span>
                    <span className="block text-caption">{(file.size / 1024).toFixed(0)} KB. Değiştirmek için tıklayın.</span>
                </>
            ) : (
                <>
                    <span className="block text-ink">Dosyayı buraya sürükleyin ya da <span className="link">bilgisayarınızdan seçin</span></span>
                    <span className="block text-caption">JPG, PNG, WEBP ya da PDF, en fazla 10 MB</span>
                </>
            )}
        </label>
    );
}

// ─── Bir kitabın testleri ────────────────────────────────────────────────────
function CategoryGroup({ category, templates, openViewModal, openDeleteConfirm, deleting }) {
    const [expanded, setExpanded] = useState(true);

    return (
        <section>
            <h2>
                <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)} className="flex w-full items-center gap-2 py-2 text-left">
                    <Icon name={expanded ? 'down' : 'right'} size={22} className="-ml-1" />
                    <span className="min-w-0 text-title-sm [overflow-wrap:anywhere]">{category}</span>
                    <span className="ml-auto shrink-0 font-body text-body font-normal">{templates.length} test</span>
                </button>
            </h2>
            {expanded && (
                <table className="tbl mt-2">
                    <thead>
                        <tr>
                            <th>Test</th>
                            <th className="hidden sm:table-cell">İçerik</th>
                            <th className="hidden md:table-cell">Eklenme</th>
                            <th className="act"><span className="sr-only">İşlemler</span></th>
                        </tr>
                    </thead>
                    <tbody>
                        {templates.map((t) => {
                            const missing = t.question_count - answeredCount(t.answer_key);
                            const content = (
                                <>
                                    {t.question_count} soru, {t.option_count} şık
                                    {missing > 0 && <span className="block text-caption text-error-text">{missing} cevap eksik</span>}
                                </>
                            );
                            return (
                                <tr key={t.id}>
                                    <td>
                                        <button type="button" onClick={() => openViewModal(t)} className="row-name text-left hover:text-brand-text">{t.name}</button>
                                        <div className="text-caption sm:hidden">{content}</div>
                                    </td>
                                    <td className="hidden whitespace-nowrap sm:table-cell">{content}</td>
                                    <td className="hidden whitespace-nowrap md:table-cell">{new Date(t.created_at).toLocaleDateString('tr-TR')}</td>
                                    <td className="act">
                                        <LinkButton onClick={(e) => openDeleteConfirm(e, t)} disabled={deleting === t.id}>{deleting === t.id ? 'Siliniyor…' : 'Sil'}</LinkButton>
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            )}
        </section>
    );
}

// ─── Ana sayfa ───────────────────────────────────────────────────────────────
export default function AnswerKeysPage() {
    const { profile } = useAuth();
    const [templates, setTemplates] = useState([]);
    const [loading, setLoading] = useState(true);

    // Manuel oluşturma modalı
    const [showManualModal, setShowManualModal] = useState(false);
    const [manualMode, setManualMode] = useState('create'); // 'create' | 'view'
    const [selectedTemplate, setSelectedTemplate] = useState(null);
    const [manualName, setManualName] = useState('');
    const [manualCategory, setManualCategory] = useState('');
    const [manualQCount, setManualQCount] = useState(20);
    const [manualOptCount, setManualOptCount] = useState(5);
    const [manualAnswerKey, setManualAnswerKey] = useState({});
    const [manualFormStep, setManualFormStep] = useState('info');
    const [manualSaving, setManualSaving] = useState(false);

    // Dosyadan ekleme penceresi
    const [showImportModal, setShowImportModal] = useState(false);
    const [importStep, setImportStep] = useState('upload'); // 'upload' | 'preview'
    const [importBookName, setImportBookName] = useState('');
    const [importOptCount, setImportOptCount] = useState(4);
    const [importUnitName, setImportUnitName] = useState('');
    const [importFile, setImportFile] = useState(null);
    const [importing, setImporting] = useState(false);
    const [importError, setImportError] = useState('');
    const [extractedTemplates, setExtractedTemplates] = useState([]);
    const [editedNames, setEditedNames] = useState({});
    const [bulkSaving, setBulkSaving] = useState(false);

    // Silme
    const [confirmDelete, setConfirmDelete] = useState(null);
    const [deleting, setDeleting] = useState(null);

    // Kategori filtre
    const [filterCategory, setFilterCategory] = useState('all');

    useEffect(() => { if (profile) fetchTemplates(); }, [profile]);

    const fetchTemplates = async () => {
        setLoading(true);
        const { data, error } = await supabase
            .from('answer_key_templates')
            .select('*')
            .eq('teacher_id', profile.id)
            .order('created_at', { ascending: false });
        if (!error) setTemplates(data || []);
        setLoading(false);
    };

    // ── Kategorilere ayır ────────────────────────────────────────────────────
    const groupedTemplates = useMemo(() => {
        const groups = {};
        templates.forEach((t) => {
            const cat = t.category || 'Kategorisiz';
            if (!groups[cat]) groups[cat] = [];
            groups[cat].push(t);
        });
        return groups;
    }, [templates]);

    const categories = useMemo(() => Object.keys(groupedTemplates).sort((a, b) => {
        if (a === 'Kategorisiz') return 1;
        if (b === 'Kategorisiz') return -1;
        return a.localeCompare(b, 'tr');
    }), [groupedTemplates]);

    // Mevcut kategorileri çek (auto-complete için)
    const existingCategories = useMemo(() => {
        return [...new Set(templates.map(t => t.category).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'tr'));
    }, [templates]);

    const filteredCategories = filterCategory === 'all' || !groupedTemplates[filterCategory] ? categories : categories.filter(c => c === filterCategory);

    // ── Manuel modal ──────────────────────────────────────────────────────────
    // En son eklenen anahtarın seviyesi hazır gelir, öğretmen değiştirebilir.
    const lastOptCount = templates[0]?.option_count ?? 4;

    const openCreateModal = () => {
        setManualName(''); setManualCategory(''); setManualQCount(20); setManualOptCount(lastOptCount);
        setManualAnswerKey({}); setManualFormStep('info');
        setManualMode('create'); setSelectedTemplate(null);
        setShowManualModal(true);
    };

    const openViewModal = (t) => {
        setSelectedTemplate(t); setManualMode('view');
        setShowManualModal(true);
    };

    const handleSaveManual = async (answers) => {
        if (!manualName.trim()) return;
        setManualSaving(true);
        const { error } = await supabase.from('answer_key_templates').insert([{
            teacher_id: profile.id,
            name: manualName.trim(),
            category: manualCategory.trim() || null,
            question_count: manualQCount,
            option_count: manualOptCount,
            answer_key: keepValidAnswers(answers, manualOptCount),
        }]);
        if (error) {
            alert(error.code === '23505' ? 'Bu isimde bir cevap anahtarı zaten mevcut.' : 'Kaydedilemedi: ' + error.message);
        } else {
            await fetchTemplates();
            setShowManualModal(false);
        }
        setManualSaving(false);
    };

    // ── Dosyadan ekleme ───────────────────────────────────────────────────────
    const openImportModal = () => {
        setImportBookName(''); setImportUnitName(''); setImportFile(null); setImportOptCount(lastOptCount);
        setImporting(false); setImportError('');
        setExtractedTemplates([]); setEditedNames({});
        setImportStep('upload'); setShowImportModal(true);
    };

    const handleExtract = async () => {
        if (!importFile || !importBookName.trim()) return;
        setImporting(true);
        setImportError('');

        const fd = new FormData();
        fd.append('file', importFile);
        fd.append('bookName', importBookName.trim());
        fd.append('optionCount', String(importOptCount));
        if (importUnitName.trim()) {
            fd.append('unitName', importUnitName.trim());
        }

        try {
            const res = await apiFetch('/api/extract-answer-keys', { method: 'POST', body: fd });
            const json = await res.json();
            if (!res.ok) {
                setImportError(json.error || 'Bir hata oluştu.');
            } else {
                setExtractedTemplates(json.templates);
                const names = {};
                json.templates.forEach((t, i) => { names[i] = t.name; });
                setEditedNames(names);
                setImportStep('preview');
            }
        } catch (err) {
            setImportError('Sunucu hatası: ' + err.message);
        }
        setImporting(false);
    };

    const handleBulkSave = async () => {
        setBulkSaving(true);
        const inserts = extractedTemplates.map((t, i) => ({
            teacher_id: profile.id,
            name: editedNames[i] ?? t.name,
            category: importBookName.trim() || null,
            question_count: t.question_count,
            option_count: t.option_count,
            answer_key: t.answer_key,
        }));
        const { error } = await supabase.from('answer_key_templates').insert(inserts);
        if (error) {
            alert('Kaydedilemedi: ' + error.message);
        } else {
            await fetchTemplates();
            setShowImportModal(false);
        }
        setBulkSaving(false);
    };

    // ── Silme ─────────────────────────────────────────────────────────────────
    const openDeleteConfirm = (e, t) => { e.stopPropagation(); setConfirmDelete(t); };
    const executeDelete = async () => {
        const t = confirmDelete;
        setConfirmDelete(null);
        setDeleting(t.id);
        const { error } = await supabase.from('answer_key_templates').delete().eq('id', t.id);
        if (error) alert('Silinemedi: ' + error.message);
        else setTemplates((prev) => prev.filter((x) => x.id !== t.id));
        setDeleting(null);
    };

    if (loading) return <Loading />;

    const bookSuggestions = (
        <datalist id="category-suggestions">
            {existingCategories.map((cat) => (
                <option key={cat} value={cat} />
            ))}
        </datalist>
    );
    const importedNamePrefix = importUnitName ? `${importBookName} - ${importUnitName}` : importBookName;

    return (
        <Page>
            <PageTitle
                lead="Sık kullandığınız kitapların cevaplarını bir kez girin, ödev verirken listeden seçin."
                actions={
                    <>
                        <LinkButton onClick={openCreateModal}>Elle gir</LinkButton>
                        <Button onClick={openImportModal}>Dosyadan ekle</Button>
                    </>
                }
            >
                Cevap anahtarları
            </PageTitle>

            {categories.length > 1 && (
                <Field label="Kitap" className="max-w-[420px]">
                    <select value={groupedTemplates[filterCategory] ? filterCategory : 'all'} onChange={(e) => setFilterCategory(e.target.value)} className="field">
                        <option value="all">Tüm kitaplar ({templates.length} test)</option>
                        {categories.map((cat) => (
                            <option key={cat} value={cat}>{cat} ({groupedTemplates[cat].length} test)</option>
                        ))}
                    </select>
                </Field>
            )}

            {templates.length === 0 ? (
                <Empty>Henüz cevap anahtarı eklemediniz.</Empty>
            ) : (
                <div className="space-y-8">
                    {filteredCategories.map((cat) => (
                        <CategoryGroup
                            key={cat}
                            category={cat}
                            templates={groupedTemplates[cat]}
                            openViewModal={openViewModal}
                            openDeleteConfirm={openDeleteConfirm}
                            deleting={deleting}
                        />
                    ))}
                </div>
            )}

            {showManualModal && (
                <Dialog
                    wide
                    titleCase={manualMode === 'create'}
                    title={manualMode === 'create' ? 'Yeni cevap anahtarı' : selectedTemplate?.name}
                    onClose={() => setShowManualModal(false)}
                >
                    {manualMode === 'view' && selectedTemplate ? (
                        <>
                            <p className="mb-6">
                                {selectedTemplate.category && `${selectedTemplate.category}, `}
                                {selectedTemplate.question_count} soru, {selectedTemplate.option_count} şık, {answeredCount(selectedTemplate.answer_key)} cevap
                            </p>
                            <OpticalForm
                                questionCount={selectedTemplate.question_count}
                                optionCount={selectedTemplate.option_count}
                                mode="teacher" initialAnswers={selectedTemplate.answer_key}
                                readOnly={true} showTopics={false} topics={[]} questionTopics={{}}
                            />
                        </>
                    ) : manualFormStep === 'info' ? (
                        <>
                            <div className="space-y-5">
                                <Field label="Test adı">
                                    <input type="text" autoFocus value={manualName} onChange={(e) => setManualName(e.target.value)} placeholder="Örn: Hız Hibrit Test 1" className="field" />
                                </Field>
                                <Field label="Kitap" optional hint="Aynı kitabın testleri listede bir arada görünür.">
                                    <input type="text" list="category-suggestions" value={manualCategory} onChange={(e) => setManualCategory(e.target.value)} placeholder="Örn: Hız Hibrit" className="field" />
                                    {bookSuggestions}
                                </Field>
                                <Choice label="Sınıf seviyesi" value={manualOptCount} onChange={setManualOptCount} options={OPTION_GROUPS} />
                                <Field label="Soru sayısı">
                                    <input
                                        type="number" min={1} max={100} value={manualQCount}
                                        onChange={(e) => setManualQCount(Math.max(1, Math.min(100, parseInt(e.target.value) || 1)))}
                                        className="field"
                                    />
                                </Field>
                            </div>
                            <DialogActions>
                                <Button onClick={() => { if (manualName.trim()) setManualFormStep('answers'); }} disabled={!manualName.trim()}>Cevaplara geç</Button>
                                <LinkButton onClick={() => setShowManualModal(false)}>Vazgeç</LinkButton>
                            </DialogActions>
                        </>
                    ) : (
                        <>
                            <p className="mb-6">
                                <span className="text-ink">{manualName}</span>, {manualQCount} soru, {manualOptCount} şık.{' '}
                                <LinkButton onClick={() => setManualFormStep('info')}>Bilgileri değiştir</LinkButton>
                            </p>
                            <OpticalForm
                                questionCount={manualQCount} optionCount={manualOptCount}
                                mode="teacher" initialAnswers={manualAnswerKey}
                                showTopics={false} topics={[]} questionTopics={{}}
                                onSubmit={handleSaveManual}
                                submitLabel={manualSaving ? 'Kaydediliyor…' : 'Cevap anahtarını kaydet'}
                                submitDisabled={manualSaving}
                            />
                        </>
                    )}
                </Dialog>
            )}

            {showImportModal && (
                <Dialog
                    wide
                    title={importStep === 'upload' ? 'Dosyadan ekle' : 'Okunan testler'}
                    locked={importing || bulkSaving}
                    onClose={() => setShowImportModal(false)}
                >
                    {importStep === 'upload' && (
                        <>
                            <div className="space-y-5">
                                <Field label="Kitap">
                                    <input type="text" autoFocus list="category-suggestions" value={importBookName} onChange={(e) => setImportBookName(e.target.value)} placeholder="Örn: Hız Hibrit" className="field" />
                                    {bookSuggestions}
                                </Field>
                                <Field
                                    label="Ünite"
                                    optional
                                    hint={importBookName ? `Testler “${importedNamePrefix} Test 1”, “${importedNamePrefix} Test 2” diye adlandırılır.` : undefined}
                                >
                                    <input type="text" value={importUnitName} onChange={(e) => setImportUnitName(e.target.value)} placeholder="Örn: Çarpanlar ve Katlar" className="field" />
                                </Field>
                                <Choice label="Sınıf seviyesi" value={importOptCount} onChange={setImportOptCount} options={OPTION_GROUPS} />
                                <div>
                                    <span className="mb-1.5 block text-ink">Cevap anahtarının fotoğrafı ya da PDF dosyası</span>
                                    <DropZone file={importFile} onFile={setImportFile} />
                                    <span className="mt-1.5 block text-caption text-muted">
                                        Dosya, cevapların okunması için Google Gemini yapay zekâ hizmetine gönderilir. Bu sitede saklanmaz.
                                    </span>
                                </div>
                                {importError && <Notice>{importError}</Notice>}
                            </div>
                            <DialogActions>
                                <Button onClick={handleExtract} disabled={!importFile || !importBookName.trim() || importing}>
                                    {importing ? 'Cevaplar okunuyor…' : 'Cevapları oku'}
                                </Button>
                                {!importing && <LinkButton onClick={() => setShowImportModal(false)}>Vazgeç</LinkButton>}
                            </DialogActions>
                        </>
                    )}

                    {importStep === 'preview' && (
                        <>
                            <p>
                                <span className="text-ink">{importBookName}</span> için {extractedTemplates.length} test okundu. Kaydetmeden önce cevapları kitapla karşılaştırın.
                            </p>
                            <ul className="mt-6 divide-y divide-border border-y border-border">
                                {extractedTemplates.map((t, i) => {
                                    const missing = t.question_count - answeredCount(t.answer_key);
                                    return (
                                        <li key={i} className="py-5">
                                            <input
                                                type="text"
                                                aria-label={`${i + 1}. testin adı`}
                                                value={editedNames[i] ?? t.name}
                                                onChange={(e) => setEditedNames(prev => ({ ...prev, [i]: e.target.value }))}
                                                className="field"
                                            />
                                            <p className="mt-2 text-caption">
                                                {t.question_count} soru, {t.option_count} şık
                                                {missing > 0 && <span className="text-error-text">, {missing} cevap okunamadı</span>}
                                            </p>
                                            <ol className="mt-2 grid grid-cols-5 gap-x-3 text-caption tabular-nums sm:grid-cols-10">
                                                {Array.from({ length: t.question_count }, (_, qi) => qi + 1).map(q => (
                                                    <li key={q}>{q}. <span className="font-display text-ink">{t.answer_key[q] || '?'}</span></li>
                                                ))}
                                            </ol>
                                        </li>
                                    );
                                })}
                            </ul>
                            <DialogActions>
                                <Button onClick={handleBulkSave} disabled={bulkSaving}>
                                    {bulkSaving ? 'Kaydediliyor…' : `${extractedTemplates.length} testi kaydet`}
                                </Button>
                                {!bulkSaving && <LinkButton onClick={() => { setImportStep('upload'); setImportError(''); }}>Başka dosya seç</LinkButton>}
                            </DialogActions>
                        </>
                    )}
                </Dialog>
            )}

            {confirmDelete && (
                <ConfirmDialog title="Cevap anahtarını sil" confirmLabel="Anahtarı sil" onConfirm={executeDelete} onClose={() => setConfirmDelete(null)}>
                    <p><strong className="text-ink">{confirmDelete.name}</strong> silinecek. Bu işlem geri alınamaz.</p>
                </ConfirmDialog>
            )}
        </Page>
    );
}
