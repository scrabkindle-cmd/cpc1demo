import React, { useState } from 'react';
import { LOAI_HO_SO_GOC } from '../data/mockData';
import { useApp } from '../store/AppContext';
import type { HoSoGoc, PhieuMuonTra, TrangThaiHoSoGoc } from '../types';
import { downloadStored } from '../utils/download';
import {
  chuyenTiepChoNhan,
  hanTraText,
  nguoiDangGiu,
  phieuDangMo,
  soLuongText,
  soNgayConLai,
  TRANG_THAI_HO_SO,
  TRANG_THAI_PHIEU,
  trangThaiHienTai,
  viTriText,
} from '../utils/hoSo';
import { exportToExcel, formatDateTimeVN, formatDateVN, formatFileSize, removeDiacritics } from '../utils/vietnamese';
import { FilePreview } from './FilePreview';
import { HoSoForm, LoaiBanLabel, type HoSoAction } from './HoSoForms';
import { IconAlert, IconDownload, IconEye, IconPlus, IconSearch, IconX } from './Icons';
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
  const [phieuTrangThai, setPhieuTrangThai] = useState<PhieuMuonTra['trang_thai'] | 'QUA_HAN' | ''>('');
  const [phieuNgayMuonTu, setPhieuNgayMuonTu] = useState('');
  const [phieuNgayMuonDen, setPhieuNgayMuonDen] = useState('');
  const [sortBy, setSortBy] = useState<'ma_ho_so' | 'ngay_ban_hanh'>('ma_ho_so');
  const [sortDir, setSortDir] = useState<'desc' | 'asc'>('desc');
  const [showExportModal, setShowExportModal] = useState(false);
  const [exportFromNum, setExportFromNum] = useState('');
  const [exportToNum, setExportToNum] = useState('');
  const [action, setAction] = useState<HoSoAction | null>(null);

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

  const dsNguoiMuonPhieu = [...new Set(phieus.map(({ p }) => p.nguoi_muon).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'vi'));
  const phieuWords = removeDiacritics(phieuQ).split(/\s+/).filter(Boolean);
  const phieuRows = phieus.filter(({ p, hs }) => {
    const quaHan = p.trang_thai === 'DANG_MUON' && p.han_tra < homNay;
    if (phieuNguoiMuon && p.nguoi_muon !== phieuNguoiMuon) return false;
    if (phieuTrangThai === 'QUA_HAN') {
      if (!quaHan) return false;
    } else if (phieuTrangThai && p.trang_thai !== phieuTrangThai) {
      return false;
    }
    const ngayMuon = ngayMuonPhieu(p);
    if (phieuNgayMuonTu && (!ngayMuon || ngayMuon < phieuNgayMuonTu)) return false;
    if (phieuNgayMuonDen && (!ngayMuon || ngayMuon > phieuNgayMuonDen)) return false;
    if (phieuWords.length === 0) return true;
    const giu = p.trang_thai === 'DANG_MUON' ? nguoiDangGiu(p) : null;
    const hay = removeDiacritics([
      hs.ma_ho_so,
      hs.so_ky_hieu_goc,
      hs.ten_ho_so,
      p.nguoi_muon,
      p.bo_phan,
      giu?.ten,
      giu?.bo_phan,
      p.muc_dich,
      ngayMuon,
      formatDateVN(p.ngay_lay),
      formatDateVN(p.ngay_yeu_cau),
      formatDateVN(p.han_tra),
      TRANG_THAI_PHIEU[p.trang_thai].label,
      quaHan ? `${hanTraText(soNgayConLai(p, homNay))} quá hạn` : '',
    ].join(' '));
    return phieuWords.every((w) => hay.includes(w));
  });
  const hasPhieuFilter = Boolean(phieuQ || phieuNguoiMuon || phieuTrangThai || phieuNgayMuonTu || phieuNgayMuonDen);
  const khoPager = useTablePagination(rows, [q, loai, trangThai, ngayBanHanhTu, ngayBanHanhDen, sortBy, sortDir]);
  const phieuPager = useTablePagination(phieuRows, [phieuQ, phieuNguoiMuon, phieuTrangThai, phieuNgayMuonTu, phieuNgayMuonDen]);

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
        <button className={`tab-btn ${tab === 'phieu' ? 'active' : ''}`} onClick={() => setTab('phieu')}>Phiếu mượn – trả ({phieus.length})</button>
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
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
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
                {rows.length === 0 && <tr><td colSpan={7} style={{ textAlign: 'center', padding: 28, color: 'var(--text-muted)' }}>Không có hồ sơ phù hợp.</td></tr>}
                {khoPager.paginatedItems.map(({ hs, phieu, tt }) => (
                  <tr key={hs.id} className={tt === 'QUA_HAN_TRA' ? 'row-overdue' : ''} style={{ cursor: 'pointer' }} onClick={() => onTargetChange({ hoSoId: hs.id })}>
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
                ))}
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
                  placeholder="Tìm nhanh theo mã hồ sơ, số ký hiệu, tên hồ sơ, người mượn, ngày mượn, trạng thái..."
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
                onChange={(e) => setPhieuTrangThai(e.target.value as PhieuMuonTra['trang_thai'] | 'QUA_HAN' | '')}
              >
                <option value="">Tất cả trạng thái</option>
                <option value="QUA_HAN">
                  Quá hạn trả ({phieus.filter(({ p }) => p.trang_thai === 'DANG_MUON' && p.han_tra < homNay).length})
                </option>
                {Object.entries(TRANG_THAI_PHIEU).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label} ({phieus.filter(({ p }) => p.trang_thai === k).length})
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
                unitLabel="dòng"
              />
            </div>
          </div>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th style={{ whiteSpace: 'nowrap' }}>Mã hồ sơ</th>
                  <th>Số ký hiệu, tên hồ sơ</th>
                  <th>Người mượn</th>
                  <th>Mục đích</th>
                  <th style={{ whiteSpace: 'nowrap' }}>Ngày lấy</th>
                  <th style={{ whiteSpace: 'nowrap' }}>Hạn trả</th>
                  <th style={{ whiteSpace: 'nowrap' }}>Ngày trả</th>
                  <th>Trạng thái</th>
                </tr>
              </thead>
              <tbody>
                {phieuRows.length === 0 && (
                  <tr>
                    <td colSpan={8} style={{ textAlign: 'center', padding: 28, color: 'var(--text-muted)' }}>
                      {phieus.length === 0 ? 'Chưa có phiếu mượn nào.' : 'Không có phiếu mượn phù hợp.'}
                    </td>
                  </tr>
                )}
                {phieuPager.paginatedItems.map(({ p, hs }) => {
                  const quaHan = p.trang_thai === 'DANG_MUON' && p.han_tra < homNay;
                  return (
                    <tr key={p.id} className={quaHan ? 'row-overdue' : ''} style={{ cursor: 'pointer' }} onClick={() => onTargetChange({ hoSoId: hs.id })}>
                      <td className="tabular" style={{ whiteSpace: 'nowrap' }}>
                        <strong style={{ color: 'var(--primary)' }}>{hs.ma_ho_so}</strong>
                        {hs.la_mat && <span className="badge badge-rose" style={{ marginLeft: 6 }}>Mật</span>}
                      </td>
                      <td style={{ maxWidth: 320 }}>
                        <strong>{hs.so_ky_hieu_goc}</strong>
                        <div>{hs.ten_ho_so}</div>
                      </td>
                      <td>{p.nguoi_muon}<div className="form-hint">{p.bo_phan}</div></td>
                      <td style={{ maxWidth: 280 }}>{p.muc_dich}</td>
                      <td className="tabular" style={{ whiteSpace: 'nowrap' }}>{formatDateVN(p.ngay_lay)}</td>
                      <td className="tabular" style={{ whiteSpace: 'nowrap' }}>{formatDateVN(p.han_tra)}</td>
                      <td className="tabular" style={{ whiteSpace: 'nowrap' }}>{formatDateVN(p.ngay_tra_thuc_te)}</td>
                      <td><span className={`badge ${quaHan ? 'badge-rose' : TRANG_THAI_PHIEU[p.trang_thai].badge}`}>{quaHan ? hanTraText(soNgayConLai(p, homNay)) : TRANG_THAI_PHIEU[p.trang_thai].label}</span></td>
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
            unitLabel="dòng"
          />
        </div>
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
          {tt === 'DANG_LUU_KHO' && !phieu && <button className="btn btn-primary" onClick={() => onAction({ kind: 'muon', hoSo: hs })}>Tạo phiếu mượn</button>}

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
