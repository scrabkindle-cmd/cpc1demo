import React, { useEffect, useState } from 'react';
import { loadFile } from '../utils/files';

interface Props {
  id: string;
  mime: string;
  name: string;
  fallbackText?: string;
}

export const FilePreview: React.FC<Props> = ({ id, mime, name, fallbackText }) => {
  const [url, setUrl] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    let active = true;
    let created = '';
    loadFile(id)
      .catch(() => undefined)
      .then((blob) => {
        if (!active) return;
        if (blob) created = URL.createObjectURL(blob);
        setUrl(created || null);
      });
    return () => {
      active = false;
      if (created) URL.revokeObjectURL(created);
    };
  }, [id]);

  return (
    <div style={{ marginTop: 14, border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden' }}>
      {url && mime.startsWith('image/') ? (
        <img src={url} alt={name} style={{ width: '100%', display: 'block' }} />
      ) : url && mime === 'application/pdf' ? (
        <iframe src={url} title={name} style={{ width: '100%', height: 480, border: 0, display: 'block' }} />
      ) : (
        <div style={{ padding: 20, fontSize: 13, whiteSpace: 'pre-wrap', color: 'var(--text-secondary)' }}>
          {url === undefined
            ? 'Đang mở file…'
            : url
              ? 'Định dạng này không xem trước được, hãy tải về.'
              : fallbackText
                ? `[Dữ liệu mẫu, không có file thật]\n\n${fallbackText}`
                : 'Dữ liệu mẫu, không có file thật.'}
        </div>
      )}
    </div>
  );
};
