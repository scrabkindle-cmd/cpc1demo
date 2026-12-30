import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { checkFile, FILE_ACCEPT, normalizePastedFile } from '../utils/files';
import { formatFileSize } from '../utils/vietnamese';
import { IconPaperclip, IconUpload, IconX } from './Icons';

interface Props {
  files: File[];
  onChange: (files: File[]) => void;
  title?: string;
  hint?: React.ReactNode;
  accept?: string;
  enablePaste?: boolean;
  enableCamera?: boolean;
}

/** Ô chọn, kéo thả, chụp ảnh từ điện thoại hoặc copy & dán ảnh trực tiếp, kiểm tra định dạng và dung lượng ngay khi chọn. */
export const FilePicker: React.FC<Props> = ({
  files,
  onChange,
  title = 'Chọn hoặc kéo thả bản scan vào đây',
  hint,
  accept = FILE_ACCEPT,
  enablePaste = false,
  enableCamera = false,
}) => {
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const filesRef = useRef(files);
  const onChangeRef = useRef(onChange);

  useEffect(() => {
    filesRef.current = files;
    onChangeRef.current = onChange;
  }, [files, onChange]);

  const addFiles = useCallback((picked: File[], fromPaste = false) => {
    if (picked.length === 0) return;
    const normalized = fromPaste ? picked.map((f, idx) => normalizePastedFile(f, idx)) : picked;
    setError(normalized.map(checkFile).filter(Boolean).join(' '));
    const ok = normalized.filter((f) => !checkFile(f));
    if (ok.length > 0) {
      onChangeRef.current([...filesRef.current, ...ok]);
      setNotice(fromPaste ? `Đã dán ${ok.length} ảnh/tệp từ bộ nhớ tạm.` : '');
    }
  }, []);

  const add = useCallback(
    (list: FileList | null) => {
      addFiles(Array.from(list || []), false);
    },
    [addFiles]
  );

  const extractClipboardFiles = (dt: DataTransfer | null): File[] => {
    if (!dt) return [];
    const fromItems: File[] = [];
    if (dt.items) {
      for (const item of Array.from(dt.items)) {
        if (item.kind === 'file') {
          const f = item.getAsFile();
          if (f) fromItems.push(f);
        }
      }
    }
    if (fromItems.length > 0) return fromItems;
    return Array.from(dt.files || []);
  };

  useEffect(() => {
    if (!enablePaste) return;
    const handleWindowPaste = (e: ClipboardEvent) => {
      const pasted = extractClipboardFiles(e.clipboardData);
      if (pasted.length === 0) return;
      e.preventDefault();
      addFiles(pasted, true);
    };
    window.addEventListener('paste', handleWindowPaste);
    return () => window.removeEventListener('paste', handleWindowPaste);
  }, [enablePaste, addFiles]);

  const handlePasteButton = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setError('');
    setNotice('');
    if (!navigator.clipboard || typeof navigator.clipboard.read !== 'function') {
      setNotice('Nhấn Ctrl+V (hoặc Cmd+V trên Mac) để dán ảnh trực tiếp vào khung này.');
      return;
    }
    try {
      const clipItems = await navigator.clipboard.read();
      const pasted: File[] = [];
      let idx = 0;
      for (const item of clipItems) {
        const imgType = item.types.find((t) => t.startsWith('image/'));
        if (!imgType) continue;
        const blob = await item.getType(imgType);
        const f = new File([blob], '', { type: imgType, lastModified: Date.now() });
        pasted.push(normalizePastedFile(f, idx++));
      }
      if (pasted.length === 0) {
        setError('Bộ nhớ tạm hiện không có ảnh. Hãy copy ảnh trước rồi nhấn Dán ảnh hoặc Ctrl+V.');
        return;
      }
      addFiles(pasted, true);
    } catch {
      setNotice('Trình duyệt chưa cấp quyền đọc bộ nhớ tạm — hãy nhấn trực tiếp Ctrl+V (hoặc Cmd+V) để dán ảnh.');
    }
  };

  const previews = useMemo(
    () =>
      files.map((f) => ({
        file: f,
        url: f.type.startsWith('image/') ? URL.createObjectURL(f) : null,
      })),
    [files]
  );

  useEffect(() => {
    return () => {
      previews.forEach((p) => {
        if (p.url) URL.revokeObjectURL(p.url);
      });
    };
  }, [previews]);

  return (
    <div>
      <div
        className="dropzone"
        role="button"
        tabIndex={0}
        style={{
          display: 'block',
          borderColor: dragging ? 'var(--primary)' : undefined,
          background: dragging ? 'var(--primary-soft)' : undefined,
        }}
        onClick={() => fileInputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            fileInputRef.current?.click();
          }
        }}
        onPaste={(e) => {
          const pasted = extractClipboardFiles(e.clipboardData);
          if (pasted.length > 0) {
            e.preventDefault();
            e.stopPropagation();
            addFiles(pasted, true);
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          add(e.dataTransfer.files);
        }}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept={accept}
          style={{ display: 'none' }}
          onChange={(e) => {
            add(e.target.files);
            e.target.value = '';
          }}
        />
        {enableCamera && (
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            style={{ display: 'none' }}
            onChange={(e) => {
              add(e.target.files);
              e.target.value = '';
            }}
          />
        )}
        <div style={{ color: 'var(--primary)', marginBottom: 4 }}><IconUpload size={20} /></div>
        <div style={{ fontWeight: 600, fontSize: 13 }}>{title}</div>
        <div className="form-hint">{hint ?? 'PDF, JPG, PNG, DOCX, XLSX, tối đa 50 MB mỗi file'}</div>

        {(enablePaste || enableCamera) && (
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'center',
              gap: 8,
              marginTop: 10,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => fileInputRef.current?.click()}
            >
              Chọn ảnh / file từ thiết bị
            </button>
            {enableCamera && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => cameraInputRef.current?.click()}
              >
                Chụp ảnh (điện thoại)
              </button>
            )}
            {enablePaste && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handlePasteButton}
              >
                Dán ảnh (Ctrl+V)
              </button>
            )}
          </div>
        )}
      </div>
      {notice && <div className="form-hint" style={{ color: 'var(--emerald)', marginTop: 6 }}>{notice}</div>}
      {error && <div className="form-hint" style={{ color: '#cf1322', marginTop: 6 }}>{error}</div>}
      {previews.map(({ file: f, url }, idx) => (
        <div key={`${f.name}-${idx}`} className="file-row">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
            {url ? (
              <img
                src={url}
                alt={f.name}
                style={{
                  width: 36,
                  height: 36,
                  objectFit: 'cover',
                  borderRadius: 4,
                  border: '1px solid var(--border)',
                  flexShrink: 0,
                }}
              />
            ) : (
              <IconPaperclip size={13} />
            )}
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              <strong>{f.name}</strong> ({formatFileSize(f.size)})
            </span>
          </span>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            title="Bỏ file"
            onClick={() => onChange(files.filter((_, i) => i !== idx))}
          >
            <IconX size={13} />
          </button>
        </div>
      ))}
    </div>
  );
};
