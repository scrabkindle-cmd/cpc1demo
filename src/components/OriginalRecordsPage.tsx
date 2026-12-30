import React, { useState } from 'react';
import { LOAI_HO_SO_GOC } from '../data/mockData';
import { useApp } from '../store/AppContext';
import type { HoSoGoc, PhieuMuonTra, TrangThaiHoSoGoc } from '../types';
import { downloadStored } from '../utils/download';
import {
  chuyenTiepChoNhan,
  hanTraText,
  HINH_THUC_XAC_NHAN_LABELS,
  nguoiDangGiu,
  nhomPhieuMuon,
  phieuDangMo,
  soLuongText,
  soNgayConLai,
  TRANG_THAI_HO_SO,
  TRANG_THAI_PHIEU,
  TRANG_THAI_PHIEU_NHOM,
  trangThaiHienTai,
  viTriText,
  type PhieuMuonNhom,
  type TrangThaiPhieuNhom,
} from '../utils/hoSo';
import { exportToExcel, formatDateTimeVN, formatDateVN, formatFileSize, removeDiacritics } from '../utils/vietnamese';
import { FilePreview } from './FilePreview';
import { HoSoForm, LoaiBanLabel, type HoSoAction } from './HoSoForms';
import { IconAlert, IconCheck, IconDownload, IconEye, IconFileText, IconPlus, IconSearch, IconX } from './Icons';
import { QrCodeCard } from './QrCodeCard';
import {
  TablePaginationFooter,
  TablePaginationHeader,
  useTablePagination,
} from './TablePagination';

export interface HoSoTarget {
  hoSoId?: string;
  tuVanBanId?: string;
}

interface Props {
  target: HoSoTarget | null;
  onTargetChange: (t: HoSoTarget | null) => void;
  onOpenDoc: (id: string) => void;
}

/** Vị trí thực tế theo trạng thái gần nhất: tủ/kệ khi lưu kho, người giữ khi cho mượn. */
const ViTriHienTai: React.FC<{ hs: HoSoGoc; phieu?: PhieuMuonTra; homNay: string }> = ({ hs, phieu, homNay }) => {
  if (hs.trang_thai === 'DANG_CHO_MUON' && phieu) {
    const giu = nguoiDangGiu(phieu);
    const cho = chuyenTiepChoNhan(phieu);
    return (
      <div>
        <strong>{giu.ten}</strong>, {giu.bo_phan}
        <div className="form-hint">Lấy {formatDateVN(giu.tu_ngay)} · Hạn trả {formatDateVN(phieu.han_tra)} ({hanTraText(soNgayConLai(phieu, homNay)).toLowerCase()})</div>
        {cho && <div className="form-hint">Đang chờ {cho.sang_nguoi} xác nhận nhận chuyển tiếp</div>}
      </div>
    );
  }
  if (hs.trang_thai === 'DANG_LUU_KHO') return <>{viTriText(hs.vi_tri)}</>;
  return <span style={{ color: 'var(--text-secondary)' }}>{hs.ly_do_trang_thai || '—'}</span>;
};

/** Trích số thứ tự cuối của mã hồ sơ (VD: C005 -> 5). */
const soThuTuHoSo = (ma: string): number => {
  const m = ma.match(/(\d+)\s*$/);
  return m ? Number(m[1]) : 0;
};

/** Ngày mượn dùng để lọc/sắp xếp: ưu tiên ngày lấy thực tế, nếu chưa giao dùng ngày yêu cầu. */
const ngayMuonPhieu = (p: PhieuMuonTra): string => p.ngay_lay || p.ngay_yeu_cau || '';

/** Sắp xếp phiếu mượn theo ngày mượn gần nhất trước. */
const sortPhieuGanNhat = (a: PhieuMuonTra, b: PhieuMuonTra): number => {
  const da = ngayMuonPhieu(a);
  const db = ngayMuonPhieu(b);
  if (da !== db) return db.localeCompare(da);
  const ta = a.thoi_gian_xac_nhan_nhan || a.thoi_gian_xac_nhan_giao || a.ngay_yeu_cau || '';
  const tb = b.thoi_gian_xac_nhan_nhan || b.thoi_gian_xac_nhan_giao || b.ngay_yeu_cau || '';
  if (ta !== tb) return tb.localeCompare(ta);
  return b.id.localeCompare(a.id);
};

