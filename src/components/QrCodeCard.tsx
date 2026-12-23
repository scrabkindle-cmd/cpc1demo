import React, { useMemo } from 'react';
import { generateQrMatrix, qrMatrixToSvg } from '../utils/qr';
import { IconDownload } from './Icons';

interface Props {
  /** Nội dung mã QR, đúng bằng mã hồ sơ để máy quét điền thẳng vào ô tìm kiếm. */
  ma: string;
  /** Các dòng in kèm trên nhãn. */
  dong: [string, string][];
}

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const QrCodeCard: React.FC<Props> = ({ ma, dong }) => {
  const matrix = useMemo(() => generateQrMatrix(ma), [ma]);

  const taiPng = () => {
    const scale = 10;
    const size = (matrix.length + 8) * scale;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size + 34;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#000000';
    matrix.forEach((row, y) => row.forEach((dark, x) => dark && ctx.fillRect((x + 4) * scale, (y + 4) * scale, scale, scale)));
    ctx.font = 'bold 24px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(ma, size / 2, size + 10);
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `QR_${ma}.png`;
    a.click();
  };

  const inNhan = () => {
    const win = window.open('', '_blank', 'width=460,height=360');
    if (!win) return;
    win.document.write(`<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>Nhãn ${esc(ma)}</title><style>
      body{font-family:system-ui,sans-serif;margin:12px}
      .label{border:1px solid #000;padding:10px 12px;display:flex;gap:12px;align-items:center;width:90mm}
      .code{font-size:18px;font-weight:700}.meta{font-size:11px;line-height:1.45}
      @media print{body{margin:0}}</style></head><body><div class="label">${qrMatrixToSvg(matrix, 110)}
      <div class="meta"><div class="code">${esc(ma)}</div>${dong.map(([k, v]) => `<div>${esc(k)}: ${esc(v)}</div>`).join('')}</div>
      </div><script>window.onload=function(){window.print()}</script></body></html>`);
    win.document.close();
  };

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
      <div
        role="img"
        aria-label={`Mã QR ${ma}`}
        style={{ border: '1px solid var(--border)', borderRadius: 8, padding: 4, lineHeight: 0, flexShrink: 0 }}
        dangerouslySetInnerHTML={{ __html: qrMatrixToSvg(matrix, 112) }}
      />
      <div>
        <div className="tabular" style={{ fontSize: 17, fontWeight: 700 }}>{ma}</div>
        <div className="form-hint">Dán nhãn lên bìa hoặc gáy hồ sơ. Khi nhập, mượn, trả: quét mã vào ô tìm kiếm để mở đúng hồ sơ.</div>
        <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={inNhan}>In nhãn dán</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={taiPng}><IconDownload size={13} /> Tải ảnh QR</button>
        </div>
      </div>
    </div>
  );
};
