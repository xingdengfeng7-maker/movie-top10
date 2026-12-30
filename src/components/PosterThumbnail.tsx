import { useEffect, useRef, useState } from 'react';
import { buildFallbackPoster } from '@/lib/demo-posters';
import { fetchThumbnail } from '@/lib/image';
import { RateLimitError } from '@/lib/tmdbRequests';

interface Pending {
  controller: AbortController;
  result: Promise<Blob>;
  users: number;
}

const pending = new Map<string, Pending>();
const recent = new Map<string, Blob>();

// 共用两个下载名额。排队期间离开的图片不再发出请求。
const queue: (() => void)[] = [];
let running = 0;
async function loadThumbnail(path: string, signal: AbortSignal) {
  if (running >= 2) await new Promise<void>(resolve => queue.push(resolve));
  else running++;
  try {
    signal.throwIfAborted();
    return await fetchThumbnail(path, signal);
  } finally {
    const next = queue.shift();
    if (next) next();
    else running--;
  }
}

// 预览与缩略图列表常同时展示同一张图。最后一个使用者离开才中止下载。
function acquire(path: string) {
  const cached = recent.get(path);
  if (cached) return { result: Promise.resolve(cached), release: () => {} };
  let entry = pending.get(path);
  if (!entry) {
    const controller = new AbortController();
    const result = loadThumbnail(path, controller.signal).then(blob => {
      if (!controller.signal.aborted && blob.size <= 256 * 1024) {
        if (recent.size >= 24) recent.delete(recent.keys().next().value!);
        recent.set(path, blob);
      }
      return blob;
    }).finally(() => {
      if (pending.get(path)?.controller === controller) pending.delete(path);
    });
    entry = { controller, result, users: 0 };
    pending.set(path, entry);
  }
  const current = entry;
  current.users++;
  return {
    result: current.result,
    release: () => {
      if (--current.users === 0 && pending.get(path) === current) {
        pending.delete(path);
        current.controller.abort();
      }
    },
  };
}

interface Props {
  src: string;
  alt: string;
  title: string;
  className: string;
  onRateLimit?: (message: string) => void;
  onFailure?: (message: string) => void;
}

export function PosterThumbnail({ src, alt, title, className, onFailure, onRateLimit }: Props) {
  const ref = useRef<HTMLImageElement>(null);
  const [loaded, setLoaded] = useState<{ path: string; url: string }>();
  const remote = src.startsWith('/tmdb-img/w185/');
  useEffect(() => {
    if (!remote) return;
    let disposed = false;
    let url: string | undefined;
    let request: ReturnType<typeof acquire> | undefined;
    const observer = new IntersectionObserver(entries => {
      if (disposed || request || !entries.some(entry => entry.isIntersecting)) return;
      observer.disconnect();
      request = acquire(src);
      void request.result.then(blob => {
        if (disposed) return;
        url = URL.createObjectURL(blob);
        setLoaded({ path: src, url });
      }).catch(error => {
        if (disposed) return;
        setLoaded({ path: src, url: buildFallbackPoster(title) });
        if (error instanceof RateLimitError) (onRateLimit ?? onFailure)?.(error.message);
        else onFailure?.('海报预览失败，请换一版或上传本地图片');
      });
    });
    observer.observe(ref.current!);
    return () => {
      disposed = true;
      observer.disconnect();
      request?.release();
      if (url) URL.revokeObjectURL(url);
    };
  }, [src, title, remote, onFailure, onRateLimit]);

  return (
    <img
      ref={ref}
      className={className}
      alt={alt}
      src={!remote ? src : loaded?.path === src ? loaded.url : undefined}
      onError={event => {
        if (!event.currentTarget.src.startsWith('blob:')) return;
        recent.delete(src);
        setLoaded({ path: src, url: buildFallbackPoster(title) });
        onFailure?.('海报预览失败，请换一版或上传本地图片');
      }}
    />
  );
}
