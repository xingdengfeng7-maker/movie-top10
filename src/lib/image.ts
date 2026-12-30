import { RateLimitError, requestSignal, tmdbFetch } from './tmdbRequests';

const maxImageBytes = 20 * 1024 * 1024;

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 30000);
}

// 兼容旧备份的手填链接，TMDB 原始地址一律改写为同源地址。
export function normalizePosterUrl(raw: string): string {
  const value = raw.trim();
  if (/^data:image\/[\w.+-]+(?:;charset=[\w-]+)?(?:;base64)?,.+/i.test(value)) return value;
  // 旧备份里的 original、w500 等规格统一换成受限的高清代理地址。
  const legacy = /^\/tmdb-img\/(original|w\d+)\/([\w-]+\.(?:jpe?g|png|webp))$/i.exec(value);
  if (legacy) return '/tmdb-img/' + (legacy[1] === 'w185' ? 'w185/' : 'w780/') + legacy[2];
  try {
    const url = new URL(value);
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return '';
    if (url.hostname === 'image.tmdb.org') {
      return url.pathname.startsWith('/t/p/')
        ? normalizePosterUrl(url.pathname.replace('/t/p/', '/tmdb-img/')) : '';
    }
    return url.href;
  } catch {
    return '';
  }
}

async function decodePoster(src: string) {
  const img = new Image();
  img.src = src;
  await img.decode();
  const { naturalWidth: w, naturalHeight: h } = img;
  if (!w || !h || w * h > 32_000_000 || Math.max(w, h) > 8192) {
    throw new Error('图片尺寸异常');
  }
  return img;
}

export async function checkEmbeddedPoster(src: string) {
  if (src.length > Math.ceil(maxImageBytes * 4 / 3) + 64 ||
    !/^data:image\/(?:png|jpe?g|webp|gif|avif|svg\+xml)(?:;charset=[\w-]+)?(?:;base64)?,/i.test(src)) {
    throw new Error('内嵌图片过大或格式不支持');
  }
  await decodePoster(src);
}

export async function compressPoster(file: Blob): Promise<string> {
  if (!file.type.startsWith('image/') || !file.size) throw new Error('请选择有效图片');
  if (file.size > maxImageBytes) throw new Error('图片超过 20 MB，请先缩小图片');
  const src = URL.createObjectURL(file);
  try {
    const img = await decodePoster(src);
    const scale = Math.min(1, 1500 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error();
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const webp = canvas.toDataURL('image/webp', 0.86);
    if (webp.startsWith('data:image/webp')) return webp;
    const jpeg = canvas.toDataURL('image/jpeg', 0.88);
    if (!jpeg.startsWith('data:image/jpeg')) throw new Error();
    return jpeg;
  } catch {
    throw new Error('图片无法解码或压缩，请换用 JPG、PNG 或 WebP 图片');
  } finally {
    URL.revokeObjectURL(src);
  }
}

async function readImage(response: Response) {
  const type = response.headers.get('content-type') ?? '';
  if (!response.ok || !response.body || !type.startsWith('image/') ||
    Number(response.headers.get('content-length')) > maxImageBytes) {
    await response.body?.cancel();
    throw new Error('海报响应无效');
  }
  const reader = response.body.getReader();
  const chunks: BlobPart[] = [];
  let length = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > maxImageBytes) {
      await reader.cancel();
      throw new Error('海报过大');
    }
    chunks.push(value);
  }
  return new Blob(chunks, { type });
}

export async function fetchThumbnail(path: string, signal: AbortSignal) {
  const response = await tmdbFetch(path, {
    referrerPolicy: 'no-referrer',
    signal: requestSignal(signal, AbortSignal.timeout(10_000)),
  });
  return readImage(response);
}

export async function fetchPoster(src: string, signal?: AbortSignal) {
  const url = normalizePosterUrl(src);
  if (!url) throw new Error('请输入有效的海报图片地址');
  const timeout = AbortSignal.timeout(15000);
  try {
    const load = url.startsWith('/tmdb-img/') ? tmdbFetch : fetch;
    const response = await load(url, {
      credentials: 'omit', referrerPolicy: 'no-referrer',
      signal: signal ? requestSignal(signal, timeout) : timeout,
    });
    return await compressPoster(await readImage(response));
  } catch (error) {
    if (error instanceof RateLimitError) throw error;
    throw new Error('海报下载或解码失败，请换一版海报或上传本地图片');
  }
}
