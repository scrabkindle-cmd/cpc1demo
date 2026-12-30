import React, { useRef, useState } from 'react';
import { useApp } from '../store/AppContext';
import { StatusBadge } from './StatusBadge';
import { IconCopy, IconDownload, IconEdit, IconEye, IconLock, IconUpload, IconX } from './Icons';
import { downloadStored } from '../utils/download';
import { FILE_ACCEPT } from '../utils/files';
import { formatDateTimeVN, formatDateVN, formatFileSize, padNumber } from '../utils/vietnamese';
import { FilePreview } from './FilePreview';

export const DocumentDetailDrawer: React.FC<{
  docId: string;
  hideOriginalRecord?: boolean;
  onClose: () => void;
  onOpenHoSo: (hoSoId: string) => void;
  onNhapHoSo: (docId: string) => void;
}> = ({ docId, hideOriginalRecord = false, onClose, onOpenHoSo, onNhapHoSo }) => {
  const {
    vanBans, soVbs, attachments, logs, canViewDoc, canEditDoc, canCancelDoc,
    hoSoGocs, canManageHoSoGoc, canViewHoSo, updateDocument, cancelDocument, uploadAttachments, addToast,
  } = useApp();
  const doc = vanBans.find((v) => v.id === docId);
  const fileRef = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState<'info' | 'files' | 'history'>('info');
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ ngay_vb: '', ngay_den: '', trich_yeu: '', nguoi_ky: '', noi_gui: '', noi_nhan: '', ghi_chu: '' });
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [previewId, setPreviewId] = useState<string | null>(null);

  if (!doc) return null;
  if (!canViewDoc(doc)) {
    return (
      <div className="drawer-overlay" onClick={onClose}>
        <div className="drawer" onClick={(e) => e.stopPropagation()}>
          <div className="drawer-body">
            <div className="alert alert-danger">Bạn không có quyền xem văn bản này.</div>
            <button className="btn btn-secondary" onClick={onClose}>Đóng</button>
          </div>
        </div>
      </div>
    );
  }

  const book = soVbs.find((s) => s.id === doc.so_vb_id);
  const isDateLocked = book?.huong === 'DI' && doc.so > 0;
  const files = attachments.filter((a) => a.van_ban_id === doc.id).sort((a, b) => b.phien_ban - a.phien_ban);
  const history = logs.filter((l) => l.doi_tuong_id === doc.id);
  const preview = files.find((f) => f.id === previewId);
  const hoSo = hoSoGocs.find((h) => h.van_ban_id === doc.id && canViewHoSo(h));

  const startEdit = () => {
    setForm({
      ngay_vb: doc.ngay_vb, ngay_den: doc.ngay_den || '', trich_yeu: doc.trich_yeu, nguoi_ky: doc.nguoi_ky, noi_gui: doc.noi_gui,
      noi_nhan: doc.noi_nhan.join('; '), ghi_chu: doc.ghi_chu,
    });
    setEditing(true);
  };

  const save = () => {
    if (!form.trich_yeu.trim() || !form.nguoi_ky.trim()) {
      addToast('Trích yếu và người ký là bắt buộc.', 'error');
      return;
    }
    if (form.trich_yeu.length > 500) {
      addToast('Trích yếu tối đa 500 ký tự.', 'error');
      return;
    }
    const r = updateDocument(doc.id, {
      ...(isDateLocked ? {} : { ngay_vb: form.ngay_vb }),
      ...(book?.huong === 'DEN' && form.ngay_den ? { ngay_den: form.ngay_den } : {}),
      trich_yeu: form.trich_yeu.trim(),
      nguoi_ky: form.nguoi_ky.trim(),
      noi_gui: form.noi_gui.trim(),
      noi_nhan: form.noi_nhan.split(';').map((s) => s.trim()).filter(Boolean),
      ghi_chu: form.ghi_chu,
    });
    if (!r.ok) addToast(r.error || 'Lỗi', 'error');
    else setEditing(false);
  };

  const doCancel = () => {
    const r = cancelDocument(doc.id, cancelReason);
    if (!r.ok) addToast(r.error || 'Lỗi', 'error');
    else { setCancelOpen(false); setCancelReason(''); }
  };

  const onFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const list = Array.from(e.target.files || []);
    e.target.value = '';
    if (list.length === 0) return;
    const r = await uploadAttachments(doc, list);
    if (!r.ok) addToast(r.error || 'Tải lên thất bại', 'error');
    else setTab('files');
  };

  const row = (label: string, value: React.ReactNode) => (
    <div style={{ display: 'grid', gridTemplateColumns: '150px 1fr', gap: 8, padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
      <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>{label}</div>
      <div style={{ fontSize: 13.5 }}>{value || '—'}</div>
    </div>
  );

  return (
    <div className="drawer-overlay" onClick={onClose}>
      <div className="drawer" style={{ maxWidth: 780 }} onClick={(e) => e.stopPropagation()}>
        <div className="drawer-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{book?.ten || doc.danh_muc}</div>
            <h2 style={{ margin: '2px 0 6px', fontSize: 20 }}>
              {book?.huong === 'DEN' && `Số đến ${padNumber(doc.so)}/${book.nam} · `}{doc.ky_hieu}
              <button
                className="icon-btn"
                title="Sao chép số, ký hiệu"
                style={{ marginLeft: 8 }}
                onClick={() => { navigator.clipboard?.writeText(doc.ky_hieu); addToast('Đã sao chép ký hiệu.', 'success'); }}
              >
                <IconCopy size={14} />
              </button>
            </h2>
            <StatusBadge status={doc.trang_thai} />
            {doc.la_so_trong && <span className="badge badge-blue" style={{ marginLeft: 6 }}>Số trống</span>}
            {doc.la_mat && <span className="badge badge-rose" style={{ marginLeft: 6 }}>Mật</span>}
          </div>
          <button className="icon-btn" onClick={onClose}><IconX size={18} /></button>
        </div>

        <div className="drawer-body">
          <div className="tabs">
            <button className={`tab-btn ${tab === 'info' ? 'active' : ''}`} onClick={() => setTab('info')}>Thông tin</button>
            <button className={`tab-btn ${tab === 'files' ? 'active' : ''}`} onClick={() => setTab('files')}>File ({files.length})</button>
            <button className={`tab-btn ${tab === 'history' ? 'active' : ''}`} onClick={() => setTab('history')}>Lịch sử ({history.length})</button>
          </div>

          {tab === 'info' && !editing && (
            <div>
              {doc.so > 0 && row('Số văn bản', `${padNumber(doc.so, doc.hau_to)}/${book?.nam ?? doc.ngay_vb.slice(0, 4)}`)}
              {doc.thu_muc_luu && row('Thư mục lưu', <code>/{doc.thu_muc_luu}</code>)}
              {row('Loại văn bản', doc.loai_vb_ten)}
              {row('Ngày văn bản', formatDateVN(doc.ngay_vb))}
              {doc.ngay_den && row('Ngày đến', formatDateVN(doc.ngay_den))}
              {row('Trích yếu', doc.trich_yeu)}
              {row('Người ký', doc.nguoi_ky)}
              {doc.noi_gui && row('Nơi gửi', doc.noi_gui)}
              {row(book?.huong === 'DEN' ? 'Bộ phận xử lý' : 'Nơi nhận', doc.noi_nhan.join(', '))}
              {row('Ghi chú', doc.ghi_chu)}
              {row('Lý do', doc.ly_do)}
              {row('Người tạo', doc.nguoi_tao_ten)}
              {row('Ngày tạo', formatDateTimeVN(doc.ngay_tao))}
              {!hideOriginalRecord && (hoSo || canManageHoSoGoc()) && doc.trang_thai !== 'DA_HUY' && row('Bản cứng gốc', hoSo ? (
                <button className="btn btn-secondary btn-sm" onClick={() => onOpenHoSo(hoSo.id)}>Mở hồ sơ {hoSo.ma_ho_so}</button>
              ) : (
                <button className="btn btn-secondary btn-sm" onClick={() => onNhapHoSo(doc.id)}>Nhập kho hồ sơ gốc</button>
              ))}
              <div className="alert alert-info" style={{ marginTop: 14 }}>
                Số và ngày văn bản đã cấp không được sửa. Nếu sai, hãy hủy và lấy số khác.
              </div>
            </div>
          )}

          {tab === 'info' && editing && (
            <div className="form-grid" style={{ gridTemplateColumns: '1fr' }}>
              <div className="form-group">
                <label className="form-label">
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    Ngày văn bản
                    {isDateLocked && <IconLock size={12} />}
                  </span>
                  {isDateLocked && (
                    <span className="form-hint">
                      Số đã cấp — ngày đã khóa, không thể chỉnh sửa
                    </span>
                  )}
                </label>
                <input
                  type="date"
                  className="input tabular"
                  value={form.ngay_vb}
                  disabled={isDateLocked}
                  onChange={(e) => setForm({ ...form, ngay_vb: e.target.value })}
                />
              </div>
              {book?.huong === 'DEN' && (
                <div className="form-group">
                  <label className="form-label">Ngày đến</label>
                  <input
                    type="date"
                    className="input tabular"
                    value={form.ngay_den}
                    onChange={(e) => setForm({ ...form, ngay_den: e.target.value })}
                  />
                </div>
              )}
              <div className="form-group">
                <label className="form-label">Trích yếu ({form.trich_yeu.length}/500)</label>
                <textarea className="textarea" maxLength={500} value={form.trich_yeu} onChange={(e) => setForm({ ...form, trich_yeu: e.target.value })} />
              </div>
              <div className="form-group">
                <label className="form-label">Người ký</label>
                <input className="input" value={form.nguoi_ky} onChange={(e) => setForm({ ...form, nguoi_ky: e.target.value })} />
              </div>
              {book?.huong === 'DEN' && (
                <div className="form-group">
                  <label className="form-label">Nơi gửi</label>
                  <input className="input" value={form.noi_gui} onChange={(e) => setForm({ ...form, noi_gui: e.target.value })} />
                </div>
              )}
              <div className="form-group">
                <label className="form-label">Nơi nhận (ngăn cách bằng dấu ;)</label>
                <input className="input" value={form.noi_nhan} onChange={(e) => setForm({ ...form, noi_nhan: e.target.value })} />
              </div>
              <div className="form-group">
                <label className="form-label">Ghi chú</label>
                <textarea className="textarea" value={form.ghi_chu} onChange={(e) => setForm({ ...form, ghi_chu: e.target.value })} />
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button className="btn btn-primary" onClick={save}>Lưu thay đổi</button>
                <button className="btn btn-ghost" onClick={() => setEditing(false)}>Hủy</button>
              </div>
            </div>
          )}

          {tab === 'files' && (
            <div>
              {canEditDoc(doc) && (
                <div style={{ marginBottom: 14 }}>
                  <input ref={fileRef} type="file" multiple hidden accept={FILE_ACCEPT} onChange={onFiles} />
                  <button className="btn btn-primary" onClick={() => fileRef.current?.click()}>
                    <IconUpload size={15} /> Tải bản mới lên
                  </button>
                  <span className="form-hint" style={{ marginLeft: 10 }}>PDF, JPG, PNG, DOCX, XLSX · tối đa 50 MB · giữ phiên bản cũ</span>
                </div>
              )}
              {files.length === 0 && <div className="alert alert-warning">Chưa có file scan nào.</div>}
              {files.map((f) => (
                <div key={f.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 0', borderBottom: '1px solid var(--border)' }}>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 13.5 }}>{f.ten_file}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      Phiên bản {f.phien_ban}{f === files[0] ? ' (mới nhất)' : ''} · {formatFileSize(f.kich_thuoc)} · {f.nguoi_tai_ten} · {formatDateTimeVN(f.ngay_tai)}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <button className="btn btn-ghost btn-sm" onClick={() => setPreviewId(previewId === f.id ? null : f.id)}><IconEye size={14} /> Xem</button>
                    <button className="btn btn-ghost btn-sm" onClick={async () => { if (!(await downloadStored(f))) addToast('Dữ liệu mẫu, không có file thật để tải.', 'warning'); }}><IconDownload size={14} /> Tải</button>
                  </div>
                </div>
              ))}
              {preview && <FilePreview key={preview.id} id={preview.id} mime={preview.loai_mime} name={preview.ten_file} fallbackText={preview.noi_dung_xem_truoc} />}
            </div>
          )}

          {tab === 'history' && (
            <div>
              {history.length === 0 && <div style={{ color: 'var(--text-muted)' }}>Chưa có lịch sử.</div>}
              {history.map((l) => (
                <div key={l.id} style={{ padding: '10px 0', borderBottom: '1px solid var(--border)' }}>
                  <div style={{ fontSize: 13.5, fontWeight: 600 }}>{l.mo_ta}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{l.nguoi_dung_ten} · {formatDateTimeVN(l.thoi_gian)}</div>
                  {l.hanh_dong === 'SUA_VAN_BAN' && l.du_lieu_cu && l.du_lieu_moi && (
                    <div style={{ fontSize: 12.5, marginTop: 4 }}>
                      {Object.keys(l.du_lieu_moi).map((k) => (
                        <div key={k}>
                          <code>{k}</code>: <s style={{ color: '#be123c' }}>{JSON.stringify(l.du_lieu_cu![k])}</s> → <span style={{ color: '#047857' }}>{JSON.stringify(l.du_lieu_moi![k])}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="drawer-footer" style={{ display: 'flex', gap: 8, justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', gap: 8 }}>
            {canEditDoc(doc) && tab === 'info' && !editing && (
              <button className="btn btn-secondary" onClick={startEdit}><IconEdit size={14} /> Sửa thông tin</button>
            )}
          </div>
          {canCancelDoc() && doc.trang_thai !== 'DA_HUY' && (
            <button className="btn btn-danger" onClick={() => setCancelOpen(true)}>Hủy số</button>
          )}
        </div>
      </div>

      {cancelOpen && (
        <div className="overlay" style={{ zIndex: 60 }} onClick={(e) => e.stopPropagation()}>
          <div className="modal">
            <div className="modal-header"><strong>Hủy số {doc.ky_hieu}</strong></div>
            <div className="modal-body">
              <div className="alert alert-warning">Số bị hủy được giữ nguyên bản ghi và không tự cấp lại cho văn bản khác.</div>
              <label className="form-label" style={{ marginTop: 12 }}>Lý do hủy (bắt buộc)</label>
              <textarea className="textarea" value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} />
            </div>
            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={() => setCancelOpen(false)}>Đóng</button>
              <button className="btn btn-danger" onClick={doCancel}>Xác nhận hủy</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

