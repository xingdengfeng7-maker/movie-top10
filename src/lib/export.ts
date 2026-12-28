import { downloadBlob } from './image';

export async function exportPng(root: HTMLElement, filename: string) {
  const { toCanvas } = await import('html-to-image');
  const images = Array.from(root.querySelectorAll('img'));
  const ready = images.map(async img => {
    try {
      await img.decode();
      if (!img.naturalWidth) throw new Error();
    } catch {
      throw new Error(`${img.alt}加载失败，请重新上传或更换海报`);
    }
  });
  const signal = AbortSignal.timeout(30000);
  const timeout = new Promise<never>((_, reject) => {
    signal.addEventListener('abort', () => reject(new Error('等待字体或海报超时，请重试')), { once: true });
  });
  await Promise.race([Promise.all([document.fonts.ready, ...ready]), timeout]);
  const width = root.offsetWidth;
  const height = root.offsetHeight;
  if (!root.isConnected || !width || !height) return;
  if (height * 2 > 32767 || width * height * 4 > 64000000) {
    throw new Error('长图尺寸过大，请缩短短评或打印为 PDF');
  }

  let warning = false;
  const canvas = await toCanvas(root, {
    width, height, pixelRatio: 2, skipAutoScale: true,
    onEvent: event => { if (event.type === 'warning') warning = true; },
  }).catch(() => { throw new Error('无法生成长图，请检查海报或打印为 PDF'); });
  if (warning || canvas.width !== width * 2 || canvas.height !== height * 2) {
    throw new Error('海报或字体嵌入失败，请重试或打印为 PDF');
  }
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('图片编码失败，请打印为 PDF');
  if (root.isConnected) downloadBlob(blob, filename);
}
