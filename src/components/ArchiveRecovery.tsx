import { useRef, useState } from 'react';
import { prepareImport, type ImportSource } from '@/lib/importArchive';
import { createInitialSnapshot } from '@/lib/presets';
import { downloadOriginal, recoverSnapshot, type Archive } from '@/lib/storage';

interface Props {
  error: string;
  onRecovered: (archive: Archive) => void;
}

export function ArchiveRecovery({ error, onRecovered }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const button = 'cv-focus cv-btn-secondary px-3 py-1.5 rounded text-xs cursor-pointer';

  const run = async (source: ImportSource | 'reset' | 'download') => {
    if (busy) return;
    setBusy(true);
    setMessage('');
    try {
      if (source === 'download') return await downloadOriginal();
      const snapshot = source === 'reset'
        ? window.confirm('确定重新初始化全部年度档案吗？将保留损坏的原始数据，并从示范榜单重新开始。')
          ? createInitialSnapshot() : null
        : await prepareImport(source);
      if (snapshot) onRecovered(await recoverSnapshot(snapshot));
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : '操作失败，请检查存储权限和剩余空间');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <h1 className="font-serif-display text-base font-bold" style={{ color: 'var(--cv-err)' }}>
        无法加载本地档案
      </h1>
      <p className="text-xs leading-relaxed break-words" style={{ color: 'var(--cv-muted)' }}>
        {error}。原始数据已保留。请先检查浏览器存储权限并重试，或下载原始数据后恢复。
      </p>
      <fieldset disabled={busy} className="flex flex-wrap justify-center gap-2">
        <button className={button} onClick={() => location.reload()}>重新加载</button>
        <button className={button} onClick={() => run('download')}>下载原始数据</button>
        <button className={button} onClick={() => input.current?.click()}>导入 JSON 备份</button>
        <input ref={input} type="file" multiple accept="application/json" hidden onChange={e => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = '';
          if (files.length) void run({ files });
        }} />
        <button className={button} onClick={() => run('checkpoint')}>恢复自动副本</button>
        <button className={button} onClick={() => run('previous')}>恢复导入前副本</button>
        <button className={button} style={{ color: 'var(--cv-err)' }} onClick={() => run('reset')}>
          重新初始化
        </button>
      </fieldset>
      {busy && <p role="status">正在处理档案…</p>}
      {message && <p role="alert" className="text-xs">{message}</p>}
    </div>
  );
}
