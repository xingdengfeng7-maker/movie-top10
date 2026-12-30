import { useRef, useState } from 'react';
import { downloadBackup, type BackupFile, type planBackup } from '@/lib/backup';
import { Modal } from './Modal';

interface Props {
  plan: ReturnType<typeof planBackup>;
  themeClass: string;
  onClose: () => void;
  onMerge: (files: File[]) => void;
}

const sizeLabel = (size: number) => size < 1024 * 1024
  ? Math.ceil(size / 1024) + ' KB' : (size / 1024 / 1024).toFixed(2) + ' MB';

export function BackupModal({ plan, themeClass, onClose, onMerge }: Props) {
  const full = plan.full;
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  const [requested, setRequested] = useState<string[]>([]);
  function save(file: BackupFile) {
    try {
      downloadBackup(file);
      setRequested(prev => prev.includes(file.name) ? prev : [...prev, file.name]);
      setError('');
    } catch {
      setError('无法生成文件，请检查可用内存或尝试分年备份。');
    }
  }
  return (
    <Modal themeClass={themeClass} titleId="backup-title" onClose={onClose}>
      <div className="modal-panel max-w-md text-sm">
        <div className="overflow-y-auto p-5 space-y-4">
          <h2 className="font-serif-display text-lg font-bold" id="backup-title">分年备份与合并</h2>
          <p>全部年度约 {sizeLabel(plan.size)}，单个文件上限 128 MB。
            {!plan.full ? '已自动分卷，请逐一下载并核对文件。' : '大档案建议按年度备份。'}
          </p>
          {full && (
            <button className="cv-focus cv-btn-secondary rounded px-3 py-2" onClick={() => save(full)}>
              备份全部年度
            </button>
          )}
          <div className="space-y-2">
            {plan.years.map(file => (
              <button key={file.name} className="w-full cv-focus cv-btn-secondary rounded px-3 py-2 flex justify-between gap-2"
                onClick={() => save(file)}>
                <span>{'format' in file.data
                  ? file.data.snapshot.activeYear + ' 年 · 双榜名次 ' + (file.data.start + 1) + '–' + file.data.end
                  : '备份 ' + file.data.activeYear + ' 年'}</span>
                <span className="tnum">{requested.includes(file.name) ? '已请求下载' : '约 ' + sizeLabel(file.size)}</span>
              </button>
            ))}
          </div>
          {error && <p role="alert">{error}</p>}
          <p>合并时可多选年度文件。同一年拆成多卷时请一次选齐（1–10 为十佳，11–20 为十烂）。确认后覆盖同年双榜，保留其他年度和当前设置。</p>
          <input ref={input} type="file" multiple hidden accept=".json,application/json" onChange={event => {
            const files = Array.from(event.target.files ?? []);
            event.target.value = '';
            if (files.length) onMerge(files);
          }} />
          <div className="flex gap-2 justify-end">
            <button className="cv-focus cv-btn-secondary rounded px-3 py-2" onClick={onClose}>关闭</button>
            <button className="cv-focus cv-btn-primary rounded px-3 py-2" onClick={() => input.current?.click()}>
              合并年度备份
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
