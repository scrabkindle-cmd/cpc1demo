import React from 'react';
import { useApp } from '../store/AppContext';
import type { ActiveTab } from '../types';
import { hanTraText, nguoiDangGiu, soNgayConLai } from '../utils/hoSo';
import { diffDays, formatDateVN, padNumber } from '../utils/vietnamese';
import {
  IconAlert,
  IconBookmark,
  IconClock,
  IconFileText,
  IconInbox,
  IconLock,
  IconSend,
  IconUpload,
} from './Icons';
import { StatusBadge } from './StatusBadge';

interface Props {
  onNavigate: (tab: ActiveTab) => void;
  onOpenDoc: (docId: string) => void;
  onOpenHoSo: (hoSoId: string) => void;
}

export const DashboardPage: React.FC<Props> = ({ onNavigate, onOpenDoc, onOpenHoSo }) => {
  const {
    currentUser,
    vanBans,
    soVbs,
    soTrongs,
    attachments,
    config,
    canViewDoc,
    canRegisterIncoming,
    canUseBlankNumbers,
    hoSoGocs,
    phieuMuonTras,
    canViewHoSo,
  } = useApp();

  if (!currentUser) return null;

  const visibleDocs = vanBans.filter(canViewDoc);
  const bookMap = new Map(soVbs.map((b) => [b.id, b]));

  const outgoingDocs = visibleDocs.filter((v) => bookMap.get(v.so_vb_id)?.huong === 'DI');
  const incomingDocs = visibleDocs.filter((v) => bookMap.get(v.so_vb_id)?.huong === 'DEN');

  // Pending scan outgoing docs
  const missingScanDocs = outgoingDocs
    .filter((v) => {
      if (v.trang_thai !== 'DA_CAP_SO') return false;
      const hasFile = attachments.some((a) => a.van_ban_id === v.id);
      return !hasFile;
    })
    .map((v) => {
      const days = diffDays(config.ngay_he_thong, v.ngay_vb);
      const overdue = days - config.so_ngay_nhac_scan;
      return { doc: v, daysSince: days, overdueDays: overdue > 0 ? days : 0 };
    })
    .sort((a, b) => b.daysSince - a.daysSince);

  const overdueCount = missingScanDocs.filter((x) => x.overdueDays > 0).length;

  // Incoming docs awaiting processing
  const pendingIncoming = incomingDocs.filter((v) => v.trang_thai === 'DA_CAP_SO');

  // Hồ sơ gốc quá hạn / gần hạn trả
  const canhBaoHoSo = phieuMuonTras
    .filter((p) => p.trang_thai === 'DANG_MUON')
    .map((p) => ({ p, hs: hoSoGocs.find((h) => h.id === p.ho_so_id), conLai: soNgayConLai(p, config.ngay_he_thong) }))
    .filter((x) => x.hs && canViewHoSo(x.hs) && x.conLai <= config.so_ngay_nhac_tra)
    .sort((a, b) => a.conLai - b.conLai);

  // Available blanks
  const availableBlanks = soTrongs.filter((s) => s.trang_thai === 'TRONG').length;

  return (
    <div>
      {/* Hero Banner with 2 Primary Actions */}
      <div className="hero-banner">
        <div>
          <h2 className="hero-title">
            Xin chào, {currentUser.ho_ten}
          </h2>
          <p className="hero-sub">
            {config.ten_cong_ty} · Hôm nay {formatDateVN(config.ngay_he_thong)}. Chọn thao tác nhanh bên phải để cấp số tự động hoặc tra cứu hồ sơ lưu trữ.
          </p>
        </div>
        <div className="hero-actions">
          {(currentUser.vai_tro === 'NHAN_VIEN' || currentUser.vai_tro === 'VAN_THU') && (
            <button
              className="btn btn-primary"
              onClick={() => onNavigate('issue-outgoing')}
            >
              <IconSend size={18} />
              Lấy số văn bản đi
            </button>
          )}
          {canRegisterIncoming() && (
            <button
              className="btn btn-secondary"
              onClick={() => onNavigate('issue-incoming')}
            >
              <IconInbox size={18} />
              Vào sổ văn bản đến
            </button>
          )}
          <button
            className="btn btn-secondary"
            onClick={() => onNavigate('documents')}
          >
            <IconFileText size={18} />
            Tra cứu nhanh
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div>
            <div className="kpi-label">Văn bản đi (được phép xem)</div>
            <div className="kpi-value tabular">{outgoingDocs.length}</div>
            <div className="kpi-sub">
              {outgoingDocs.filter((v) => v.trang_thai === 'DA_CO_SCAN').length} đã có scan ·{' '}
              {outgoingDocs.filter((v) => v.trang_thai === 'DA_HUY').length} đã hủy
            </div>
          </div>
          <div className="kpi-icon" style={{ background: '#eff6ff', color: '#2563eb' }}>
            <IconSend size={20} />
          </div>
        </div>

        <div className="kpi-card">
          <div>
            <div className="kpi-label">Văn bản chưa có bản scan</div>
            <div className="kpi-value tabular" style={{ color: overdueCount > 0 ? '#e11d48' : undefined }}>
              {missingScanDocs.length}
            </div>
            <div className="kpi-sub">
              {overdueCount > 0
                ? `${overdueCount} văn bản quá hạn > ${config.so_ngay_nhac_scan} ngày`
                : 'Không có văn bản quá hạn'}
            </div>
          </div>
          <div className="kpi-icon" style={{ background: '#fff1f2', color: '#e11d48' }}>
            <IconAlert size={20} />
          </div>
        </div>

        <div className="kpi-card">
          <div>
            <div className="kpi-label">Văn bản đến chưa có bản scan</div>
            <div className="kpi-value tabular">{pendingIncoming.length}</div>
            <div className="kpi-sub">Tổng {incomingDocs.length} văn bản đến</div>
          </div>
          <div className="kpi-icon" style={{ background: '#ecfdf5', color: '#059669' }}>
            <IconInbox size={20} />
          </div>
        </div>

        <div className="kpi-card">
          <div>
            <div className="kpi-label">Số trống khả dụng</div>
            <div className="kpi-value tabular">{availableBlanks}</div>
            <div className="kpi-sub">
              {canUseBlankNumbers() ? (
                <span
                  style={{ color: '#2563eb', cursor: 'pointer', fontWeight: 600 }}
                  onClick={() => onNavigate('blank-numbers')}
                >
                  Xem & lấy số trống →
                </span>
              ) : (
                'Chừa tự động mỗi ngày'
              )}
            </div>
          </div>
          <div className="kpi-icon" style={{ background: '#f5f3ff', color: '#7c3aed' }}>
            <IconBookmark size={20} />
          </div>
        </div>
      </div>

      {canhBaoHoSo.length > 0 && (
        <div className="card" style={{ marginBottom: 14 }}>
          <div className="card-header">
            <h3 className="card-title"><IconAlert size={18} /> Hồ sơ gốc đến hạn trả</h3>
            <button className="btn btn-ghost btn-sm" onClick={() => onNavigate('original-records')}>Xem tất cả →</button>
          </div>
          <div className="table-wrap">
            <table className="table">
              <tbody>
                {canhBaoHoSo.map(({ p, hs, conLai }) => (
                  <tr key={p.id} style={{ cursor: 'pointer' }} onClick={() => onOpenHoSo(hs!.id)}>
                    <td className="tabular" style={{ whiteSpace: 'nowrap' }}><strong>{hs!.ma_ho_so}</strong></td>
                    <td>{hs!.ten_ho_so}</td>
                    <td>{nguoiDangGiu(p).ten}, {nguoiDangGiu(p).bo_phan}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <span className={`badge ${conLai < 0 ? 'badge-rose' : 'badge-amber'}`}>{hanTraText(conLai)}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Việc cần làm: 2 columns */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))',
          gap: 20,
          marginBottom: 22,
        }}
      >
        {/* Column 1: Văn bản đi chưa có bản scan */}
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">
              <IconClock size={18} />
              Văn bản đi chưa có bản scan
              <span className="badge badge-amber">{missingScanDocs.length}</span>
            </h3>
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              Nhắc sau {config.so_ngay_nhac_scan} ngày
            </span>
          </div>
          <div className="card-body" style={{ padding: 0 }}>
            {missingScanDocs.length === 0 ? (
              <div style={{ padding: 28, textAlign: 'center', color: 'var(--text-muted)' }}>
                Tất cả văn bản đi đã được tải bản scan đầy đủ.
              </div>
            ) : (
              missingScanDocs.map(({ doc, overdueDays }) => (
                <div
                  key={doc.id}
                  style={{
                    padding: '14px 20px',
                    borderBottom: '1px solid var(--border)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 14,
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <strong className="tabular" style={{ color: '#1e3a8a' }}>
                        {doc.ky_hieu}
                      </strong>
                      <StatusBadge status={doc.trang_thai} overdueDays={overdueDays} />
                    </div>
                    <div
                      style={{
                        fontSize: 13,
                        color: 'var(--text-primary)',
                        marginTop: 4,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {doc.trich_yeu}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 3 }}>
                      Ngày VB: {formatDateVN(doc.ngay_vb)} · Người tạo: {doc.nguoi_tao_ten}
                    </div>
                  </div>
                  <button
                    className="btn btn-secondary btn-sm"
                    onClick={() => onOpenDoc(doc.id)}
                  >
                    <IconUpload size={14} /> Tải scan
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Column 2: Văn bản đến chưa có bản scan */}
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">
              <IconInbox size={18} />
              Văn bản đến chưa có bản scan
              <span className="badge badge-blue">{pendingIncoming.length}</span>
            </h3>
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => onNavigate('documents')}
            >
              Xem tất cả →
            </button>
          </div>
          <div className="card-body" style={{ padding: 0 }}>
            {pendingIncoming.length === 0 ? (
              <div style={{ padding: 28, textAlign: 'center', color: 'var(--text-muted)' }}>
                Tất cả văn bản đến đã có bản scan.
              </div>
            ) : (
              pendingIncoming.map((doc) => (
                <div
                  key={doc.id}
                  style={{
                    padding: '14px 20px',
                    borderBottom: '1px solid var(--border)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 14,
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span className="badge badge-emerald tabular">Số đến: {padNumber(doc.so)}</span>
                      <strong style={{ fontSize: 13 }}>{doc.ky_hieu}</strong>
                      <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        · {doc.noi_gui}
                      </span>
                    </div>
                    <div
                      style={{
                        fontSize: 13,
                        color: 'var(--text-primary)',
                        marginTop: 4,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {doc.trich_yeu}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 3 }}>
                      Ngày đến: {formatDateVN(doc.ngay_den)} · Xử lý: {doc.noi_nhan.join(', ')}
                    </div>
                  </div>
                  <button
                    className="btn btn-secondary btn-sm"
                    onClick={() => onOpenDoc(doc.id)}
                  >
                    Chi tiết
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Recent Documents */}
      <div className="card">
        <div className="card-header">
          <h3 className="card-title">
            <IconFileText size={18} />
            Văn bản mới cập nhật gần đây
          </h3>
          <button className="btn btn-secondary btn-sm" onClick={() => onNavigate('documents')}>
            Mở danh sách đầy đủ
          </button>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Số / Ký hiệu</th>
                <th>Sổ văn bản</th>
                <th>Ngày VB</th>
                <th>Trích yếu nội dung</th>
                <th>Người ký</th>
                <th>Trạng thái</th>
              </tr>
            </thead>
            <tbody>
              {[...visibleDocs].sort((a, b) => new Date(b.ngay_tao).getTime() - new Date(a.ngay_tao).getTime()).slice(0, 6).map((doc) => {
                const book = bookMap.get(doc.so_vb_id);
                return (
                  <tr
                    key={doc.id}
                    onClick={() => onOpenDoc(doc.id)}
                    style={{ cursor: 'pointer' }}
                  >
                    <td className="tabular" style={{ whiteSpace: 'nowrap' }}>
                      <div style={{ fontWeight: 700, color: '#1e3a8a', display: 'flex', alignItems: 'center', gap: 6 }}>
                        {book?.huong === 'DEN' ? `Số đến ${padNumber(doc.so)}` : doc.ky_hieu}
                        {doc.la_mat && (
                          <span title="Văn bản mật" style={{ color: '#e11d48', display: 'inline-flex' }}>
                            <IconLock size={13} />
                          </span>
                        )}
                      </div>
                      {book?.huong === 'DEN' && (
                        <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{doc.ky_hieu}</div>
                      )}
                    </td>
                    <td>
                      <span className={`badge ${book?.huong === 'DEN' ? 'badge-emerald' : 'badge-slate'}`}>
                        {book?.ten || doc.danh_muc || '—'}
                      </span>
                    </td>
                    <td className="tabular" style={{ whiteSpace: 'nowrap' }}>
                      {formatDateVN(doc.ngay_vb)}
                    </td>
                    <td style={{ maxWidth: 380 }}>
                      <div
                        style={{
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {doc.trich_yeu}
                      </div>
                    </td>
                    <td style={{ whiteSpace: 'nowrap' }}>{doc.nguoi_ky}</td>
                    <td>
                      <StatusBadge status={doc.trang_thai} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
