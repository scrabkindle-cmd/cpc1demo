import React, { useState } from 'react';
import { checkFile, FILE_ACCEPT } from '../utils/files';
import { formatFileSize } from '../utils/vietnamese';
import { IconPaperclip, IconUpload, IconX } from './Icons';

interface Props {
  files: File[];
  onChange: (files: File[]) => void;
  title?: string;
  hint?: React.ReactNode;
}

/** Ô chọn hoặc kéo thả file scan, kiểm tra định dạng và dung lượng ngay khi chọn. */
export const FilePicker: React.FC<Props> = ({ files, onChange, title = 'Chọn hoặc kéo thả bản scan vào đây', hint }) => {
  const [error, setError] = useState('');

  const add = (list: FileList | null) => {
    const picked = Array.from(list || []);
    setError(picked.map(checkFile).filter(Boolean).join(' '));
    const ok = picked.filter((f) => !checkFile(f));
    if (ok.length > 0) onChange([...files, ...ok]);
  };

  return (
    <div>
      <label
        className="dropzone"
        style={{ display: 'block' }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          add(e.dataTransfer.files);
        }}
      >
        <input
          type="file"
          multiple
          accept={FILE_ACCEPT}
          style={{ display: 'none' }}
          onChange={(e) => {
            add(e.target.files);
            e.target.value = '';
          }}
        />
        <div style={{ color: 'var(--primary)', marginBottom: 4 }}><IconUpload size={20} /></div>
        <div style={{ fontWeight: 600, fontSize: 13 }}>{title}</div>
        <div className="form-hint">{hint ?? 'PDF, JPG, PNG, DOCX, XLSX, tối đa 50 MB mỗi file'}</div>
      </label>
      {error && <div className="form-hint" style={{ color: '#cf1322', marginTop: 6 }}>{error}</div>}
      {files.map((f, idx) => (
        <div key={`${f.name}-${idx}`} className="file-row">
          <span><IconPaperclip size={13} /> <strong>{f.name}</strong> ({formatFileSize(f.size)})</span>
          <button type="button" className="btn btn-ghost btn-sm" title="Bỏ file" onClick={() => onChange(files.filter((_, i) => i !== idx))}>
            <IconX size={13} />
          </button>
        </div>
      ))}
    </div>
  );
};
