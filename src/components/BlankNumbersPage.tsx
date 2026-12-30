import React, { useMemo, useState } from 'react';
import { DANH_BA_NGUOI_KY } from '../data/mockData';
import { useApp } from '../store/AppContext';
import { exportToExcel, formatDateVN, padNumber } from '../utils/vietnamese';
import { isSunday } from '../utils/chotNgay';
import { IconDownload } from './Icons';
import type { SoTrong } from '../types';

interface FormState {
  ngay_vb: string;
  trich_yeu: string;
  nguoi_ky: string;
  noi_nhan: string;
  ghi_chu: string;
  ky_hieu: string;
  ly_do: string;
}

type Mode = { kind: 'blank'; slot: SoTrong } | { kind: 'sub'; date: string } | { kind: 'manual' } | null;

export const BlankNumbersPage: React.FC<{ onOpenDoc: (id: string) => void }> = ({ onOpenDoc }) => {
  const {
    soVbs, soTrongs, vanBans, config,
    canUseBlankNumbers, canManageBlanks, issueBlankNumber, issueSubNumber, addManualBlanks,
    addToast, canViewBook,
  } = useApp();

  const books = soVbs
    .filter((s) => s.huong === 'DI' && canViewBook(s))
    .sort((a, b) => b.nam - a.nam);
  const [bookId, setBookId] = useState(books[0]?.id || '');
  const [mode, setMode] = useState<Mode>(null);
  const empty: FormState = { ngay_vb: config.ngay_he_thong, trich_yeu: '', nguoi_ky: '', noi_nhan: '', ghi_chu: '', ky_hieu: '', ly_do: '' };
  const [form, setForm] = useState<FormState>(empty);
  const [manualCount, setManualCount] = useState('5');
  const [error, setError] = useState('');

  const book = soVbs.find((s) => s.id === bookId);
  const bookBlanks = useMemo(
    () => soTrongs.filter((s) => s.so_vb_id === bookId).sort((a, b) => a.so - b.so),
    [soTrongs, bookId]
  );
  const byDate = useMemo(() => {
    const m = new Map<string, SoTrong[]>();
    bookBlanks.forEach((s) => m.set(s.ngay_giu, [...(m.get(s.ngay_giu) || []), s]));
    return [...m.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [bookBlanks]);
  const free = bookBlanks.filter((s) => s.trang_thai === 'TRONG');
  const canUse = canUseBlankNumbers();
  const canManage = canManageBlanks();

  const open = (m: Mode) => {
    setError('');
    const date = m?.kind === 'blank' ? m.slot.ngay_giu : m?.kind === 'sub' ? m.date : config.ngay_he_thong;
    setForm({ ...empty, ngay_vb: date });
    setMode(m);
  };

  const submit = () => {
    setError('');
    if (mode?.kind === 'manual') {
      const r = addManualBlanks(bookId, Number(manualCount), form.ly_do);
      if (!r.ok) { setError(r.error || 'Lỗi'); return; }
      addToast(`Đã cách thêm ${r.count} số trống.`, 'success');
      setMode(null);
      return;
    }
    const base = {
      so_vb_id: bookId, ngay_vb: form.ngay_vb, trich_yeu: form.trich_yeu, nguoi_ky: form.nguoi_ky,
      noi_nhan: form.noi_nhan.trim() ? [form.noi_nhan.trim()] : [], ghi_chu: form.ghi_chu, la_mat: false, ky_hieu: form.ky_hieu,
    };
    const r = mode?.kind === 'sub'
      ? issueSubNumber({ ...base, ly_do: form.ly_do })
      : issueBlankNumber({ ...base, so_trong_id: (mode as { slot: SoTrong }).slot.id });
    if (!r.ok) { setError(r.error || 'Lỗi'); return; }
    setMode(null);
    if (r.doc) { addToast(`Đã cấp số ${r.doc.ky_hieu}`, 'success'); onOpenDoc(r.doc.id); }
  };

  const exportUnused = () => {
    const rows: (string | number)[][] = [];
    soTrongs.filter((s) => books.some((b) => b.id === s.so_vb_id) && (s.trang_thai === 'TRONG' || s.trang_thai === 'DA_KHOA')).forEach((s, i) =>
      rows.push([i + 1, soVbs.find((b) => b.id === s.so_vb_id)?.ten || '', padNumber(s.so), 'Số trống không sử dụng', formatDateVN(s.ngay_giu), s.ly_do || ''])
    );
    vanBans.filter((v) => v.trang_thai === 'DA_HUY' && books.some((b) => b.id === v.so_vb_id)).forEach((v) =>
      rows.push([rows.length + 1, soVbs.find((b) => b.id === v.so_vb_id)?.ten || '', padNumber(v.so, v.hau_to), 'Số đã hủy', formatDateVN(v.ngay_vb), v.ly_do])
    );
    exportToExcel(`SoTrong_SoHuy_${config.ngay_he_thong}`, 'Số trống & hủy', ['STT', 'Sổ', 'Số', 'Loại', 'Ngày', 'Lý do'], rows);
  };

  const title =
    mode?.kind === 'manual' ? 'Cách thêm số trống chủ động'
    : mode?.kind === 'sub' ? `Chèn số phụ sau số cuối ngày ${formatDateVN(mode.date)}`
    : mode?.kind === 'blank' ? `Dùng số trống ${padNumber(mode.slot.so)} (ngày ${formatDateVN(mode.slot.ngay_giu)})`
    : '';

  return (
    <div>
      <div className="card">
        <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 className="card-title">Số trống theo ngày</h2>
          <div style={{ display: 'flex', gap: 8 }}>
            <select className="select" value={bookId} onChange={(e) => setBookId(e.target.value)}>
              {books.map((b) => <option key={b.id} value={b.id}>{b.ten}</option>)}
            </select>
            {canManage && <button className="btn btn-primary" onClick={() => open({ kind: 'manual' })}>+ Cách thêm số trống</button>}
            <button className="btn btn-emerald" onClick={exportUnused}><IconDownload size={14} /> Xuất số không dùng &amp; số hủy</button>
          </div>
        </div>
        <div className="card-body">
          <div className="alert alert-info" style={{ marginBottom: 14 }}>
            Sổ <strong>{book?.ten}</strong>: hiện còn <strong>{free.length}</strong> số trống.
          </div>
          {byDate.length === 0 && <div style={{ color: 'var(--text-muted)' }}>Chưa có số trống nào trong sổ này.</div>}
          {byDate.map(([date, list]) => {
            const dayFree = list.filter((s) => s.trang_thai === 'TRONG').length;
            const sunday = isSunday(date);
            return (
              <div
                key={date}
                style={{
                  marginBottom: 14,
                  ...(sunday
                    ? {
                        background: '#fff1f2',
                        border: '1px solid #fecdd3',
                        borderRadius: 8,
                        padding: '10px 12px',
                      }
                    : {}),
                }}
              >
                <div
                  style={{
                    fontSize: 13,
                    fontWeight: 600,
                    marginBottom: 6,
                    display: 'flex',
                    gap: 10,
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    color: sunday ? '#cf1322' : undefined,
                  }}
                >
                  <span>Ngày {formatDateVN(date)}{sunday ? ' (Chủ nhật)' : ''}</span>
                  <span className="form-hint" style={sunday ? { color: '#be123c' } : undefined}>
                    còn {dayFree}/{list.length} số trống
                  </span>
                  {sunday && (
                    <span className="badge badge-rose">Hạn chế lấy số ngày Chủ nhật</span>
                  )}
                  {canManage && dayFree === 0 && date < config.ngay_he_thong && (
                    <button className="btn btn-secondary btn-sm" onClick={() => open({ kind: 'sub', date })}>Hết số trống — chèn số phụ</button>
                  )}
                </div>
                <div className="blank-slot-grid">
                  {list.map((s) =>
                    s.trang_thai === 'TRONG' ? (
                      <button
                        key={s.id}
                        className="blank-slot"
                        style={sunday ? { borderColor: '#fda4af', color: '#cf1322', background: '#fff' } : undefined}
                        disabled={!canUse}
                        title={s.ly_do || (sunday ? 'Hạn chế lấy số ngày Chủ nhật' : '')}
                        onClick={() => open({ kind: 'blank', slot: s })}
                      >
                        {padNumber(s.so)}
                      </button>
                    ) : (
                      <span
                        key={s.id}
                        className="blank-slot used"
                        title={s.van_ban_id ? 'Bấm để xem văn bản' : s.trang_thai === 'DA_KHOA' ? 'Số không sử dụng (đã khóa sổ)' : ''}
                        onClick={() => s.van_ban_id && onOpenDoc(s.van_ban_id)}
                      >
                        {padNumber(s.so)}
                      </span>
                    )
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {mode && (
        <div className="overlay" onClick={() => setMode(null)}>
          <div className="modal modal-lg" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header"><strong>{title}</strong></div>
            <div className="modal-body">
              {error && <div className="alert alert-danger" style={{ marginBottom: 12 }}>{error}</div>}
              {mode.kind === 'manual' ? (
                <div className="form-group">
                  <label className="form-label">Số lượng số trống (tối đa 5 mỗi lần)</label>
                  <input className="input" type="number" min={1} max={5} value={manualCount} onChange={(e) => setManualCount(e.target.value)} />
                </div>
              ) : (
                <>
                  <div className="form-group">
                    <label className="form-label">Ngày văn bản</label>
                    <input className="input" type="date" value={form.ngay_vb} disabled />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Ký hiệu văn bản (để trống = tự điền)</label>
                    <input className="input" value={form.ky_hieu} onChange={(e) => setForm({ ...form, ky_hieu: e.target.value })} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Trích yếu</label>
                    <textarea className="textarea" maxLength={500} value={form.trich_yeu} onChange={(e) => setForm({ ...form, trich_yeu: e.target.value })} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Người ký</label>
                    <select className="select" value={form.nguoi_ky} onChange={(e) => setForm({ ...form, nguoi_ky: e.target.value })}>
                      <option value="">— Chọn người ký —</option>
                      {DANH_BA_NGUOI_KY.map((n) => <option key={n} value={n.split(' — ')[0]}>{n}</option>)}
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Nơi nhận</label>
                    <input
                      className="input"
                      value={form.noi_nhan}
                      onChange={(e) => setForm({ ...form, noi_nhan: e.target.value })}
                      placeholder="VD: Sở Y tế Hà Nội, Cục Quản lý Dược..."
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Ghi chú</label>
                    <input className="input" value={form.ghi_chu} onChange={(e) => setForm({ ...form, ghi_chu: e.target.value })} />
                  </div>
                </>
              )}
              {mode.kind !== 'blank' && (
                <div className="form-group">
                  <label className="form-label">Lý do (bắt buộc)</label>
                  <textarea className="textarea" value={form.ly_do} onChange={(e) => setForm({ ...form, ly_do: e.target.value })} />
                </div>
              )}
            </div>
            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={() => setMode(null)}>Đóng</button>
              <button className="btn btn-primary" onClick={submit}>Xác nhận</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
