import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Upload, X } from 'lucide-react';
import { buildFallbackPoster } from '@/lib/demo-posters';
import { compressPoster, fetchPoster } from '@/lib/image';
import { MovieSearch } from './MovieSearch';
import type { ListMode, MovieEntry, ThemeMode } from '@/types/movie';
import type { MovieSearchResult } from '@/types/search';

export type PickerInitialTab = 'search' | 'manual';

interface MoviePickerModalProps {
  open: boolean;
  rank: number;
  initialTab: PickerInitialTab;
  existingMovie: MovieEntry | null;
  theme: ThemeMode;
  mode: ListMode;
  onClose: () => void;
  onSelectResult: (result: MovieSearchResult) => void;
  onSubmitManual: (payload: {
    title: string;
    originalTitle: string;
    year: string;
    director: string;
    genre: string;
    posterUrl: string;
  }) => void;
}

export function MoviePickerModal({
  open,
  rank,
  initialTab,
  existingMovie,
  theme,
  mode,
  onClose,
  onSelectResult,
  onSubmitManual,
}: MoviePickerModalProps) {
  const [tab, setTab] = useState<PickerInitialTab>(initialTab);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const operation = useRef(0);

  // 手动录入字段
  const [title, setTitle] = useState('');
  const [originalTitle, setOriginalTitle] = useState('');
  const [year, setYear] = useState('');
  const [director, setDirector] = useState('');
  const [genre, setGenre] = useState('');
  const [posterUrl, setPosterUrl] = useState('');
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
    setBusy(false);
    setError('');
    if (existingMovie) {
      setTitle(existingMovie.title);
      setOriginalTitle(existingMovie.originalTitle);
      setYear(existingMovie.year);
      setDirector(existingMovie.director);
      setGenre(existingMovie.genre);
      setPosterUrl(existingMovie.posterUrl);
    } else {
      setTitle('');
      setOriginalTitle('');
      setYear('');
      setDirector('');
      setGenre('');
      setPosterUrl('');
    }
  }, [open, initialTab, existingMovie]);

  const handleFileUpload = useCallback(async (file: File) => {
    const id = ++operation.current;
    setBusy(true);
    setError('');
    try {
      const src = await compressPoster(file);
      if (id === operation.current) setPosterUrl(src);
    } catch (reason) {
      if (id === operation.current) setError((reason as Error).message);
    } finally {
      if (id === operation.current) setBusy(false);
    }
  }, []);

  const cancelUpload = useCallback(() => { operation.current++; }, []);
  useEffect(() => {
    if (!open) return;
    const paste = (event: ClipboardEvent) => {
      const data = event.clipboardData;
      const image = Array.from(data?.files ?? []).find(file => file.type.startsWith('image/'))
        ?? Array.from(data?.items ?? []).find(item => item.type.startsWith('image/'))?.getAsFile();
      if (!image) return;
      event.preventDefault();
      setTab('manual');
      void handleFileUpload(image);
    };
    window.addEventListener('paste', paste);
    return () => {
      cancelUpload();
      window.removeEventListener('paste', paste);
    };
  }, [open, handleFileUpload, cancelUpload]);

  if (!open) return null;

  const themeClass = `${theme === 'light' ? 'theme-light' : 'theme-dark'} ${
    mode === 'best' ? 'mode-best' : 'mode-worst'
  }`;

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const safeTitle = title.trim();
    if (!safeTitle || busy) return;
    const id = ++operation.current;
    let poster = posterUrl.trim() || buildFallbackPoster(safeTitle);
    if (!poster.startsWith('data:')) {
      setBusy(true);
      try {
        poster = await fetchPoster(poster);
        if (id !== operation.current) return;
      } catch (reason) {
        if (id === operation.current) setError((reason as Error).message);
        return;
      } finally {
        if (id === operation.current) setBusy(false);
      }
    }
    onSubmitManual({
      title: safeTitle,
      originalTitle: originalTitle.trim(),
      year: year.trim(),
      director: director.trim(),
      genre: genre.trim(),
      posterUrl: poster,
    });
    onClose();
  };

  const previewSrc = posterUrl.startsWith('data:') ? posterUrl : buildFallbackPoster(title.trim() || 'FILM');

  return (
    <div
      className={`fixed inset-0 z-50 modal-backdrop flex items-center justify-center p-4 ${themeClass}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-2xl rounded-lg max-h-[94dvh] overflow-y-auto shadow-2xl"
        style={{
          backgroundColor: 'var(--cv-surface)',
          border: '1px solid var(--cv-border)',
          color: 'var(--cv-text)',
        }}
      >
        {/* 顶部标题与 Tab */}
        <div
          className="px-5 pt-4 pb-3 border-b space-y-3"
          style={{
            borderColor: 'var(--cv-border)',
            backgroundColor: 'var(--cv-surface-2)',
          }}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-serif-display text-lg font-bold tracking-tight">
                {existingMovie
                  ? `更换第 ${rank} 名电影 / 海报`
                  : `为第 ${rank} 名添加电影`}
              </h2>
              <p className="text-xs mt-0.5" style={{ color: 'var(--cv-muted)' }}>
                可从片库检索快速填入，或手动输入信息并上传本地 2:3 海报。
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="关闭弹窗"
              className="p-1 rounded cursor-pointer hover:opacity-70"
              style={{ color: 'var(--cv-muted)' }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="inline-flex rounded p-0.5 text-xs" style={{ backgroundColor: 'var(--cv-surface)', border: '1px solid var(--cv-border)' }}>
            <button
              type="button"
              disabled={busy} onClick={() => setTab('search')}
              className="px-3 py-1 rounded cursor-pointer"
              style={
                tab === 'search'
                  ? { backgroundColor: 'var(--cv-accent)', color: 'var(--cv-btn-fg)', fontWeight: 500 }
                  : { color: 'var(--cv-muted)' }
              }
            >
              检索电影
            </button>
            <button
              type="button"
              onClick={() => setTab('manual')}
              className="px-3 py-1 rounded cursor-pointer"
              style={
                tab === 'manual'
                  ? { backgroundColor: 'var(--cv-accent)', color: 'var(--cv-btn-fg)', fontWeight: 500 }
                  : { color: 'var(--cv-muted)' }
              }
            >
              手动录入 / 本地上传海报
            </button>
          </div>
        </div>

        {/* 内容区 */}
        {tab === 'search' ? (
          <MovieSearch
            onSelect={item => { onSelectResult(item); onClose(); }}
            onManual={item => {
              setTitle(item.title);
              setOriginalTitle(item.originalTitle);
              setYear(item.year);
              setDirector(item.director);
              setGenre(item.genre);
              setPosterUrl('');
              setError('');
              setTab('manual');
            }}
          />
        ) : (
          <form onSubmit={handleManualSubmit} className="p-5 space-y-4">
            <fieldset disabled={busy} className="flex flex-col sm:flex-row gap-4 min-w-0">
              {/* 海报预览与上传 */}
              <div className="w-[128px] shrink-0 space-y-2 mx-auto sm:mx-0">
                <div className="poster-frame">
                  <img
                    src={previewSrc}
                    alt="海报预览"
                    className="w-full h-full object-cover block"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded text-xs cursor-pointer hover:opacity-80"
                  style={{
                    backgroundColor: 'var(--cv-surface-2)',
                    border: '1px solid var(--cv-border-strong)',
                    color: 'var(--cv-text)',
                  }}
                >
                  <Upload className="w-3.5 h-3.5" />
                  上传 / Ctrl+V
                </button>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleFileUpload(file);
                    e.target.value = '';
                  }}
                />
              </div>

              {/* 表单字段 */}
              <div className="flex-1 min-w-0 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <label className="sm:col-span-2 block space-y-1">
                  <span style={{ color: 'var(--cv-muted)' }}>中文片名 *</span>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="例如：奥本海默"
                    className="cv-input w-full rounded px-2.5 py-1.5 text-sm"
                    style={{
                      backgroundColor: 'var(--cv-surface-2)',
                      border: '1px solid var(--cv-border-strong)',
                      color: 'var(--cv-text)',
                    }}
                  />
                </label>

                <label className="block space-y-1">
                  <span style={{ color: 'var(--cv-muted)' }}>外文原名</span>
                  <input
                    type="text"
                    value={originalTitle}
                    onChange={(e) => setOriginalTitle(e.target.value)}
                    placeholder="Oppenheimer"
                    className="cv-input w-full rounded px-2.5 py-1.5 text-sm"
                    style={{
                      backgroundColor: 'var(--cv-surface-2)',
                      border: '1px solid var(--cv-border)',
                      color: 'var(--cv-text)',
                    }}
                  />
                </label>

                <label className="block space-y-1">
                  <span style={{ color: 'var(--cv-muted)' }}>上映年份</span>
                  <input
                    type="text"
                    value={year}
                    onChange={(e) => setYear(e.target.value)}
                    placeholder="2026"
                    className="cv-input w-full rounded px-2.5 py-1.5 text-sm tnum"
                    style={{
                      backgroundColor: 'var(--cv-surface-2)',
                      border: '1px solid var(--cv-border)',
                      color: 'var(--cv-text)',
                    }}
                  />
                </label>

                <label className="block space-y-1">
                  <span style={{ color: 'var(--cv-muted)' }}>导演</span>
                  <input
                    type="text"
                    value={director}
                    onChange={(e) => setDirector(e.target.value)}
                    placeholder="导演姓名"
                    className="cv-input w-full rounded px-2.5 py-1.5 text-sm"
                    style={{
                      backgroundColor: 'var(--cv-surface-2)',
                      border: '1px solid var(--cv-border)',
                      color: 'var(--cv-text)',
                    }}
                  />
                </label>

                <label className="block space-y-1">
                  <span style={{ color: 'var(--cv-muted)' }}>类型</span>
                  <input
                    type="text"
                    value={genre}
                    onChange={(e) => setGenre(e.target.value)}
                    placeholder="剧情 / 传记"
                    className="cv-input w-full rounded px-2.5 py-1.5 text-sm"
                    style={{
                      backgroundColor: 'var(--cv-surface-2)',
                      border: '1px solid var(--cv-border)',
                      color: 'var(--cv-text)',
                    }}
                  />
                </label>

                <label className="sm:col-span-2 block space-y-1">
                  <span style={{ color: 'var(--cv-muted)' }}>
                    海报链接（可选，保存时下载，需允许跨域）
                  </span>
                  <input
                    type="text"
                    value={posterUrl.startsWith('data:') ? '' : posterUrl}
                    onChange={(e) => {
                      const value = e.target.value;
                      if (value.trim().startsWith('data:')) {
                        setError('请使用上传或 Ctrl+V 粘贴图片');
                        return;
                      }
                      setError('');
                      setPosterUrl(value);
                    }}
                    placeholder="粘贴 https://... 图片地址（留空使用本地默认海报）"
                    className="cv-input w-full rounded px-2.5 py-1.5 text-xs"
                    style={{
                      backgroundColor: 'var(--cv-surface-2)',
                      border: '1px solid var(--cv-border)',
                      color: 'var(--cv-text)',
                    }}
                  />
                </label>
              </div>
            </fieldset>
            {error && <p role="alert" className="text-xs text-[var(--cv-err)]">{error}</p>}
            {busy && <p role="status" className="text-xs">正在处理海报…</p>}

            <div
              className="pt-3 flex items-center justify-end gap-2 border-t text-xs"
              style={{ borderColor: 'var(--cv-border)' }}
            >
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1.5 rounded cursor-pointer hover:opacity-80"
                style={{
                  backgroundColor: 'var(--cv-surface-2)',
                  border: '1px solid var(--cv-border)',
                  color: 'var(--cv-text)',
                }}
              >
                取消
              </button>
              <button
                type="submit" disabled={busy || !title.trim()}
                className="px-4 py-1.5 rounded font-medium cursor-pointer hover:opacity-90"
                style={{
                  backgroundColor: 'var(--cv-accent)',
                  color: 'var(--cv-btn-fg)',
                }}
              >
                {existingMovie ? '保存修改' : `插入第 ${rank} 名`}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
