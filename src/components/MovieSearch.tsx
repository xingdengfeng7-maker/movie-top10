import { useEffect, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { buildFallbackPoster } from '@/lib/demo-posters';
import { fetchPoster } from '@/lib/image';
import { DEMO_CATALOG } from '@/lib/presets';
import { hasTmdbKey, movieDetails, searchMovies } from '@/lib/tmdb';
import type { MovieSearchResult } from '@/types/search';

interface Props {
  onSelect: (item: MovieSearchResult) => void;
  onManual: (item: MovieSearchResult) => void;
}

export function MovieSearch({ onSelect, onManual }: Props) {
  const [query, setQuery] = useState('');
  const [online, setOnline] = useState<MovieSearchResult[]>([]);
  const [selected, setSelected] = useState<MovieSearchResult>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const active = useRef<AbortController | null>(null);
  const enabled = hasTmdbKey();
  const term = query.trim();
  const demos = DEMO_CATALOG.filter(item =>
    [item.title, item.originalTitle, item.director, item.year]
      .some(field => field.toLowerCase().includes(term.toLowerCase())));
  const matches = online.length ? online : demos;
  const fallback = (img: HTMLImageElement, title: string) => {
    if (!img.src.startsWith('data:')) img.src = buildFallbackPoster(title);
  };

  useEffect(() => {
    setOnline([]);
    setError('');
    setBusy('');
    if (!enabled || !term) return;
    const controller = new AbortController();
    active.current = controller;
    setBusy('正在检索 TMDB…');
    const timer = window.setTimeout(async () => {
      try {
        const results = await searchMovies(term, controller.signal);
        if (!controller.signal.aborted) setOnline(results);
      } catch (reason) {
        if (!controller.signal.aborted) setError((reason as Error).message);
      } finally {
        if (!controller.signal.aborted) setBusy('');
      }
    }, 320);
    return () => {
      clearTimeout(timer);
      active.current?.abort();
    };
  }, [term, enabled]);

  async function choose(item: MovieSearchResult) {
    if (item.source === 'demo') return onSelect(item);
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    setError('');
    setBusy('正在读取影片资料和海报…');
    try {
      const data = await movieDetails(item, controller.signal);
      if (!controller.signal.aborted) setSelected(data);
    } catch (reason) {
      if (!controller.signal.aborted) {
        setOnline([]);
        setError((reason as Error).message);
      }
    } finally {
      if (!controller.signal.aborted) setBusy('');
    }
  }

  async function confirm(item: MovieSearchResult) {
    const controller = new AbortController();
    active.current = controller;
    setError('');
    setBusy('正在保存海报…');
    try {
      const posterUrl = item.posterUrl.startsWith('data:') ? item.posterUrl
        : await fetchPoster(item.posterUrl, controller.signal);
      if (!controller.signal.aborted) onSelect({ ...item, posterUrl });
    } catch (reason) {
      if (!controller.signal.aborted) setError((reason as Error).message);
    } finally {
      if (!controller.signal.aborted) setBusy('');
    }
  }

  if (selected) return (
    <section className="p-5 space-y-4 text-xs">
      <div className="flex items-start gap-4">
        <img className="w-28 sm:w-40 aspect-[2/3] object-cover rounded" src={selected.posterUrl} alt="选中海报"
          onError={event => {
            fallback(event.currentTarget, selected.title);
            setError('海报预览失败，请换一版或上传本地图片');
          }} />
        <div className="min-w-0 flex-1">
          <h3 className="font-bold text-lg">{selected.title}</h3>
          <p className="font-serif-display text-sm text-[var(--cv-muted)]">{selected.originalTitle}</p>
          <p className="mt-2 leading-relaxed">{[selected.year, selected.director, selected.genre].filter(Boolean).join(' / ')}</p>
          <p className="mt-5 mb-2 text-[var(--cv-muted)]">{selected.posters?.length
            ? '选择官方海报 · 2∶3' : '暂无官方海报，可使用默认封面或手动上传。'}</p>
          <div className="grid grid-cols-2 sm:grid-cols-5 max-h-48 gap-2 overflow-y-auto">
            {selected.posters?.map((option, i) => (
              <button key={option.id} aria-label={`海报版本 ${i + 1}`}
                aria-pressed={selected.posterUrl === option.fullUrl} disabled={!!busy}
                className="border-2 border-transparent aria-pressed:border-[var(--cv-accent)] rounded p-0.5"
                onClick={() => { setError(''); setSelected({ ...selected, posterUrl: option.fullUrl }); }}>
                <img alt="" loading="lazy" src={option.previewUrl} className="w-full aspect-[2/3] object-cover" />
              </button>
            ))}
          </div>
        </div>
      </div>
      {error && <p role="alert" className="text-[var(--cv-err)]">{error}</p>}
      <div className="flex flex-wrap items-center gap-3 border-t border-[var(--cv-border)] pt-3">
        <button disabled={!!busy} className="mr-auto" onClick={() => { setError(''); setSelected(undefined); }}>返回检索</button>
        <button disabled={!!busy} onClick={() => onManual(selected)}>手动补充 / 上传海报</button>
        <button disabled={!!busy} onClick={() => confirm(selected)}
          className="rounded px-3 py-2 bg-[var(--cv-accent)] text-[var(--cv-btn-fg)]">
          {busy || '确认选用'}
        </button>
      </div>
    </section>
  );

  const notice = !enabled ? '未配置 TMDB Key，可在评分设置中填写。'
    : error || (term && !online.length ? 'TMDB 未找到匹配影片。' : '');
  return (
    <div className="p-5 space-y-3 text-xs">
      <div className="relative">
        <Search size={16} className="absolute left-3 top-3 text-[var(--cv-muted)]" />
        <input autoFocus type="search" value={query} onChange={event => setQuery(event.target.value)}
          placeholder={enabled ? '输入中文或英文片名' : '检索示范片库中的片名、导演或年份'}
          className="cv-input w-full rounded pl-9 pr-3 py-2 text-sm bg-[var(--cv-surface-2)] border border-[var(--cv-border-strong)]" />
      </div>
      <p role="status" className="text-[var(--cv-muted)] leading-relaxed">
        {busy || (online.length ? 'TMDB · 选择电影后可预览海报' : `${notice} 当前显示示范片库，可切换至手动录入。`)}
      </p>
      {!busy && <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[340px] overflow-y-auto pr-1">
        {matches.map(item => (
          <button key={item.externalId} onClick={() => choose(item)}
            className="flex gap-3 items-center min-w-0 p-2 rounded text-left border border-[var(--cv-border)] hover:border-[var(--cv-accent)]">
            <img alt="" className="w-12 shrink-0 aspect-[2/3] rounded object-cover" src={item.posterUrl}
              onError={event => { fallback(event.currentTarget, item.title); }} />
            <span className="min-w-0 space-y-0.5">
              <strong className="block text-sm truncate">{item.title}</strong>
              <span className="block font-serif-display truncate text-[var(--cv-muted)]">{item.originalTitle}</span>
              <span className="block truncate text-[var(--cv-muted)]">{[item.year, item.director].filter(Boolean).join(' / ')}</span>
            </span>
          </button>
        ))}
        {!matches.length && <button className="underline py-4 sm:col-span-2" onClick={() => setQuery('')}>查看全部示范电影</button>}
      </div>}
    </div>
  );
}
