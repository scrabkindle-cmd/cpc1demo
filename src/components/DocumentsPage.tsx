import React, { useState } from 'react';
import { DANH_BA_NGUOI_KY, DANH_MUC_VAN_BAN } from '../data/mockData';
import { useApp } from '../store/AppContext';
import type { VanBan } from '../types';
import { StatusBadge } from './StatusBadge';
import {
  IconDownload,
  IconFileText,
  IconPlus,
  IconSearch,
} from './Icons';
import {
  buildAutoFileName,
  exportToExcel,
  formatDateTimeVN,
  formatDateVN,
  padNumber,
  removeDiacritics,
  toPascal,
} from '../utils/vietnamese';
import { downloadStored } from '../utils/download';
import { FilePicker } from './FilePicker';
import { RecipientInput } from './RecipientInput';
import {
  TablePaginationFooter,
  TablePaginationHeader,
  useTablePagination,
} from './TablePagination';

// Loại "Công văn đi" và "Công văn" là một khi tìm kiếm
const tenLoai = (ten: string) => (ten === 'Công văn đi' ? 'Công văn' : ten);

/** Tìm theo số VB: "26" chỉ ra số 26, không ra mọi văn bản năm 2026. */
const khopSoVb = (v: VanBan, tim: string) => {
  const chuan = (x: string) => x.toLowerCase().replace(/\s+/g, '').replace(/^0+(?=\d)/, '');
  const t = chuan(tim);
  if (t.includes('/')) return chuan(v.ky_hieu).startsWith(t);
  return chuan(`${v.so}${v.hau_to}`) === t || chuan(v.ky_hieu.split('/')[0]) === t;
};

