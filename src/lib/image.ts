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

export async function compressPoster(file: Blob): Promise<string> {
  if (!file.type.startsWith('image/') || !file.size) throw new Error('请选择有效图片');
  if (file.size > 20 * 1024 * 1024) throw new Error('图片超过 20 MB，请先缩小图片');
  const src = URL.createObjectURL(file);
  const img = new Image();
  try {
    img.src = src;
    await img.decode();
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

export async function fetchPoster(src: string, signal?: AbortSignal) {
  const url = normalizePosterUrl(src);
  if (!url) throw new Error('请输入有效的海报图片地址');
  const timeout = AbortSignal.timeout(15000);
  try {
    const response = await fetch(url, {
      credentials: 'omit', referrerPolicy: 'no-referrer',
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    if (!response.ok) throw new Error();
    return await compressPoster(await response.blob());
  } catch {
    throw new Error('海报下载或解码失败，请换一版海报或上传本地图片');
  }
}
