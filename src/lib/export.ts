import { downloadBlob } from './image';

export type PngScale = 1 | 2;

export function pngSize(width: number, height: number, scale: PngScale) {
  const w = width * scale;
  const h = height * scale;
  const pixels = w * h;
  return {
    label: `${w} × ${h} px`,
    allowed: w > 0 && h > 0 && Math.max(w, h) <= 32767 && pixels <= 64_000_000,
    // 保守的提示阈值，不假设所有设备的 Canvas 上限相同。
    large: Math.max(w, h) > 16384 || pixels > 16_000_000,
  };
}

// 检查刊头和页脚是否确实绘制了文字。只读两小块，避免复制整幅长图。
function checkCanvas(canvas: HTMLCanvasElement, scale: PngScale) {
  const ctx = canvas.getContext('2d');
  const h = Math.min(96 * scale, canvas.height);
  const w = Math.min(420 * scale, canvas.width);
  if (!ctx) throw new Error('无法创建画布');
  for (const y of [0, canvas.height - h]) {
    const { data } = ctx.getImageData(0, y, w, h);
    let min = 255;
    let max = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 240) continue;
      min = Math.min(min, data[i + 1]);
      max = Math.max(max, data[i + 1]);
    }
    if (max - min < 32) throw new Error('检测到画布空白或内容不完整');
  }
}

async function render(root: HTMLElement, scale: PngScale, signal: AbortSignal) {
  const images = Array.from(root.querySelectorAll('img'));
  const ready = images.map(async img => {
    try {
      await img.decode();
      if (!img.naturalWidth || !img.naturalHeight) throw new Error();
    } catch {
      throw new Error(`${img.alt}加载失败，请重新上传或更换海报`);
    }
  });
  const [{ toCanvas }] = await Promise.all([import('html-to-image'), document.fonts.ready, ...ready]);
  signal.throwIfAborted();
  const width = root.offsetWidth;
  const height = root.offsetHeight;
  const size = pngSize(width, height, scale);
  if (!root.isConnected || !size.allowed) throw new Error('长图尺寸超限或预览不可用');

  let warning = false;
  const canvas = await toCanvas(root, {
    width, height, pixelRatio: scale, skipAutoScale: true, signal,
    onEvent: event => { if (event.type === 'warning') warning = true; },
  }).catch(() => { throw new Error('无法生成长图，请检查海报和可用内存'); });
  try {
    signal.throwIfAborted();
    if (warning || canvas.width !== width * scale || canvas.height !== height * scale) {
      throw new Error('图像尺寸不符，或海报、字体嵌入失败');
    }
    checkCanvas(canvas, scale);
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'));
    signal.throwIfAborted();
    if (!blob?.size || blob.type !== 'image/png') throw new Error('图片编码失败');
    if (!root.isConnected || root.offsetWidth !== width || root.offsetHeight !== height) {
      throw new Error('预览尺寸已变化，请在页面稳定后重新导出');
    }
    return blob;
  } finally {
    canvas.width = canvas.height = 0;
  }
}

export async function exportPng(root: HTMLElement, filename: string, scale: PngScale, cancel: AbortSignal) {
  const deadline = new AbortController();
  const timer = window.setTimeout(() => deadline.abort(new Error('生成长图超时')), 45_000);
  const abort = () => deadline.abort(cancel.reason);
  if (cancel.aborted) abort();
  else cancel.addEventListener('abort', abort, { once: true });
  const signal = deadline.signal;
  let stop: () => void;
  const interrupted = new Promise<never>((_, reject) => {
    stop = () => reject(signal.reason);
    signal.addEventListener('abort', stop, { once: true });
  });
  try {
    signal.throwIfAborted();
    // 解码和 toBlob 不接受 AbortSignal。超时或退出后，即使它们随后成功也不触发下载。
    const blob = await Promise.race([render(root, scale, signal), interrupted]);
    signal.throwIfAborted();
    downloadBlob(blob, filename);
  } finally {
    clearTimeout(timer);
    cancel.removeEventListener('abort', abort);
    signal.removeEventListener('abort', stop!);
  }
}