export const DocumentsPage: React.FC<{ onOpenDoc: (id: string) => void }> = ({ onOpenDoc }) => {
  const {
    vanBans,
    soVbs,
    loaiVbs,
    danhMucTuTao,
    users,
    currentUser,
    attachments,
    config,
    canViewDoc,
    canExport,
    createInternalDoc,
    addDanhMuc,
    addToast,
  } = useApp();

  // Bộ lọc tìm kiếm nhanh & chi tiết
  const [q, setQ] = useState('');
  const [danhMuc, setDanhMuc] = useState('');
  const [loai, setLoai] = useState('');
  const [soFilter, setSoFilter] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [creator, setCreator] = useState('');
  const [hasFile, setHasFile] = useState('');

  // Modal lưu văn bản nội bộ mới
  const [showAddModal, setShowAddModal] = useState(false);
  const [nbDanhMuc, setNbDanhMuc] = useState('Quy trình');
  const [addingDanhMuc, setAddingDanhMuc] = useState(false);
  const [newDanhMucName, setNewDanhMucName] = useState('');
  const [nbLoai, setNbLoai] = useState('Quy trình');
  const [nbSo, setNbSo] = useState('');
  const [nbKyHieu, setNbKyHieu] = useState('');
  const [nbNgayVb, setNbNgayVb] = useState(config.ngay_he_thong);
  const [nbTrichYeu, setNbTrichYeu] = useState('');
  const [nbNguoiKy, setNbNguoiKy] = useState('');
  const [nbNoiGui, setNbNoiGui] = useState('');
  const [nbNoiNhan, setNbNoiNhan] = useState<string[]>([]);
  const [nbGhiChu, setNbGhiChu] = useState('');
  const [nbLaMat, setNbLaMat] = useState(false);
  const [nbFiles, setNbFiles] = useState<File[]>([]);
  const [nbError, setNbError] = useState('');

  const bookOf = (id: string) => soVbs.find((s) => s.id === id);

  const getDocCategory = (v: VanBan): string => {
    if (v.danh_muc) return v.danh_muc;
    const b = bookOf(v.so_vb_id);
    if (b?.loai_id === 'loai_hdqt') {
      return 'Hội đồng quản trị';
    }
    if (b?.huong === 'DEN') return 'Văn bản đến';
    if (b?.huong === 'DI') return 'Văn bản đi';
    return 'Khác';
  };

  const getDocFolder = (v: VanBan): string =>
    v.thu_muc_luu || `${v.ngay_vb.slice(0, 4)}/${toPascal(getDocCategory(v))}/${toPascal(v.loai_vb_ten)}`;

  const visibleDocs = vanBans.filter(canViewDoc);
  const danhMucs = [...new Set([...DANH_MUC_VAN_BAN, ...danhMucTuTao, ...visibleDocs.map(getDocCategory)])];
  const demDanhMuc = (cat: string) => visibleDocs.filter((v) => getDocCategory(v) === cat).length;
  // Văn bản đi/đến phải lấy số ở sổ, không lưu thẳng vào kho nội bộ
  const danhMucNoiBo = [...new Set([...DANH_MUC_VAN_BAN, ...danhMucTuTao])].filter(
    (c) => c !== 'Văn bản đi' && c !== 'Văn bản đến' && (c !== 'Hội đồng quản trị' || currentUser?.vai_tro !== 'NHAN_VIEN')
  );
  const loaiTen = [...new Set(['Công văn', ...loaiVbs.filter((l) => l.ky_hieu !== 'ĐẾN').map((l) => tenLoai(l.ten))])];

  const nq = removeDiacritics(q);
  const rows = visibleDocs
    .filter((v) => {
      const cat = getDocCategory(v);
      if (danhMuc && cat !== danhMuc) return false;
      if (loai && tenLoai(v.loai_vb_ten) !== loai) return false;
      if (soFilter.trim() && !khopSoVb(v, soFilter)) return false;
      if (from && v.ngay_vb < from) return false;
      if (to && v.ngay_vb > to) return false;
      if (creator && v.nguoi_tao !== creator) return false;
      if (hasFile && attachments.some((a) => a.van_ban_id === v.id) !== (hasFile === 'yes')) return false;
      if (!nq) return true;
      const hay = removeDiacritics(
        [padNumber(v.so, v.hau_to), v.ky_hieu, v.trich_yeu, v.ngay_vb, formatDateVN(v.ngay_vb), v.nguoi_ky, v.noi_nhan.join(' '), v.noi_gui, v.ghi_chu, v.loai_vb_ten, cat].join(' ')
      );
      // Gõ nhiều từ không cần đúng thứ tự
      return nq.split(/\s+/).every((w) => hay.includes(w));
    })
    .sort((a, b) => new Date(b.ngay_tao).getTime() - new Date(a.ngay_tao).getTime());

  const docsPager = useTablePagination(rows, [q, danhMuc, loai, soFilter, from, to, creator, hasFile]);

  const latestFile = (id: string) =>
    attachments
      .filter((a) => a.van_ban_id === id)
      .sort((a, b) => b.phien_ban - a.phien_ban)[0];

  const doExport = () => {
    const headers = [
      'STT',
      'Danh mục',
      'Thư mục lưu',
      'Loại VB',
      'Số VB',
      'Ký hiệu',
      'Ngày VB',
      'Trích yếu nội dung',
      'Người ký',
      'Nơi gửi',
      'Nơi nhận',
      'Ngày tạo',
      'Người tạo',
      'File scan (chuẩn tên)',
    ];
    const data = rows.map((v, i) => [
      i + 1,
      getDocCategory(v),
      getDocFolder(v),
      v.loai_vb_ten,
      v.so > 0 ? padNumber(v.so, v.hau_to) : '—',
      v.ky_hieu,
      formatDateVN(v.ngay_vb),
      v.trich_yeu,
      v.nguoi_ky,
      v.noi_gui,
      v.noi_nhan.join('; '),
      formatDateTimeVN(v.ngay_tao),
      v.nguoi_tao_ten,
      latestFile(v.id)?.ten_file || 'Chưa có file',
    ]);
    exportToExcel(`KhoVanBanNoiBo_${config.ngay_he_thong}`, 'Văn bản nội bộ', headers, data);
    addToast(`Đã xuất ${rows.length} văn bản theo bộ lọc hiện tại.`, 'success');
  };

  const reset = () => {
    setQ('');
    setDanhMuc('');
    setLoai('');
    setSoFilter('');
    setFrom('');
    setTo('');
    setCreator('');
    setHasFile('');
  };

  const handleSaveInternal = async (e: React.FormEvent) => {
    e.preventDefault();
    setNbError('');
    const res = await createInternalDoc({
      danh_muc: nbDanhMuc,
      loai_vb_ten: nbLoai,
      so: Number(nbSo) || 0,
      ky_hieu: nbKyHieu,
      ngay_vb: nbNgayVb,
      trich_yeu: nbTrichYeu,
      nguoi_ky: nbNguoiKy,
      noi_gui: nbNoiGui,
      noi_nhan: nbNoiNhan,
      ghi_chu: nbGhiChu,
      la_mat: nbLaMat,
      files: nbFiles,
    });
    if (!res.ok) {
      setNbError(res.error || 'Không thể lưu văn bản.');
      return;
    }
    setShowAddModal(false);
    setNbSo('');
    setNbKyHieu('');
    setNbTrichYeu('');
    setNbGhiChu('');
    setNbFiles([]);
  };

  const previewAutoName =
    nbKyHieu && nbTrichYeu
      ? buildAutoFileName(nbNgayVb, nbKyHieu, nbTrichYeu, nbFiles[0]?.name || 'vanban.pdf')
      : '2026.12.23_145-2026-CV-CPC1HN_BaoCaoDinhKy.pdf';

  return (
    <div>
      {/* Banner quy tắc đặt tên file & nút Lưu văn bản nội bộ */}
      <div className="alert alert-info" style={{ marginBottom: 14, justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap' }}>
        <div>
          <strong>Quy tắc lưu & đặt tên file chuẩn:</strong>{' '}
          <code>YYYY.MM.DD_SoKyHieu_TrichYeuVB.pdf</code>{' '}
          <span style={{ color: 'var(--text-secondary)', fontSize: 12.5 }}>
            (VD: <code>2026.12.23_145-2026-CV-CPC1HN_BaoCaoDinhKy.pdf</code>; dấu / trong số ký hiệu đổi thành - vì Windows không cho đặt tên file có dấu /)
          </span>
        </div>
        <button className="btn btn-primary btn-sm" onClick={() => setShowAddModal(true)}>
          <IconPlus size={14} /> Lưu văn bản nội bộ mới
        </button>
      </div>

      {/* Thanh chọn Mục hồ sơ (Danh mục) */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
        <button
          className={`btn btn-sm ${danhMuc === '' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setDanhMuc('')}
        >
          Tất cả ({visibleDocs.length})
        </button>
        {danhMucs.map((cat) => (
          <button
            key={cat}
            className={`btn btn-sm ${danhMuc === cat ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setDanhMuc(cat)}
          >
            {cat} ({demDanhMuc(cat)})
          </button>
        ))}
      </div>

      {/* Khối tìm kiếm nhanh & tìm kiếm chi tiết */}
      <div className="card" style={{ marginBottom: 16 }}>
        <div className="card-body">
          <div style={{ position: 'relative', marginBottom: 14 }}>
            <span style={{ position: 'absolute', left: 12, top: 11, color: 'var(--text-muted)' }}>
              <IconSearch size={16} />
            </span>
            <input
              className="input"
              style={{ paddingLeft: 36 }}
              placeholder="Tìm kiếm nhanh theo số, ký hiệu, trích yếu, ngày tháng văn bản (VD: 20/12/2026), người ký, nơi nhận/gửi..."
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          <div className="form-grid">
            <div className="form-group">
              <label className="form-label">Danh mục hồ sơ</label>
              <select className="select" value={danhMuc} onChange={(e) => setDanhMuc(e.target.value)}>
                <option value="">Tất cả danh mục</option>
                {danhMucs.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Loại VB</label>
              <select className="select" value={loai} onChange={(e) => setLoai(e.target.value)}>
                <option value="">Tất cả loại VB</option>
                {loaiTen.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Từ ngày</label>
              <input type="date" className="input tabular" value={from} onChange={(e) => setFrom(e.target.value)} />
            </div>
            <div className="form-group">
              <label className="form-label">Đến ngày</label>
              <input type="date" className="input tabular" value={to} onChange={(e) => setTo(e.target.value)} />
            </div>
            <div className="form-group">
              <label className="form-label">Số VB (điền tay)</label>
              <input
                className="input tabular"
                placeholder="VD: 126, 88, 204..."
                value={soFilter}
                onChange={(e) => setSoFilter(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Người tạo</label>
              <select className="select" value={creator} onChange={(e) => setCreator(e.target.value)}>
                <option value="">Tất cả</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>{u.ho_ten}</option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">File scan</label>
              <select className="select" value={hasFile} onChange={(e) => setHasFile(e.target.value)}>
                <option value="">Tất cả</option>
                <option value="yes">Đã có file scan</option>
                <option value="no">Chưa có file scan</option>
              </select>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 14, justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span style={{ color: 'var(--text-secondary)', fontSize: 13 }}>
                Danh sách văn bản
              </span>
              <TablePaginationHeader
                totalItems={docsPager.totalItems}
                pageSize={docsPager.pageSize}
                onPageSizeChange={docsPager.setPageSize}
                currentPage={docsPager.currentPage}
                totalPages={docsPager.totalPages}
                onPageChange={docsPager.setCurrentPage}
                unitLabel="dòng"
              />
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn btn-ghost" onClick={reset}>Xóa bộ lọc</button>
              {canExport() && (
                <button className="btn btn-emerald" onClick={doExport} disabled={rows.length === 0}>
                  <IconDownload size={15} /> Xuất Excel
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Bảng danh sách văn bản theo thời gian tạo gần nhất */}
      <div className="card">
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Danh mục / Thư mục</th>
                <th>Số & Ký hiệu</th>
                <th>Ngày VB</th>
                <th>Loại & Trích yếu nội dung</th>
                <th>Người ký / Tạo</th>
                <th>File scan (chuẩn tên)</th>
                <th style={{ textAlign: 'right' }}>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: 32, color: 'var(--text-muted)' }}>
                    Không có văn bản phù hợp với điều kiện tìm kiếm.
                  </td>
                </tr>
              )}
              {docsPager.paginatedItems.map((v) => {
                const f = latestFile(v.id);
                const cat = getDocCategory(v);
                return (
                  <tr key={v.id}>
                    <td style={{ minWidth: 130, wordBreak: 'break-word' }}>
                      <span className="badge badge-blue">{cat}</span>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 3 }}>
                        <code>/{getDocFolder(v)}</code>
                      </div>
                    </td>
                    <td className="tabular" style={{ whiteSpace: 'nowrap' }}>
                      <strong style={{ color: '#1e3a8a' }}>{v.ky_hieu}</strong>
                      {v.la_mat && <span className="badge badge-rose" style={{ marginLeft: 6 }}>Mật</span>}
                      {v.trang_thai === 'DA_HUY' && <div><StatusBadge status={v.trang_thai} /></div>}
                      {v.so > 0 && (
                        <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                          Số: {padNumber(v.so, v.hau_to)}
                        </div>
                      )}
                    </td>
                    <td className="tabular" style={{ whiteSpace: 'nowrap' }}>
                      {formatDateVN(v.ngay_vb)}
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        Tạo: {formatDateTimeVN(v.ngay_tao)}
                      </div>
                    </td>
                    <td style={{ minWidth: 240 }}>
                      <span className="badge badge-slate" style={{ marginRight: 6 }}>{v.loai_vb_ten}</span>
                      {v.trich_yeu}
                    </td>
                    <td style={{ fontSize: 12.5 }}>
                      <div><strong>{v.nguoi_ky || '—'}</strong></div>
                      <div style={{ color: 'var(--text-muted)' }}>Tạo: {v.nguoi_tao_ten}</div>
                    </td>
                    <td style={{ minWidth: 150 }}>
                      {f ? (
                        <div>
                          <span className="badge badge-emerald">Đã có scan</span>
                          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 3, wordBreak: 'break-all' }}>
                            {f.ten_file}
                          </div>
                        </div>
                      ) : (
                        <span className="badge badge-slate">Chưa có scan</span>
                      )}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <button className="btn btn-ghost btn-sm" onClick={() => onOpenDoc(v.id)}>
                        <IconFileText size={14} /> Chi tiết
                      </button>
                      {f && (
                        <>
                          <button className="btn btn-ghost btn-sm" onClick={async () => { if (!(await downloadStored(f))) addToast('Dữ liệu mẫu, không có file thật để tải.', 'warning'); }}>
                            <IconDownload size={14} /> Tải
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <TablePaginationFooter
          totalItems={docsPager.totalItems}
          pageSize={docsPager.pageSize}
          currentPage={docsPager.currentPage}
          totalPages={docsPager.totalPages}
          onPageChange={docsPager.setCurrentPage}
          unitLabel="dòng"
        />
      </div>

      {/* Modal Lưu văn bản nội bộ mới */}
      {showAddModal && (
        <div className="overlay" onClick={() => setShowAddModal(false)}>
          <div className="modal modal-lg" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <strong>Lưu văn bản nội bộ theo mục hồ sơ</strong>
            </div>
            <form onSubmit={handleSaveInternal}>
              <div className="modal-body">
                {nbError && <div className="alert alert-danger" style={{ marginBottom: 12 }}>{nbError}</div>}
                <div className="form-grid">
                  <div className="form-group">
                    <label className="form-label" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span>Danh mục / Mục hồ sơ <span className="req">*</span></span>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        style={{ padding: '1px 6px', fontSize: 11.5 }}
                        onClick={() => {
                          setAddingDanhMuc((v) => !v);
                          setNewDanhMucName('');
                        }}
                      >
                        <IconPlus size={12} /> Thêm danh mục
                      </button>
                    </label>
                    <select className="select" value={nbDanhMuc} onChange={(e) => setNbDanhMuc(e.target.value)}>
                      {danhMucNoiBo.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                    {addingDanhMuc && (
                      <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                        <input
                          className="input"
                          style={{ height: 32, fontSize: 12.5 }}
                          value={newDanhMucName}
                          onChange={(e) => setNewDanhMucName(e.target.value)}
                          placeholder="Nhập tên danh mục / mục hồ sơ mới..."
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              const r = addDanhMuc(newDanhMucName);
                              if (!r.ok) addToast(r.error || 'Không thể thêm danh mục.', 'error');
                              else if (r.ten) {
                                setNbDanhMuc(r.ten);
                                setNewDanhMucName('');
                                setAddingDanhMuc(false);
                              }
                            }
                          }}
                        />
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => {
                            const r = addDanhMuc(newDanhMucName);
                            if (!r.ok) addToast(r.error || 'Không thể thêm danh mục.', 'error');
                            else if (r.ten) {
                              setNbDanhMuc(r.ten);
                              setNewDanhMucName('');
                              setAddingDanhMuc(false);
                            }
                          }}
                        >
                          Lưu
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => {
                            setAddingDanhMuc(false);
                            setNewDanhMucName('');
                          }}
                        >
                          Hủy
                        </button>
                      </div>
                    )}
                  </div>
                  <div className="form-group">
                    <label className="form-label">Loại văn bản <span className="req">*</span></label>
                    <select className="select" value={nbLoai} onChange={(e) => setNbLoai(e.target.value)}>
                      {loaiTen.map((t) => (
                        <option key={t} value={t}>{t}</option>
                      ))}
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Số VB (nếu có)</label>
                    <input className="input tabular" type="number" value={nbSo} onChange={(e) => setNbSo(e.target.value)} placeholder="VD: 15" />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Số, ký hiệu VB <span className="req">*</span></label>
                    <input className="input" value={nbKyHieu} onChange={(e) => setNbKyHieu(e.target.value)} placeholder="VD: 15/2026/QT-CPC1HN" required />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Ngày tháng VB <span className="req">*</span></label>
                    <input type="date" className="input tabular" value={nbNgayVb} onChange={(e) => setNbNgayVb(e.target.value)} required />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Người ký</label>
                    <select className="select" value={nbNguoiKy} onChange={(e) => setNbNguoiKy(e.target.value)}>
                      <option value="">— Chọn người ký —</option>
                      {DANH_BA_NGUOI_KY.map((n) => <option key={n} value={n.split(' — ')[0]}>{n}</option>)}
                    </select>
                  </div>
                  <div className="form-group full">
                    <label className="form-label">Trích yếu nội dung <span className="req">*</span></label>
                    <textarea className="textarea" value={nbTrichYeu} onChange={(e) => setNbTrichYeu(e.target.value)} placeholder="Nhập trích yếu nội dung văn bản..." required />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Đơn vị ban hành / Nơi gửi</label>
                    <input className="input" value={nbNoiGui} onChange={(e) => setNbNoiGui(e.target.value)} placeholder="VD: Phòng QA, Phòng TCHC..." />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Ghi chú</label>
                    <input className="input" value={nbGhiChu} onChange={(e) => setNbGhiChu(e.target.value)} placeholder="Thời hạn hiệu lực, ghi chú..." />
                  </div>
                  <div className="form-group full">
                    <label className="form-label">Nơi nhận / Phạm vi áp dụng</label>
                    <RecipientInput value={nbNoiNhan} onChange={setNbNoiNhan} placeholder="Chọn phòng ban hoặc nhập..." />
                  </div>
                  <div className="form-group full">
                    <label className="form-label">Tải bản scan / tệp điện tử lên</label>
                    <FilePicker files={nbFiles} onChange={setNbFiles} hint={<>Tên file khi lưu: <code>{previewAutoName}</code></>} />
                  </div>
                  <div className="form-group full">
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 13 }}>
                      <input type="checkbox" checked={nbLaMat} onChange={(e) => setNbLaMat(e.target.checked)} />
                      Văn bản mật (giới hạn quyền xem)
                    </label>
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-ghost" onClick={() => setShowAddModal(false)}>Đóng</button>
                <button type="submit" className="btn btn-primary">Lưu vào kho nội bộ</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