export const OriginalRecordsPage: React.FC<Props> = ({ target, onTargetChange }) => {
  const { hoSoGocs, loaiHoSoTuTao, loaiHoSoAn, phieuMuonTras, vanBans, config, currentUser, canViewHoSo, canManageHoSoGoc, addToast } = useApp();
  const dsLoaiHoSo = [...new Set([...LOAI_HO_SO_GOC.filter((c) => !loaiHoSoAn.includes(c)), ...loaiHoSoTuTao])];
  const [tab, setTab] = useState<'kho' | 'phieu'>('kho');
  const [q, setQ] = useState('');
  const [loai, setLoai] = useState('');
  const [trangThai, setTrangThai] = useState<TrangThaiHoSoGoc | ''>('');
  const [ngayBanHanhTu, setNgayBanHanhTu] = useState('');
  const [ngayBanHanhDen, setNgayBanHanhDen] = useState('');
  const [phieuQ, setPhieuQ] = useState('');
  const [phieuNguoiMuon, setPhieuNguoiMuon] = useState('');
  const [phieuTrangThai, setPhieuTrangThai] = useState<TrangThaiPhieuNhom | ''>('');
  const [phieuNgayMuonTu, setPhieuNgayMuonTu] = useState('');
  const [phieuNgayMuonDen, setPhieuNgayMuonDen] = useState('');
  const [sortBy, setSortBy] = useState<'ma_ho_so' | 'ngay_ban_hanh'>('ma_ho_so');
  const [sortDir, setSortDir] = useState<'desc' | 'asc'>('desc');
  const [showExportModal, setShowExportModal] = useState(false);
  const [exportFromNum, setExportFromNum] = useState('');
  const [exportToNum, setExportToNum] = useState('');
  const [action, setAction] = useState<HoSoAction | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [viewingMaPhieu, setViewingMaPhieu] = useState<string | null>(null);

  const toggleSort = (col: 'ma_ho_so' | 'ngay_ban_hanh') => {
    if (sortBy === col) {
      setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortBy(col);
      setSortDir('desc');
    }
  };

  const sortArrow = (col: 'ma_ho_so' | 'ngay_ban_hanh') => {
    if (sortBy !== col) return <span style={{ opacity: 0.4, marginLeft: 4 }}>⇅</span>;
    return <span style={{ color: 'var(--primary)', marginLeft: 4 }}>{sortDir === 'asc' ? '↑' : '↓'}</span>;
  };

  const homNay = config.ngay_he_thong;
  const all = hoSoGocs
    .filter(canViewHoSo)
    .map((hs) => {
      const phieu = phieuDangMo(phieuMuonTras, hs.id);
      return { hs, phieu, tt: trangThaiHienTai(hs, phieu, homNay) };
    })
    .sort((a, b) => {
      const mul = sortDir === 'asc' ? 1 : -1;
      if (sortBy === 'ngay_ban_hanh') {
        const da = a.hs.ngay_ban_hanh || '';
        const db = b.hs.ngay_ban_hanh || '';
        if (da !== db) {
          if (!da) return 1;
          if (!db) return -1;
          return da.localeCompare(db) * mul;
        }
      }
      const diff = soThuTuHoSo(a.hs.ma_ho_so) - soThuTuHoSo(b.hs.ma_ho_so);
      if (diff !== 0) return diff * mul;
      return (new Date(a.hs.ngay_tao).getTime() - new Date(b.hs.ngay_tao).getTime()) * mul;
    });
  const tuVanBan = target?.tuVanBanId ? vanBans.find((v) => v.id === target.tuVanBanId) : undefined;
  const dangXem = all.find((x) => x.hs.id === target?.hoSoId);

  const words = removeDiacritics(q).split(/\s+/).filter(Boolean);
  const rows = all.filter(({ hs, phieu, tt }) => {
    if (loai && hs.loai_ho_so !== loai) return false;
    if (trangThai && tt !== trangThai) return false;
    if (ngayBanHanhTu && (!hs.ngay_ban_hanh || hs.ngay_ban_hanh < ngayBanHanhTu)) return false;
    if (ngayBanHanhDen && (!hs.ngay_ban_hanh || hs.ngay_ban_hanh > ngayBanHanhDen)) return false;
    const giu = phieu?.trang_thai === 'DANG_MUON' ? nguoiDangGiu(phieu) : null;
    const hay = removeDiacritics([
      hs.ma_ho_so,
      hs.so_ky_hieu_goc,
      hs.ten_ho_so,
      hs.loai_ho_so,
      hs.doi_tac,
      hs.ngay_ban_hanh,
      formatDateVN(hs.ngay_ban_hanh),
      viTriText(hs.vi_tri),
      giu?.ten,
      giu?.bo_phan,
    ].join(' '));
    return words.every((w) => hay.includes(w));
  });

  const canhBao = all.flatMap((x) => (x.phieu?.trang_thai === 'DANG_MUON' ? [{ ...x, phieu: x.phieu, conLai: soNgayConLai(x.phieu, homNay) }] : []))
    .filter((x) => x.conLai <= config.so_ngay_nhac_tra)
    .sort((a, b) => a.conLai - b.conLai);

  const phieus = phieuMuonTras
    .flatMap((p) => { const hs = all.find((x) => x.hs.id === p.ho_so_id)?.hs; return hs ? [{ p, hs }] : []; })
    .filter(({ p }) => canManageHoSoGoc() || currentUser?.vai_tro === 'LANH_DAO' || p.nguoi_muon_id === currentUser?.id || p.chuoi_chuyen_giao.some((c) => c.sang_nguoi_id === currentUser?.id))
    .sort((a, b) => sortPhieuGanNhat(a.p, b.p));

  const phieuNhoms = nhomPhieuMuon(phieus, homNay);
  const dsNguoiMuonPhieu = [...new Set(phieuNhoms.map((g) => g.nguoi_muon).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'vi'));
  const phieuWords = removeDiacritics(phieuQ).split(/\s+/).filter(Boolean);
  const phieuNhomRows = phieuNhoms.filter((g) => {
    if (phieuNguoiMuon && g.nguoi_muon !== phieuNguoiMuon) return false;
    if (phieuTrangThai && g.trang_thai !== phieuTrangThai) return false;
    if (phieuNgayMuonTu && (!g.ngay_muon || g.ngay_muon < phieuNgayMuonTu)) return false;
    if (phieuNgayMuonDen && (!g.ngay_muon || g.ngay_muon > phieuNgayMuonDen)) return false;
    if (phieuWords.length === 0) return true;
    const hay = removeDiacritics([
      g.ma_phieu,
      g.nguoi_muon,
      g.bo_phan,
      g.nguoi_nhan_ho,
      g.muc_dich,
      g.ngay_muon,
      formatDateVN(g.ngay_muon),
      formatDateVN(g.han_tra_gan_nhat),
      TRANG_THAI_PHIEU_NHOM[g.trang_thai].label,
      ...g.items.flatMap(({ hs, p }) => {
        const giu = p.trang_thai === 'DANG_MUON' ? nguoiDangGiu(p) : null;
        return [hs.ma_ho_so, hs.so_ky_hieu_goc, hs.ten_ho_so, giu?.ten, giu?.bo_phan];
      }),
    ].join(' '));
    return phieuWords.every((w) => hay.includes(w));
  });
  const hasPhieuFilter = Boolean(phieuQ || phieuNguoiMuon || phieuTrangThai || phieuNgayMuonTu || phieuNgayMuonDen);
  const khoPager = useTablePagination(rows, [q, loai, trangThai, ngayBanHanhTu, ngayBanHanhDen, sortBy, sortDir]);
  const phieuPager = useTablePagination(phieuNhomRows, [phieuQ, phieuNguoiMuon, phieuTrangThai, phieuNgayMuonTu, phieuNgayMuonDen]);

  // Chỉ giữ lại các mã đang chọn vẫn còn ở trạng thái Đang lưu kho
  const eligibleIdSet = new Set(
    all.filter(({ tt, phieu }) => tt === 'DANG_LUU_KHO' && !phieu).map(({ hs }) => hs.id)
  );
  const activeSelectedIds = selectedIds.filter((id) => eligibleIdSet.has(id));
  const visibleEligibleIds = rows
    .filter(({ tt, phieu }) => tt === 'DANG_LUU_KHO' && !phieu)
    .map(({ hs }) => hs.id);
  const allVisibleEligibleSelected =
    visibleEligibleIds.length > 0 && visibleEligibleIds.every((id) => activeSelectedIds.includes(id));

  const toggleSelectOne = (id: string) => {
    if (!eligibleIdSet.has(id)) return;
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev.filter((x) => eligibleIdSet.has(x)), id]
    );
  };

  const toggleSelectAllVisible = () => {
    if (allVisibleEligibleSelected) {
      const visibleSet = new Set(visibleEligibleIds);
      setSelectedIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      setSelectedIds((prev) => [...new Set([...prev.filter((id) => eligibleIdSet.has(id)), ...visibleEligibleIds])]);
    }
  };

  const dangXemPhieu = viewingMaPhieu ? phieuNhoms.find((g) => g.ma_phieu === viewingMaPhieu) ?? null : null;

  // Máy quét mã QR/mã vạch gõ mã rồi nhấn Enter
  const quet = () => {
    const ma = q.trim().toUpperCase();
    const hit = all.find((x) => x.hs.ma_ho_so === ma) ?? (rows.length === 1 ? rows[0] : undefined);
    if (hit) {
      onTargetChange({ hoSoId: hit.hs.id });
      setQ('');
    } else if (rows.length === 0) addToast(`Không tìm thấy hồ sơ "${q.trim()}".`, 'error');
  };

  const openExportModal = () => {
    const nums = rows.map((r) => soThuTuHoSo(r.hs.ma_ho_so)).filter((n) => n > 0);
    setExportFromNum(nums.length > 0 ? String(Math.min(...nums)) : '');
    setExportToNum(nums.length > 0 ? String(Math.max(...nums)) : '');
    setShowExportModal(true);
  };

  const exportRows = (() => {
    const fromN = exportFromNum.trim() ? Number(exportFromNum) : null;
    const toN = exportToNum.trim() ? Number(exportToNum) : null;
    const lo = fromN !== null && toN !== null ? Math.min(fromN, toN) : fromN;
    const hi = fromN !== null && toN !== null ? Math.max(fromN, toN) : toN;
    return rows
      .filter(({ hs }) => {
        const n = soThuTuHoSo(hs.ma_ho_so);
        if (lo !== null && !Number.isNaN(lo) && n < lo) return false;
        if (hi !== null && !Number.isNaN(hi) && n > hi) return false;
        return true;
      })
      .sort((a, b) => soThuTuHoSo(a.hs.ma_ho_so) - soThuTuHoSo(b.hs.ma_ho_so));
  })();

  const xuatExcel = () => {
    if (exportRows.length === 0) {
      addToast('Không có hồ sơ nào trong khoảng số đã chọn.', 'warning');
      return;
    }
    const suffix =
      exportFromNum || exportToNum
        ? `_So${exportFromNum || 'dau'}_den_${exportToNum || 'cuoi'}`
        : '';
    exportToExcel(
      `HoSoGoc_${homNay}${suffix}`,
      'Hồ sơ gốc',
      ['STT', 'Mã hồ sơ', 'Số ký hiệu gốc', 'Tên hồ sơ', 'Loại', 'Đối tác', 'Ngày ban hành', 'Ngày hiệu lực', 'Thời hạn lưu', 'Số lượng', 'Trạng thái', 'Vị trí lưu chuẩn', 'Người đang giữ', 'Hạn trả'],
      exportRows.map(({ hs, phieu, tt }, i) => {
        const muon = phieu?.trang_thai === 'DANG_MUON' ? phieu : null;
        return [i + 1, hs.ma_ho_so, hs.so_ky_hieu_goc, hs.ten_ho_so, hs.loai_ho_so, hs.doi_tac, formatDateVN(hs.ngay_ban_hanh), formatDateVN(hs.ngay_hieu_luc), hs.thoi_han_luu_tru, soLuongText(hs.so_luong), TRANG_THAI_HO_SO[tt].label, viTriText(hs.vi_tri), muon ? `${nguoiDangGiu(muon).ten} (${nguoiDangGiu(muon).bo_phan})` : '', muon ? formatDateVN(muon.han_tra) : ''];
      })
    );
    addToast(`Đã xuất ${exportRows.length} hồ sơ ra Excel.`, 'success');
    setShowExportModal(false);
  };

  return (
    <div>
      {canhBao.length > 0 && (
        <div className={`alert ${canhBao[0].conLai < 0 ? 'alert-danger' : 'alert-warning'}`} style={{ marginBottom: 14 }}>
          <IconAlert size={18} />
          <div>
            {canhBao.map(({ hs, phieu, conLai }) => (
              <div key={hs.id}>
                <strong>{hanTraText(conLai)}:</strong>{' '}
                <button className="btn btn-ghost btn-sm" style={{ height: 'auto', padding: 0, color: 'inherit', textDecoration: 'underline' }} onClick={() => onTargetChange({ hoSoId: hs.id })}>{hs.ma_ho_so}</button>
                {' '}đang ở {nguoiDangGiu(phieu).ten} ({nguoiDangGiu(phieu).bo_phan}), hạn trả {formatDateVN(phieu.han_tra)}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="tabs" style={{ marginBottom: 14 }}>
        <button className={`tab-btn ${tab === 'kho' ? 'active' : ''}`} onClick={() => setTab('kho')}>Kho hồ sơ gốc ({all.length})</button>
        <button className={`tab-btn ${tab === 'phieu' ? 'active' : ''}`} onClick={() => setTab('phieu')}>Phiếu mượn – trả ({phieuNhoms.length})</button>
      </div>

      {tab === 'kho' && (
        <div className="card">
          <div className="card-header" style={{ flexWrap: 'wrap', gap: 10 }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', flex: 1, alignItems: 'center' }}>
              <div style={{ position: 'relative', flex: '1 1 260px' }}>
                <span style={{ position: 'absolute', left: 10, top: 8, color: 'var(--text-muted)' }}><IconSearch size={15} /></span>
                <input className="input" autoFocus style={{ paddingLeft: 32 }} aria-label="Quét mã hoặc tìm hồ sơ" placeholder="Quét mã QR hoặc gõ mã, số ký hiệu, tên, đối tác, ngày ban hành..."
                  value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && q.trim()) quet(); }} />
              </div>
              <select className="select" style={{ width: 155 }} aria-label="Loại hồ sơ" value={loai} onChange={(e) => setLoai(e.target.value)}>
                <option value="">Tất cả loại hồ sơ</option>
                {dsLoaiHoSo.map((l) => <option key={l}>{l}</option>)}
              </select>
              <select className="select" style={{ width: 170 }} aria-label="Trạng thái" value={trangThai} onChange={(e) => setTrangThai(e.target.value as TrangThaiHoSoGoc | '')}>
                <option value="">Tất cả trạng thái</option>
                {Object.entries(TRANG_THAI_HO_SO).map(([k, v]) => <option key={k} value={k}>{v.label} ({all.filter((x) => x.tt === k).length})</option>)}
              </select>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <span style={{ fontSize: 12, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>Ban hành:</span>
                <input
                  type="date"
                  className="input tabular"
                  style={{ width: 138 }}
                  aria-label="Ngày ban hành từ"
                  title="Ngày ban hành từ"
                  value={ngayBanHanhTu}
                  onChange={(e) => setNgayBanHanhTu(e.target.value)}
                />
                <span style={{ color: 'var(--text-muted)' }}>–</span>
                <input
                  type="date"
                  className="input tabular"
                  style={{ width: 138 }}
                  aria-label="Ngày ban hành đến"
                  title="Ngày ban hành đến"
                  value={ngayBanHanhDen}
                  onChange={(e) => setNgayBanHanhDen(e.target.value)}
                />
                {(ngayBanHanhTu || ngayBanHanhDen) && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    title="Xóa lọc ngày ban hành"
                    onClick={() => { setNgayBanHanhTu(''); setNgayBanHanhDen(''); }}
                  >
                    <IconX size={13} />
                  </button>
                )}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <TablePaginationHeader
                totalItems={khoPager.totalItems}
                pageSize={khoPager.pageSize}
                onPageSizeChange={khoPager.setPageSize}
                currentPage={khoPager.currentPage}
                totalPages={khoPager.totalPages}
                onPageChange={khoPager.setCurrentPage}
                unitLabel="dòng"
              />
              <button className="btn btn-secondary" disabled={rows.length === 0} onClick={openExportModal}><IconDownload size={14} /> Xuất Excel</button>
              {canManageHoSoGoc() && <button className="btn btn-primary" onClick={() => setAction({ kind: 'nhap' })}><IconPlus size={14} /> Nhập kho hồ sơ</button>}
            </div>
          </div>
          {activeSelectedIds.length > 0 && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                flexWrap: 'wrap',
                padding: '10px 16px',
                background: '#eff6ff',
                borderBottom: '1px solid #bfdbfe',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                {canManageHoSoGoc() && (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() =>
                      setAction({
                        kind: 'muon-nhieu',
                        hoSoIds: activeSelectedIds,
                        onSuccess: () => setSelectedIds([]),
                      })
                    }
                  >
                    <IconPlus size={14} /> Tạo phiếu mượn (đã chọn {activeSelectedIds.length} hồ sơ)
                  </button>
                )}
                <span style={{ fontSize: 12.5, color: '#1e40af' }}>
                  Đang chọn:{' '}
                  {activeSelectedIds
                    .map((id) => all.find((x) => x.hs.id === id)?.hs.ma_ho_so)
                    .filter(Boolean)
                    .join(', ')}
                </span>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setSelectedIds([])}
              >
                <IconX size={13} /> Bỏ chọn
              </button>
            </div>
          )}
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th style={{ width: 38, textAlign: 'center' }}>
                    <input
                      type="checkbox"
                      aria-label="Chọn tất cả hồ sơ đang lưu kho"
                      title={
                        visibleEligibleIds.length > 0
                          ? `Chọn tất cả ${visibleEligibleIds.length} hồ sơ đang lưu kho`
                          : 'Không có hồ sơ đang lưu kho để chọn'
                      }
                      disabled={visibleEligibleIds.length === 0}
                      checked={allVisibleEligibleSelected}
                      onChange={toggleSelectAllVisible}
                    />
                  </th>
                  <th
                    style={{ cursor: 'pointer', userSelect: 'none', whiteSpace: 'nowrap' }}
                    title="Nhấn để sắp xếp theo mã hồ sơ tăng/giảm dần"
                    onClick={() => toggleSort('ma_ho_so')}
                  >
                    Mã hồ sơ{sortArrow('ma_ho_so')}
                  </th>
                  <th>Số ký hiệu, tên hồ sơ</th>
                  <th
                    style={{ cursor: 'pointer', userSelect: 'none', whiteSpace: 'nowrap' }}
                    title="Nhấn để sắp xếp theo ngày ban hành tăng/giảm dần"
                    onClick={() => toggleSort('ngay_ban_hanh')}
                  >
                    Ngày ban hành{sortArrow('ngay_ban_hanh')}
                  </th>
                  <th>Loại</th>
                  <th>Trạng thái</th>
                  <th>Vị trí / người giữ hiện tại</th>
                  <th>Bản mềm</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 && <tr><td colSpan={8} style={{ textAlign: 'center', padding: 28, color: 'var(--text-muted)' }}>Không có hồ sơ phù hợp.</td></tr>}
                {khoPager.paginatedItems.map(({ hs, phieu, tt }) => {
                  const canSelect = tt === 'DANG_LUU_KHO' && !phieu;
                  const checked = canSelect && activeSelectedIds.includes(hs.id);
                  return (
                    <tr key={hs.id} className={tt === 'QUA_HAN_TRA' ? 'row-overdue' : ''} style={{ cursor: 'pointer' }} onClick={() => onTargetChange({ hoSoId: hs.id })}>
                      <td
                        style={{ textAlign: 'center' }}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="checkbox"
                          aria-label={`Chọn hồ sơ ${hs.ma_ho_so}`}
                          disabled={!canSelect}
                          checked={checked}
                          title={
                            canSelect
                              ? `Chọn ${hs.ma_ho_so} để lập phiếu mượn`
                              : `Khóa chọn — hồ sơ đang ở trạng thái ${TRANG_THAI_HO_SO[tt].label}`
                          }
                          style={{ cursor: canSelect ? 'pointer' : 'not-allowed' }}
                          onChange={() => toggleSelectOne(hs.id)}
                        />
                      </td>
                      <td className="tabular" style={{ whiteSpace: 'nowrap' }}><strong style={{ color: 'var(--primary)' }}>{hs.ma_ho_so}</strong>{hs.la_mat && <span className="badge badge-rose" style={{ marginLeft: 6 }}>Mật</span>}</td>
                      <td style={{ maxWidth: 320 }}><strong>{hs.so_ky_hieu_goc}</strong><div>{hs.ten_ho_so}</div></td>
                      <td className="tabular" style={{ whiteSpace: 'nowrap' }}>{formatDateVN(hs.ngay_ban_hanh)}</td>
                      <td>{hs.loai_ho_so}</td>
                      <td>
                        <span className={`badge ${TRANG_THAI_HO_SO[tt].badge}`}>{TRANG_THAI_HO_SO[tt].label}</span>
                        {phieu && phieu.trang_thai !== 'DANG_MUON' && <div className="form-hint">{TRANG_THAI_PHIEU[phieu.trang_thai].label}</div>}
                      </td>
                      <td style={{ maxWidth: 300 }}><ViTriHienTai hs={hs} phieu={phieu} homNay={homNay} /></td>
                      <td>{hs.ban_mems.length > 0 ? `${hs.ban_mems.length} file` : <span className="badge badge-amber">Chưa có</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <TablePaginationFooter
            totalItems={khoPager.totalItems}
            pageSize={khoPager.pageSize}
            currentPage={khoPager.currentPage}
            totalPages={khoPager.totalPages}
            onPageChange={khoPager.setCurrentPage}
            unitLabel="dòng"
          />
        </div>
      )}

      {tab === 'phieu' && (
        <div className="card">
          <div className="card-header" style={{ flexWrap: 'wrap', gap: 10 }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', flex: 1, alignItems: 'center' }}>
              <div style={{ position: 'relative', flex: '1 1 260px' }}>
                <span style={{ position: 'absolute', left: 10, top: 8, color: 'var(--text-muted)' }}><IconSearch size={15} /></span>
                <input
                  className="input"
                  style={{ paddingLeft: 32 }}
                  aria-label="Tìm nhanh phiếu mượn"
                  placeholder="Tìm theo mã phiếu, mã hồ sơ, tên hồ sơ, người mượn, bộ phận..."
                  value={phieuQ}
                  onChange={(e) => setPhieuQ(e.target.value)}
                />
              </div>
              <select
                className="select"
                style={{ width: 175 }}
                aria-label="Người mượn"
                value={phieuNguoiMuon}
                onChange={(e) => setPhieuNguoiMuon(e.target.value)}
              >
                <option value="">Tất cả người mượn</option>
                {dsNguoiMuonPhieu.map((n) => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
              <select
                className="select"
                style={{ width: 185 }}
                aria-label="Trạng thái phiếu"
                value={phieuTrangThai}
                onChange={(e) => setPhieuTrangThai(e.target.value as TrangThaiPhieuNhom | '')}
              >
                <option value="">Tất cả trạng thái</option>
                {(['DANG_MUON', 'TRA_MOT_PHAN', 'HOAN_TAT', 'QUA_HAN'] as TrangThaiPhieuNhom[]).map((k) => (
                  <option key={k} value={k}>
                    {TRANG_THAI_PHIEU_NHOM[k].label} ({phieuNhoms.filter((g) => g.trang_thai === k).length})
                  </option>
                ))}
              </select>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <span style={{ fontSize: 12, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>Ngày mượn:</span>
                <input
                  type="date"
                  className="input tabular"
                  style={{ width: 138 }}
                  aria-label="Ngày mượn từ"
                  title="Ngày mượn từ"
                  value={phieuNgayMuonTu}
                  onChange={(e) => setPhieuNgayMuonTu(e.target.value)}
                />
                <span style={{ color: 'var(--text-muted)' }}>–</span>
                <input
                  type="date"
                  className="input tabular"
                  style={{ width: 138 }}
                  aria-label="Ngày mượn đến"
                  title="Ngày mượn đến"
                  value={phieuNgayMuonDen}
                  onChange={(e) => setPhieuNgayMuonDen(e.target.value)}
                />
                {(phieuNgayMuonTu || phieuNgayMuonDen) && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    title="Xóa lọc ngày mượn"
                    onClick={() => { setPhieuNgayMuonTu(''); setPhieuNgayMuonDen(''); }}
                  >
                    <IconX size={13} />
                  </button>
                )}
              </div>
              {hasPhieuFilter && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    setPhieuQ('');
                    setPhieuNguoiMuon('');
                    setPhieuTrangThai('');
                    setPhieuNgayMuonTu('');
                    setPhieuNgayMuonDen('');
                  }}
                >
                  <IconX size={13} /> Xóa lọc
                </button>
              )}
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <TablePaginationHeader
                totalItems={phieuPager.totalItems}
                pageSize={phieuPager.pageSize}
                onPageSizeChange={phieuPager.setPageSize}
                currentPage={phieuPager.currentPage}
                totalPages={phieuPager.totalPages}
                onPageChange={phieuPager.setCurrentPage}
                unitLabel="phiếu"
              />
              {canManageHoSoGoc() && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setAction({ kind: 'muon-nhieu' })}
                >
                  <IconPlus size={14} /> Tạo phiếu mượn
                </button>
              )}
            </div>
          </div>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th style={{ whiteSpace: 'nowrap' }}>Mã phiếu</th>
                  <th>Người mượn &amp; bộ phận</th>
                  <th>Số lượng hồ sơ mượn</th>
                  <th style={{ whiteSpace: 'nowrap' }}>Ngày mượn</th>
                  <th style={{ whiteSpace: 'nowrap' }}>Hạn trả</th>
                  <th>Trạng thái phiếu</th>
                </tr>
              </thead>
              <tbody>
                {phieuNhomRows.length === 0 && (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', padding: 28, color: 'var(--text-muted)' }}>
                      {phieuNhoms.length === 0 ? 'Chưa có phiếu mượn nào.' : 'Không có phiếu mượn phù hợp.'}
                    </td>
                  </tr>
                )}
                {phieuPager.paginatedItems.map((g) => {
                  const quaHan = g.trang_thai === 'QUA_HAN';
                  const hanDisplay =
                    g.han_tra_gan_nhat && g.han_tra_xa_nhat && g.han_tra_gan_nhat !== g.han_tra_xa_nhat
                      ? `${formatDateVN(g.han_tra_gan_nhat)} – ${formatDateVN(g.han_tra_xa_nhat)}`
                      : formatDateVN(g.han_tra_gan_nhat);
                  return (
                    <tr
                      key={g.ma_phieu}
                      className={quaHan ? 'row-overdue' : ''}
                      style={{ cursor: 'pointer' }}
                      onClick={() => setViewingMaPhieu(g.ma_phieu)}
                    >
                      <td className="tabular" style={{ whiteSpace: 'nowrap' }}>
                        <strong style={{ color: 'var(--primary)' }}>{g.ma_phieu}</strong>
                        {g.co_ho_so_mat && <span className="badge badge-rose" style={{ marginLeft: 6 }}>Mật</span>}
                      </td>
                      <td>
                        <strong>{g.nguoi_muon}</strong>
                        <div className="form-hint">
                          {g.bo_phan}
                          {g.nguoi_nhan_ho ? ` · Nhận hộ: ${g.nguoi_nhan_ho}` : ''}
                        </div>
                      </td>
                      <td>
                        <strong>{g.so_luong} hồ sơ</strong>{' '}
                        <span style={{ color: 'var(--text-secondary)', fontSize: 12.5 }}>
                          (đã trả {g.so_da_tra}/{g.so_luong})
                        </span>
                        <div className="form-hint">
                          {g.items.map(({ hs }) => hs.ma_ho_so).join(', ')}
                        </div>
                      </td>
                      <td className="tabular" style={{ whiteSpace: 'nowrap' }}>{formatDateVN(g.ngay_muon)}</td>
                      <td className="tabular" style={{ whiteSpace: 'nowrap' }}>{hanDisplay}</td>
                      <td>
                        <span className={`badge ${TRANG_THAI_PHIEU_NHOM[g.trang_thai].badge}`}>
                          {quaHan ? `Quá hạn (${g.so_ngay_qua_han_max} ngày)` : TRANG_THAI_PHIEU_NHOM[g.trang_thai].label}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <TablePaginationFooter
            totalItems={phieuPager.totalItems}
            pageSize={phieuPager.pageSize}
            currentPage={phieuPager.currentPage}
            totalPages={phieuPager.totalPages}
            onPageChange={phieuPager.setCurrentPage}
            unitLabel="phiếu"
          />
        </div>
      )}

      {dangXemPhieu && (
        <PhieuMuonDrawer
          key={dangXemPhieu.ma_phieu}
          phieuNhom={dangXemPhieu}
          homNay={homNay}
          onClose={() => setViewingMaPhieu(null)}
          onOpenHoSo={(hoSoId) => {
            setViewingMaPhieu(null);
            onTargetChange({ hoSoId });
          }}
        />
      )}

      {dangXem && <HoSoDrawer key={dangXem.hs.id} {...dangXem} homNay={homNay} onClose={() => onTargetChange(null)} onAction={setAction} />}
      {tuVanBan && canManageHoSoGoc() && <HoSoForm action={{ kind: 'nhap', tuVanBan }} onClose={() => onTargetChange(null)} />}
      {action && <HoSoForm action={action} onClose={() => setAction(null)} />}
      {showExportModal && (
        <div className="overlay" onClick={() => setShowExportModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong>Chọn khoảng hồ sơ xuất Excel</strong>
              <button type="button" className="icon-btn" onClick={() => setShowExportModal(false)}>
                <IconX size={16} />
              </button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                <div className="form-group">
                  <label className="form-label">Từ hồ sơ số</label>
                  <input
                    type="number"
                    min={1}
                    className="input tabular"
                    value={exportFromNum}
                    onChange={(e) => setExportFromNum(e.target.value)}
                    placeholder="VD: 1"
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Đến hồ sơ số</label>
                  <input
                    type="number"
                    min={1}
                    className="input tabular"
                    value={exportToNum}
                    onChange={(e) => setExportToNum(e.target.value)}
                    placeholder="VD: 10"
                  />
                </div>
              </div>
              <div className="alert alert-info" style={{ marginTop: 10, fontSize: 13 }}>
                <div>
                  Sẽ xuất <strong>{exportRows.length}</strong> hồ sơ
                  {exportRows.length > 0 && (
                    <>
                      {' '}(<strong>{exportRows[0].hs.ma_ho_so}</strong>
                      {exportRows.length > 1 ? ` → ${exportRows[exportRows.length - 1].hs.ma_ho_so}` : ''})
                    </>
                  )}
                  . Để trống cả 2 ô nếu muốn xuất toàn bộ danh sách đang lọc.
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-ghost" onClick={() => setShowExportModal(false)}>
                Hủy
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={exportRows.length === 0}
                onClick={xuatExcel}
              >
                <IconDownload size={14} /> Xuất Excel ({exportRows.length})
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const Row: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div style={{ display: 'grid', gridTemplateColumns: '150px 1fr', gap: 8, padding: '7px 0', borderBottom: '1px solid var(--border)' }}>
    <div style={{ color: 'var(--text-muted)' }}>{label}</div>
    <div>{children || '—'}</div>
  </div>
);

const HoSoDrawer: React.FC<{
  hs: HoSoGoc;
  phieu?: PhieuMuonTra;
  tt: TrangThaiHoSoGoc;
  homNay: string;
  onClose: () => void;
  onAction: (a: HoSoAction) => void;
}> = ({ hs, phieu, tt, homNay, onClose, onAction }) => {
  const { currentUser, phieuMuonTras, logs, canManageHoSoGoc, xacNhanNhan, huyPhieuMuon, traLoiChuyenTiep, addToast } = useApp();
  const [tab, setTab] = useState<'info' | 'files' | 'loans' | 'history'>('info');
  const [previewId, setPreviewId] = useState<string | null>(null);

  const quanLy = canManageHoSoGoc();
  const me = currentUser?.id;
  const dsPhieu = phieuMuonTras.filter((p) => p.ho_so_id === hs.id).sort(sortPhieuGanNhat);
  const history = logs.filter((l) => l.doi_tuong_id === hs.id);
  const preview = hs.ban_mems.find((b) => b.id === previewId);
  const cho = phieu && chuyenTiepChoNhan(phieu);
  const lam = (r: { ok: boolean; error?: string }) => { if (!r.ok) addToast(r.error || 'Không thực hiện được.', 'error'); };

  return (
    <div className="drawer-overlay" onClick={onClose}>
      <div className="drawer" style={{ maxWidth: 780 }} onClick={(e) => e.stopPropagation()}>
        <div className="drawer-header" style={{ alignItems: 'flex-start' }}>
          <div>
            <h2 style={{ margin: '0 0 4px', fontSize: 16 }}>{hs.ten_ho_so}</h2>
            <span className={`badge ${TRANG_THAI_HO_SO[tt].badge}`}>{TRANG_THAI_HO_SO[tt].label}</span>
            {hs.la_mat && <span className="badge badge-rose" style={{ marginLeft: 6 }}>Mật</span>}
          </div>
          <button className="icon-btn" title="Đóng" onClick={onClose}><IconX size={16} /></button>
        </div>

        <div className="drawer-body">
          {phieu && phieu.trang_thai !== 'DANG_MUON' && (
            <div className="alert alert-warning" style={{ marginBottom: 14 }}>
              <div>
                <strong>{phieu.nguoi_muon}</strong> ({phieu.bo_phan}) yêu cầu mượn, hạn trả {formatDateVN(phieu.han_tra)}. {phieu.muc_dich}
                <div>1. Bên giao: {phieu.thoi_gian_xac_nhan_giao ? `${phieu.nguoi_giao_ten} đã giao ${soLuongText(phieu.so_luong_giao)}, ${formatDateTimeVN(phieu.thoi_gian_xac_nhan_giao)}` : 'chưa xác nhận'}</div>
                <div>2. Bên nhận: chưa xác nhận</div>
              </div>
            </div>
          )}
          {cho && (
            <div className="alert alert-warning" style={{ marginBottom: 14 }}>
              <div>{cho.tu_nguoi} chuyển tiếp cho <strong>{cho.sang_nguoi}</strong> ({cho.sang_bo_phan}), đang chờ xác nhận.</div>
            </div>
          )}

          <div className="tabs" style={{ marginBottom: 14 }}>
            {([['info', 'Thông tin'], ['files', `Bản mềm (${hs.ban_mems.length})`], ['loans', `Mượn – trả (${dsPhieu.length})`], ['history', `Nhật ký (${history.length})`]] as const).map(([k, l]) => (
              <button key={k} className={`tab-btn ${tab === k ? 'active' : ''}`} onClick={() => setTab(k)}>{l}</button>
            ))}
          </div>

          {tab === 'info' && (
            <>
              <QrCodeCard ma={hs.ma_ho_so} dong={[['Số ký hiệu', hs.so_ky_hieu_goc], ['Tên', hs.ten_ho_so], ['Vị trí', `${hs.vi_tri.tu_so}, ${hs.vi_tri.ngan_ke}, ${hs.vi_tri.ma_hop}`]]} />
              <div style={{ marginTop: 12 }}>
                <Row label="Vị trí hiện tại"><ViTriHienTai hs={hs} phieu={phieu} homNay={homNay} /></Row>
                <Row label="Vị trí lưu chuẩn">{viTriText(hs.vi_tri)}</Row>
                <Row label="Số hiệu / ký hiệu">{hs.so_ky_hieu_goc}</Row>
                <Row label="Loại hồ sơ">{hs.loai_ho_so}</Row>
                <Row label="Ngày ban hành">{formatDateVN(hs.ngay_ban_hanh)}</Row>
                <Row label="Ngày hiệu lực">{formatDateVN(hs.ngay_hieu_luc)}</Row>
                <Row label="Thời hạn lưu trữ">{hs.thoi_han_luu_tru}</Row>
                <Row label="Số lượng tài liệu">{soLuongText(hs.so_luong)}</Row>
                <Row label="Ghi chú">{hs.ghi_chu}</Row>
                <Row label="Người nhập kho">{hs.nguoi_tao}, {formatDateTimeVN(hs.ngay_tao)}</Row>
              </div>
            </>
          )}

          {tab === 'files' && (
            <>
              {quanLy && <button className="btn btn-primary" style={{ marginBottom: 10 }} onClick={() => onAction({ kind: 'ban-mem', hoSo: hs })}><IconPlus size={14} /> Bổ sung bản mềm</button>}
              {hs.ban_mems.length === 0 && <div className="alert alert-warning">Chưa có bản scan nào.</div>}
              {hs.ban_mems.map((b) => (
                <div key={b.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, padding: '10px 0', borderBottom: '1px solid var(--border)' }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 600, wordBreak: 'break-all' }}>{b.ten_file}</div>
                    <div style={{ margin: '3px 0' }}>
                      <span className="badge badge-blue"><LoaiBanLabel loai={b.loai_ban} /></span>{' '}
                      <span className="badge badge-slate">{b.phien_ban}</span>{' '}
                      {b.la_pdf_a ? <span className="badge badge-emerald">PDF/A</span> : <span className="badge badge-amber">Không phải PDF/A</span>}
                    </div>
                    <div className="form-hint">Scan {formatDateVN(b.ngay_scan)} · Đối chiếu: {b.nguoi_doi_chieu} · {formatFileSize(b.kich_thuoc)}{b.ghi_chu ? ` · ${b.ghi_chu}` : ''}</div>
                  </div>
                  <div style={{ whiteSpace: 'nowrap' }}>
                    <button className="btn btn-ghost btn-sm" onClick={() => setPreviewId(previewId === b.id ? null : b.id)}><IconEye size={14} /> Xem</button>
                    <button className="btn btn-ghost btn-sm" onClick={async () => { if (!(await downloadStored(b))) addToast('Dữ liệu mẫu, không có file thật để tải.', 'warning'); }}><IconDownload size={14} /> Tải</button>
                  </div>
                </div>
              ))}
              {preview && <FilePreview key={preview.id} id={preview.id} mime={preview.loai_mime} name={preview.ten_file} />}
            </>
          )}

          {tab === 'loans' && (
            <>
              {dsPhieu.length === 0 && <div style={{ color: 'var(--text-muted)' }}>Hồ sơ chưa từng cho mượn.</div>}
              {dsPhieu.map((p) => (
                <div key={p.id} className="card" style={{ padding: '10px 14px', marginBottom: 10 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <strong>{p.nguoi_muon} ({p.bo_phan})</strong>
                    <span className={`badge ${TRANG_THAI_PHIEU[p.trang_thai].badge}`}>{TRANG_THAI_PHIEU[p.trang_thai].label}</span>
                  </div>
                  <div>{p.muc_dich}</div>
                  <div className="form-hint">Yêu cầu {formatDateVN(p.ngay_yeu_cau)} · Lấy {formatDateVN(p.ngay_lay)} · Hạn trả {formatDateVN(p.han_tra)} · Trả {formatDateVN(p.ngay_tra_thuc_te)}</div>
                  <ol style={{ margin: '8px 0 0', paddingLeft: 18 }}>
                    {p.thoi_gian_xac_nhan_giao && <li>{p.nguoi_giao_ten} giao {soLuongText(p.so_luong_giao)}, {p.tinh_trang_giao} ({formatDateTimeVN(p.thoi_gian_xac_nhan_giao)})</li>}
                    {p.thoi_gian_xac_nhan_nhan && <li>{p.nguoi_muon} xác nhận nhận ({formatDateTimeVN(p.thoi_gian_xac_nhan_nhan)})</li>}
                    {p.chuoi_chuyen_giao.map((c) => (
                      <li key={c.id}>{c.tu_nguoi} → {c.sang_nguoi} ({c.sang_bo_phan}), {formatDateVN(c.ngay_chuyen)}: {{ CHO_NHAN: 'chờ xác nhận', DA_NHAN: 'đã nhận', TU_CHOI: 'không nhận' }[c.trang_thai]}{c.ghi_chu && `. ${c.ghi_chu}`}</li>
                    ))}
                    {p.kiem_tra_tra.map((k) => (
                      <li key={k.id} style={{ color: k.dat ? '#389e0d' : '#cf1322' }}>
                        {formatDateVN(k.ngay)}, {k.nguoi_kiem_tra} kiểm tra trả: {soLuongText(k.so_luong)}, {k.nguyen_ven ? 'nguyên vẹn' : 'không nguyên vẹn'}, {k.dat ? 'đạt' : 'KHÔNG ĐẠT'}{k.ghi_chu && `. ${k.ghi_chu}`}
                      </li>
                    ))}
                  </ol>
                </div>
              ))}
            </>
          )}

          {tab === 'history' && (history.length === 0
            ? <div style={{ color: 'var(--text-muted)' }}>Chưa có nhật ký.</div>
            : history.map((l) => (
              <div key={l.id} style={{ padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
                {l.mo_ta}<div className="form-hint">{l.nguoi_dung_ten} · {formatDateTimeVN(l.thoi_gian)}</div>
              </div>
            )))}
        </div>

        <div className="drawer-footer" style={{ flexWrap: 'wrap' }}>
          {quanLy && tt !== 'DA_THANH_LY' && tt !== 'BAO_MAT' && <button className="btn btn-ghost" onClick={() => onAction({ kind: 'bao-mat', hoSo: hs })}>Báo mất</button>}
          {quanLy && tt === 'BAO_MAT' && <button className="btn btn-primary" onClick={() => onAction({ kind: 'tim-thay', hoSo: hs })}>Tìm thấy, nhập lại kho</button>}
          {quanLy && tt === 'DANG_LUU_KHO' && !phieu && (
            <>
              <button className="btn btn-ghost" onClick={() => onAction({ kind: 'thanh-ly', hoSo: hs })}>Thanh lý / bàn giao ngoài</button>
              <button className="btn btn-secondary" onClick={() => onAction({ kind: 'vi-tri', hoSo: hs })}>Đổi vị trí</button>
            </>
          )}
          {tt === 'DANG_LUU_KHO' && !phieu && (
            <button
              className="btn btn-primary"
              onClick={() => onAction(quanLy ? { kind: 'muon-nhieu', hoSoIds: [hs.id] } : { kind: 'muon', hoSo: hs })}
            >
              Tạo phiếu mượn
            </button>
          )}

          {phieu && phieu.trang_thai !== 'DANG_MUON' && (quanLy || phieu.nguoi_muon_id === me) && <button className="btn btn-ghost" onClick={() => lam(huyPhieuMuon(phieu.id))}>Hủy phiếu</button>}
          {phieu?.trang_thai === 'CHO_BAN_GIAO' && quanLy && <button className="btn btn-primary" onClick={() => onAction({ kind: 'giao', hoSo: hs, phieu })}>Bàn giao</button>}
          {phieu?.trang_thai === 'CHO_NHAN' && phieu.nguoi_muon_id === me && <button className="btn btn-primary" onClick={() => lam(xacNhanNhan(phieu.id))}>Tôi đã nhận đủ hồ sơ</button>}

          {phieu && cho && cho.sang_nguoi_id === me && <button className="btn btn-primary" onClick={() => lam(traLoiChuyenTiep(phieu.id, true))}>Tôi đã nhận hồ sơ</button>}
          {phieu && cho && (quanLy || cho.sang_nguoi_id === me || nguoiDangGiu(phieu).id === me) && <button className="btn btn-ghost" onClick={() => lam(traLoiChuyenTiep(phieu.id, false))}>{cho.sang_nguoi_id === me ? 'Không nhận' : 'Hủy chuyển tiếp'}</button>}
          {phieu?.trang_thai === 'DANG_MUON' && !cho && (quanLy || nguoiDangGiu(phieu).id === me) && <button className="btn btn-secondary" onClick={() => onAction({ kind: 'chuyen', hoSo: hs, phieu })}>Chuyển tiếp</button>}
          {phieu?.trang_thai === 'DANG_MUON' && quanLy && <button className="btn btn-primary" onClick={() => onAction({ kind: 'tra', hoSo: hs, phieu })}>Kiểm tra trả hồ sơ</button>}
        </div>
      </div>
    </div>
  );
};

const escapeHtml = (s: string) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const BienBanBanGiaoModal: React.FC<{
  phieuNhom: PhieuMuonNhom;
  onClose: () => void;
}> = ({ phieuNhom, onClose }) => {
  const { config } = useApp();

  const handlePrint = () => {
    const win = window.open('', '_blank', 'width=900,height=720');
    if (!win) {
      window.print();
      return;
    }
    const rowsHtml = phieuNhom.items
      .map(
        ({ p, hs }, idx) => `
          <tr>
            <td style="text-align:center">${idx + 1}</td>
            <td><strong>${escapeHtml(hs.ma_ho_so)}</strong>${hs.la_mat ? ' (Mật)' : ''}</td>
            <td><strong>${escapeHtml(hs.so_ky_hieu_goc)}</strong><br/>${escapeHtml(hs.ten_ho_so)}</td>
            <td>${escapeHtml(viTriText(hs.vi_tri))}</td>
            <td style="text-align:center">${escapeHtml(formatDateVN(p.han_tra))}</td>
            <td>${escapeHtml(p.tinh_trang_giao || 'Bản gốc, đủ trang')}</td>
            <td style="text-align:center">${p.trang_thai === 'DA_TRA' ? `Đã trả (${escapeHtml(formatDateVN(p.ngay_tra_thuc_te))})` : 'Đang mượn'}</td>
          </tr>
        `
      )
      .join('');

    win.document.write(`<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8" />
<title>Biên bản bàn giao ${escapeHtml(phieuNhom.ma_phieu)}</title>
<style>
  body { font-family: "Times New Roman", serif; color: #111; margin: 28px 36px; font-size: 14px; line-height: 1.45; }
  .head { display: flex; justify-content: space-between; margin-bottom: 18px; }
  .head-left { text-align: center; font-weight: bold; }
  .head-right { text-align: center; }
  h1 { text-align: center; font-size: 18px; margin: 12px 0 4px; text-transform: uppercase; }
  .sub { text-align: center; font-style: italic; margin-bottom: 16px; }
  .meta { margin-bottom: 14px; }
  .meta div { margin: 3px 0; }
  table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 13px; }
  th, td { border: 1px solid #333; padding: 6px 8px; vertical-align: top; }
  th { background: #f3f4f6; text-align: center; }
  .signs { display: grid; grid-template-columns: repeat(${phieuNhom.co_ho_so_mat ? 3 : 2}, 1fr); gap: 16px; margin-top: 28px; text-align: center; }
  .sign-title { font-weight: bold; text-transform: uppercase; }
  .sign-note { font-style: italic; font-size: 12px; margin-bottom: 56px; }
  @media print { body { margin: 12mm; } }
</style>
</head>
<body>
  <div class="head">
    <div class="head-left">
      <div>${escapeHtml(config.ten_cong_ty.toUpperCase())}</div>
      <div>PHÒNG TỔ CHỨC - HÀNH CHÍNH / VĂN THƯ</div>
    </div>
    <div class="head-right">
      <div><strong>CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</strong></div>
      <div>Độc lập – Tự do – Hạnh phúc</div>
    </div>
  </div>
  <h1>BIÊN BẢN BÀN GIAO / PHIẾU MƯỢN HỒ SƠ GỐC</h1>
  <div class="sub">Số phiếu: <strong>${escapeHtml(phieuNhom.ma_phieu)}</strong> · Ngày mượn: ${escapeHtml(formatDateVN(phieuNhom.ngay_muon))}</div>
  <div class="meta">
    <div><strong>Người mượn:</strong> ${escapeHtml(phieuNhom.nguoi_muon)} — <strong>Bộ phận:</strong> ${escapeHtml(phieuNhom.bo_phan)}${phieuNhom.nguoi_nhan_ho ? ` (Người nhận hộ: ${escapeHtml(phieuNhom.nguoi_nhan_ho)})` : ''}</div>
    <div><strong>Người giao (Văn thư):</strong> ${escapeHtml(phieuNhom.nguoi_giao_ten)}${phieuNhom.nguoi_giao_bo_phan ? ` – ${escapeHtml(phieuNhom.nguoi_giao_bo_phan)}` : ''}</div>
    <div><strong>Mục đích mượn:</strong> ${escapeHtml(phieuNhom.muc_dich)}</div>
    <div><strong>Hình thức xác nhận:</strong> ${escapeHtml(phieuNhom.hinh_thuc_xac_nhan ? HINH_THUC_XAC_NHAN_LABELS[phieuNhom.hinh_thuc_xac_nhan] : 'Ký phiếu mượn bản cứng')}</div>
  </div>
  <table>
    <thead>
      <tr>
        <th style="width:36px">STT</th>
        <th style="width:76px">Mã HS</th>
        <th>Số ký hiệu / Tên hồ sơ</th>
        <th style="width:160px">Vị trí lưu kho</th>
        <th style="width:86px">Hạn trả</th>
        <th style="width:140px">Tình trạng bàn giao</th>
        <th style="width:96px">Trạng thái</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="signs">
    <div>
      <div class="sign-title">Bên giao (Văn thư)</div>
      <div class="sign-note">(Ký, ghi rõ họ tên)</div>
      <div><strong>${escapeHtml(phieuNhom.nguoi_giao_ten)}</strong></div>
    </div>
    <div>
      <div class="sign-title">Bên nhận (Người mượn)</div>
      <div class="sign-note">(Ký, ghi rõ họ tên)</div>
      <div><strong>${escapeHtml(phieuNhom.nguoi_nhan_ho || phieuNhom.nguoi_muon)}</strong></div>
    </div>
    ${phieuNhom.co_ho_so_mat ? `
    <div>
      <div class="sign-title">Ban lãnh đạo phê duyệt</div>
      <div class="sign-note">(Bắt buộc với hồ sơ Mật)</div>
      <div>&nbsp;</div>
    </div>` : ''}
  </div>
</body>
</html>`);
    win.document.close();
    win.focus();
    win.print();
  };

  return (
    <div className="overlay" style={{ zIndex: 75 }} onClick={onClose}>
      <div className="modal" style={{ maxWidth: 880 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <strong>Biên bản bàn giao — {phieuNhom.ma_phieu}</strong>
          <button type="button" className="icon-btn" title="Đóng" onClick={onClose}>
            <IconX size={16} />
          </button>
        </div>
        <div className="modal-body" style={{ background: '#fff' }}>
          <div style={{ border: '1px solid var(--border)', borderRadius: 8, padding: 20 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, marginBottom: 14, flexWrap: 'wrap' }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: 13 }}>{config.ten_cong_ty.toUpperCase()}</div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Phòng Tổ chức - Hành chính / Văn thư</div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontWeight: 700, fontSize: 13 }}>CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Độc lập – Tự do – Hạnh phúc</div>
              </div>
            </div>
            <div style={{ textAlign: 'center', marginBottom: 14 }}>
              <h3 style={{ margin: '0 0 4px', fontSize: 16 }}>BIÊN BẢN BÀN GIAO / PHIẾU MƯỢN HỒ SƠ GỐC</h3>
              <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                Số phiếu: <strong>{phieuNhom.ma_phieu}</strong> · Ngày mượn: <strong>{formatDateVN(phieuNhom.ngay_muon)}</strong>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 8, marginBottom: 14, fontSize: 13 }}>
              <div><strong>Người mượn:</strong> {phieuNhom.nguoi_muon} ({phieuNhom.bo_phan})</div>
              {phieuNhom.nguoi_nhan_ho && <div><strong>Người nhận hộ:</strong> {phieuNhom.nguoi_nhan_ho}</div>}
              <div><strong>Người giao:</strong> {phieuNhom.nguoi_giao_ten}{phieuNhom.nguoi_giao_bo_phan ? ` – ${phieuNhom.nguoi_giao_bo_phan}` : ''}</div>
              <div><strong>Mục đích mượn:</strong> {phieuNhom.muc_dich}</div>
              <div><strong>Hình thức xác nhận:</strong> {phieuNhom.hinh_thuc_xac_nhan ? HINH_THUC_XAC_NHAN_LABELS[phieuNhom.hinh_thuc_xac_nhan] : 'Ký phiếu mượn bản cứng'}</div>
            </div>

            <div className="table-wrap" style={{ border: '1px solid var(--border)', borderRadius: 6 }}>
              <table className="table" style={{ fontSize: 12.5 }}>
                <thead>
                  <tr>
                    <th style={{ width: 40, textAlign: 'center' }}>STT</th>
                    <th style={{ width: 84 }}>Mã hồ sơ</th>
                    <th>Số ký hiệu / Tên hồ sơ</th>
                    <th>Vị trí lưu kho</th>
                    <th style={{ width: 92 }}>Hạn trả</th>
                    <th>Tình trạng bàn giao</th>
                    <th style={{ width: 100 }}>Trạng thái</th>
                  </tr>
                </thead>
                <tbody>
                  {phieuNhom.items.map(({ p, hs }, idx) => (
                    <tr key={p.id}>
                      <td style={{ textAlign: 'center' }} className="tabular">{idx + 1}</td>
                      <td className="tabular" style={{ whiteSpace: 'nowrap' }}>
                        <strong>{hs.ma_ho_so}</strong>
                        {hs.la_mat && <span className="badge badge-rose" style={{ marginLeft: 4 }}>Mật</span>}
                      </td>
                      <td><strong>{hs.so_ky_hieu_goc}</strong><div>{hs.ten_ho_so}</div></td>
                      <td>{viTriText(hs.vi_tri)}</td>
                      <td className="tabular" style={{ whiteSpace: 'nowrap' }}>{formatDateVN(p.han_tra)}</td>
                      <td>{p.tinh_trang_giao || 'Bản gốc, đủ trang'}</td>
                      <td>
                        {p.trang_thai === 'DA_TRA'
                          ? `Đã trả ${formatDateVN(p.ngay_tra_thuc_te)}`
                          : TRANG_THAI_PHIEU[p.trang_thai].label}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: phieuNhom.co_ho_so_mat ? 'repeat(3, 1fr)' : 'repeat(2, 1fr)',
                gap: 16,
                marginTop: 22,
                textAlign: 'center',
                fontSize: 13,
              }}
            >
              <div>
                <strong>BÊN GIAO (VĂN THƯ)</strong>
                <div className="form-hint" style={{ marginBottom: 38 }}>(Ký, ghi rõ họ tên)</div>
                <strong>{phieuNhom.nguoi_giao_ten}</strong>
              </div>
              <div>
                <strong>BÊN NHẬN (NGƯỜI MƯỢN)</strong>
                <div className="form-hint" style={{ marginBottom: 38 }}>(Ký, ghi rõ họ tên)</div>
                <strong>{phieuNhom.nguoi_nhan_ho || phieuNhom.nguoi_muon}</strong>
              </div>
              {phieuNhom.co_ho_so_mat && (
                <div>
                  <strong>BAN LÃNH ĐẠO PHÊ DUYỆT</strong>
                  <div className="form-hint" style={{ marginBottom: 38 }}>(Bắt buộc với hồ sơ Mật)</div>
                  <span>&nbsp;</span>
                </div>
              )}
            </div>
          </div>
        </div>
        <div className="modal-footer">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Đóng</button>
          <button type="button" className="btn btn-primary" onClick={handlePrint}>
            <IconFileText size={14} /> In biên bản
          </button>
        </div>
      </div>
    </div>
  );
};

const PhieuMuonDrawer: React.FC<{
  phieuNhom: PhieuMuonNhom;
  homNay: string;
  onClose: () => void;
  onOpenHoSo: (hoSoId: string) => void;
}> = ({ phieuNhom, homNay, onClose, onOpenHoSo }) => {
  const { canManageHoSoGoc, traNhanhHoSo, giaHanPhieuMuon, addToast } = useApp();
  const quanLy = canManageHoSoGoc();

  const [returningId, setReturningId] = useState<string | null>(null);
  const [returnNguyenVen, setReturnNguyenVen] = useState<boolean>(true);
  const [returnGhiChu, setReturnGhiChu] = useState('');

  const [extendingIds, setExtendingIds] = useState<string[] | null>(null);
  const [extendHanMoi, setExtendHanMoi] = useState('');
  const [extendLyDo, setExtendLyDo] = useState('');

  const [showBienBan, setShowBienBan] = useState(false);
  const [previewTepId, setPreviewTepId] = useState<string | null>(null);

  const activeItems = phieuNhom.items.filter(({ p }) => p.trang_thai === 'DANG_MUON');
  const tepDinhKem = phieuNhom.items.find(({ p }) => p.tep_dinh_kem && p.tep_dinh_kem.length > 0)?.p.tep_dinh_kem ?? [];
  const previewTep = tepDinhKem.find((t) => t.id === previewTepId);

  const openReturn = (phieuId: string) => {
    setReturningId(phieuId);
    setReturnNguyenVen(true);
    setReturnGhiChu('');
    setExtendingIds(null);
  };

  const submitReturn = (phieuId: string) => {
    const r = traNhanhHoSo(phieuId, returnNguyenVen, returnGhiChu);
    if (!r.ok) {
      addToast(r.error || 'Không thực hiện được.', 'error');
      return;
    }
    setReturningId(null);
    setReturnGhiChu('');
  };

  const openExtend = (ids: string[], currentHan: string) => {
    setExtendingIds(ids);
    const baseDate = currentHan > homNay ? currentHan : homNay;
    const d = new Date(`${baseDate.slice(0, 10)}T00:00:00Z`);
    if (!Number.isNaN(d.getTime())) {
      d.setUTCDate(d.getUTCDate() + 7);
      setExtendHanMoi(d.toISOString().slice(0, 10));
    } else {
      setExtendHanMoi(homNay);
    }
    setExtendLyDo('');
    setReturningId(null);
  };

  const submitExtend = () => {
    if (!extendingIds) return;
    const r = giaHanPhieuMuon(extendingIds, extendHanMoi, extendLyDo);
    if (!r.ok) {
      addToast(r.error || 'Không gia hạn được.', 'error');
      return;
    }
    setExtendingIds(null);
    setExtendLyDo('');
  };

  return (
    <>
      <div className="drawer-overlay" onClick={onClose}>
        <div className="drawer" style={{ maxWidth: 860 }} onClick={(e) => e.stopPropagation()}>
          <div className="drawer-header" style={{ alignItems: 'flex-start' }}>
            <div>
              <h2 style={{ margin: '0 0 6px', fontSize: 16 }}>
                Phiếu mượn <span className="tabular" style={{ color: 'var(--primary)' }}>{phieuNhom.ma_phieu}</span>
              </h2>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                <span className={`badge ${TRANG_THAI_PHIEU_NHOM[phieuNhom.trang_thai].badge}`}>
                  {phieuNhom.trang_thai === 'QUA_HAN'
                    ? `Quá hạn (${phieuNhom.so_ngay_qua_han_max} ngày)`
                    : TRANG_THAI_PHIEU_NHOM[phieuNhom.trang_thai].label}
                </span>
                <span className="badge badge-slate">
                  Đã trả {phieuNhom.so_da_tra}/{phieuNhom.so_luong} hồ sơ
                </span>
                {phieuNhom.co_ho_so_mat && <span className="badge badge-rose">Có hồ sơ Mật</span>}
              </div>
            </div>
            <button className="icon-btn" title="Đóng" onClick={onClose}><IconX size={16} /></button>
          </div>

          <div className="drawer-body">
            {phieuNhom.trang_thai === 'QUA_HAN' && (
              <div className="alert alert-danger" style={{ marginBottom: 14 }}>
                <IconAlert size={18} />
                <div>
                  Phiếu có <strong>{phieuNhom.so_qua_han}</strong> hồ sơ đang quá hạn trả (tối đa{' '}
                  <strong>{phieuNhom.so_ngay_qua_han_max} ngày</strong>). Vui lòng nhắc người mượn hoàn trả hoặc thực hiện gia hạn.
                </div>
              </div>
            )}

            <div className="section-title" style={{ marginTop: 0 }}>Thông tin chung</div>
            <div style={{ marginBottom: 16 }}>
              <Row label="Người mượn">
                <strong>{phieuNhom.nguoi_muon}</strong> — {phieuNhom.bo_phan}
                {phieuNhom.nguoi_nhan_ho && (
                  <div className="form-hint">Người nhận hộ: {phieuNhom.nguoi_nhan_ho}</div>
                )}
              </Row>
              <Row label="Người giao">
                {phieuNhom.nguoi_giao_ten}
                {phieuNhom.nguoi_giao_bo_phan ? ` – ${phieuNhom.nguoi_giao_bo_phan}` : ''}
              </Row>
              <Row label="Ngày mượn">{formatDateVN(phieuNhom.ngay_muon)}</Row>
              <Row label="Mục đích mượn">{phieuNhom.muc_dich}</Row>
              <Row label="Hình thức xác nhận">
                {phieuNhom.hinh_thuc_xac_nhan
                  ? HINH_THUC_XAC_NHAN_LABELS[phieuNhom.hinh_thuc_xac_nhan]
                  : 'Ký phiếu mượn bản cứng'}
              </Row>
              {tepDinhKem.length > 0 && (
                <Row label="File/ảnh đính kèm">
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {tepDinhKem.map((t) => (
                      <div key={t.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                        <span style={{ fontSize: 13 }}>
                          <strong>{t.ten_file}</strong> ({formatFileSize(t.kich_thuoc)})
                        </span>
                        <span style={{ whiteSpace: 'nowrap' }}>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => setPreviewTepId(previewTepId === t.id ? null : t.id)}
                          >
                            <IconEye size={13} /> Xem
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={async () => {
                              if (!(await downloadStored(t))) addToast('Không tìm thấy file để tải.', 'warning');
                            }}
                          >
                            <IconDownload size={13} /> Tải
                          </button>
                        </span>
                      </div>
                    ))}
                  </div>
                </Row>
              )}
            </div>

            {previewTep && (
              <div style={{ marginBottom: 16 }}>
                <FilePreview key={previewTep.id} id={previewTep.id} mime={previewTep.loai_mime} name={previewTep.ten_file} />
              </div>
            )}

            <div className="section-title">Danh sách hồ sơ trong phiếu ({phieuNhom.so_luong})</div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {phieuNhom.items.map(({ p, hs }, idx) => {
                const isDangMuon = p.trang_thai === 'DANG_MUON';
                const isDaTra = p.trang_thai === 'DA_TRA';
                const conLai = soNgayConLai(p, homNay);
                const isQuaHan = isDangMuon && conLai < 0;
                const giu = isDangMuon ? nguoiDangGiu(p) : null;
                const isReturning = returningId === p.id;
                const isExtendingSingle = extendingIds?.length === 1 && extendingIds[0] === p.id;

                return (
                  <div
                    key={p.id}
                    className="card"
                    style={{
                      padding: '12px 14px',
                      borderColor: isQuaHan ? '#fda4af' : isDaTra ? '#bbf7d0' : 'var(--border)',
                      background: isDaTra ? '#f0fdf4' : isQuaHan ? '#fff1f2' : '#fff',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap' }}>
                      <div style={{ flex: 1, minWidth: 260 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span className="tabular" style={{ color: 'var(--text-muted)', fontSize: 12 }}>#{idx + 1}</span>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            style={{ height: 'auto', padding: 0, color: 'var(--primary)', fontWeight: 700 }}
                            onClick={() => onOpenHoSo(hs.id)}
                          >
                            {hs.ma_ho_so}
                          </button>
                          {hs.la_mat && <span className="badge badge-rose">Mật</span>}
                          <span className={`badge ${isQuaHan ? 'badge-rose' : TRANG_THAI_PHIEU[p.trang_thai].badge}`}>
                            {isQuaHan
                              ? hanTraText(conLai)
                              : isDaTra
                                ? `Đã trả (${formatDateVN(p.ngay_tra_thuc_te)})`
                                : TRANG_THAI_PHIEU[p.trang_thai].label}
                          </span>
                        </div>
                        <div style={{ marginTop: 4, fontWeight: 600 }}>
                          {hs.so_ky_hieu_goc} — {hs.ten_ho_so}
                        </div>
                        <div className="form-hint" style={{ marginTop: 3 }}>
                          Vị trí tủ/kệ: <strong>{viTriText(hs.vi_tri)}</strong>
                          {isDaTra && ' (đã về Đang lưu kho)'}
                        </div>
                        <div className="form-hint" style={{ marginTop: 2 }}>
                          Hạn trả: <strong className="tabular">{formatDateVN(p.han_tra)}</strong> · Tình trạng bàn giao: {p.tinh_trang_giao || '—'}
                          {giu && giu.id !== p.nguoi_muon_id && (
                            <> · Đang chuyển tiếp cho <strong>{giu.ten}</strong> ({giu.bo_phan})</>
                          )}
                        </div>
                        {p.lan_gia_han && p.lan_gia_han.length > 0 && (
                          <div className="form-hint" style={{ marginTop: 3, color: '#1d4ed8' }}>
                            Gia hạn gần nhất: {formatDateVN(p.lan_gia_han[p.lan_gia_han.length - 1].han_cu)} →{' '}
                            {formatDateVN(p.lan_gia_han[p.lan_gia_han.length - 1].han_moi)} ({p.lan_gia_han[p.lan_gia_han.length - 1].ly_do})
                          </div>
                        )}
                      </div>

                      {quanLy && isDangMuon && (
                        <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                          <button
                            type="button"
                            className={`btn btn-sm ${isReturning ? 'btn-secondary' : 'btn-primary'}`}
                            onClick={() => (isReturning ? setReturningId(null) : openReturn(p.id))}
                          >
                            <IconCheck size={14} /> Đã trả
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => (isExtendingSingle ? setExtendingIds(null) : openExtend([p.id], p.han_tra))}
                          >
                            Gia hạn
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Panel kiểm tra tình trạng & xác nhận trả từng hồ sơ lẻ */}
                    {isReturning && (
                      <div
                        style={{
                          marginTop: 10,
                          paddingTop: 10,
                          borderTop: '1px dashed var(--border)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 8,
                        }}
                      >
                        <div style={{ fontWeight: 600, fontSize: 13 }}>
                          Kiểm tra tình trạng khi nhận lại {hs.ma_ho_so}:
                        </div>
                        <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 13 }}>
                          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                            <input
                              type="radio"
                              checked={returnNguyenVen}
                              onChange={() => setReturnNguyenVen(true)}
                            />
                            Đủ bản gốc, nguyên vẹn (chuyển ngay về Đang lưu kho)
                          </label>
                          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                            <input
                              type="radio"
                              checked={!returnNguyenVen}
                              onChange={() => setReturnNguyenVen(false)}
                            />
                            Thiếu trang / hư hỏng (ghi biên bản sai lệch)
                          </label>
                        </div>
                        <input
                          className="input"
                          placeholder={returnNguyenVen ? 'Ghi chú kiểm tra (tùy chọn)...' : 'Bắt buộc ghi rõ nội dung sai lệch / hư hỏng...'}
                          value={returnGhiChu}
                          onChange={(e) => setReturnGhiChu(e.target.value)}
                        />
                        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setReturningId(null)}>
                            Hủy
                          </button>
                          <button
                            type="button"
                            className={`btn btn-sm ${returnNguyenVen ? 'btn-primary' : 'btn-danger'}`}
                            onClick={() => submitReturn(p.id)}
                          >
                            {returnNguyenVen ? 'Xác nhận đã trả & nhập lại kho' : 'Ghi nhận sai lệch'}
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Panel gia hạn 1 tài liệu */}
                    {isExtendingSingle && (
                      <div
                        style={{
                          marginTop: 10,
                          paddingTop: 10,
                          borderTop: '1px dashed var(--border)',
                          display: 'grid',
                          gridTemplateColumns: '160px 1fr auto',
                          gap: 8,
                          alignItems: 'end',
                        }}
                      >
                        <label className="form-group" style={{ margin: 0 }}>
                          <span className="form-label">Hạn trả mới</span>
                          <input
                            type="date"
                            className="input tabular"
                            min={homNay}
                            value={extendHanMoi}
                            onChange={(e) => setExtendHanMoi(e.target.value)}
                          />
                        </label>
                        <label className="form-group" style={{ margin: 0 }}>
                          <span className="form-label">Lý do gia hạn</span>
                          <input
                            className="input"
                            placeholder="VD: Chưa hoàn tất đối chiếu kiểm toán..."
                            value={extendLyDo}
                            onChange={(e) => setExtendLyDo(e.target.value)}
                          />
                        </label>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setExtendingIds(null)}>Hủy</button>
                          <button type="button" className="btn btn-primary btn-sm" onClick={submitExtend}>Lưu</button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Panel gia hạn toàn bộ hồ sơ chưa trả trong phiếu */}
            {extendingIds && extendingIds.length > 1 && (
              <div
                className="card"
                style={{ marginTop: 14, padding: 14, background: '#eff6ff', borderColor: '#bfdbfe' }}
              >
                <div style={{ fontWeight: 600, fontSize: 13.5, marginBottom: 8 }}>
                  Gia hạn toàn bộ {extendingIds.length} hồ sơ chưa trả trong phiếu {phieuNhom.ma_phieu}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '170px 1fr', gap: 10 }}>
                  <label className="form-group" style={{ margin: 0 }}>
                    <span className="form-label">Hạn trả mới</span>
                    <input
                      type="date"
                      className="input tabular"
                      min={homNay}
                      value={extendHanMoi}
                      onChange={(e) => setExtendHanMoi(e.target.value)}
                    />
                  </label>
                  <label className="form-group" style={{ margin: 0 }}>
                    <span className="form-label">Lý do gia hạn</span>
                    <input
                      className="input"
                      placeholder="Nhập lý do gia hạn..."
                      value={extendLyDo}
                      onChange={(e) => setExtendLyDo(e.target.value)}
                    />
                  </label>
                </div>
                <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 10 }}>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setExtendingIds(null)}>Hủy</button>
                  <button type="button" className="btn btn-primary btn-sm" onClick={submitExtend}>Xác nhận gia hạn</button>
                </div>
              </div>
            )}
          </div>

          <div className="drawer-footer" style={{ flexWrap: 'wrap' }}>
            {quanLy && activeItems.length > 1 && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => openExtend(activeItems.map(({ p }) => p.id), phieuNhom.han_tra_xa_nhat)}
              >
                Gia hạn cả phiếu ({activeItems.length} hồ sơ)
              </button>
            )}
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setShowBienBan(true)}
            >
              <IconFileText size={14} /> In / xem biên bản bàn giao
            </button>
          </div>
        </div>
      </div>

      {showBienBan && <BienBanBanGiaoModal phieuNhom={phieuNhom} onClose={() => setShowBienBan(false)} />}
    </>
  );
};
