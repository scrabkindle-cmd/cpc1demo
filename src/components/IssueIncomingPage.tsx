import React, { useMemo, useState } from 'react';
import { GOI_Y_NOI_GUI } from '../data/mockData';
import { useApp } from '../store/AppContext';
import type { ActiveTab, VanBan } from '../types';
import {
  exportToExcel,
  formatDateVN,
  padNumber,
  removeDiacritics,
} from '../utils/vietnamese';
import {
  IconAlert,
  IconCheck,
  IconDownload,
  IconEye,
  IconInbox,
  IconLock,
  IconPlus,
} from './Icons';
import { FilePicker } from './FilePicker';
import {
  TablePaginationFooter,
  TablePaginationHeader,
  useTablePagination,
} from './TablePagination';

interface Props {
  onNavigate: (tab: ActiveTab) => void;
  onOpenDoc: (docId: string) => void;
}

export const IssueIncomingPage: React.FC<Props> = ({ onNavigate, onOpenDoc }) => {
  const {
    soVbs,
    loaiVbs,
    vanBans,
    config,
    canAddIncomingBook,
    saveBook,
    issueIncomingDoc,
    addToast,
  } = useApp();

  const incomingBooks = useMemo(
    () =>
      soVbs
        .filter((s) => s.huong === 'DEN' && s.trang_thai === 'DANG_DUNG')
        .sort((a, b) => b.nam - a.nam),
    [soVbs]
  );

  const namNay = Number(config.ngay_he_thong.slice(0, 4));
  const [soVbId, setSoVbId] = useState('');
  const [kyHieu, setKyHieu] = useState('');
  const [loaiVbTen, setLoaiVbTen] = useState('Công văn');
  const [ngayVb, setNgayVb] = useState(config.ngay_he_thong);
  const [ngayDen, setNgayDen] = useState(config.ngay_he_thong);
  const [noiGui, setNoiGui] = useState('');
  const [trichYeu, setTrichYeu] = useState('');
  const [noiNhan, setNoiNhan] = useState('');
  const [ghiChu, setGhiChu] = useState('');
  const [laMat, setLaMat] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [createdDoc, setCreatedDoc] = useState<VanBan | null>(null);

  // Modal thêm sổ VB đến (phân quyền cho Văn thư / Admin)
  const [showAddBook, setShowAddBook] = useState(false);
  const [newBookName, setNewBookName] = useState('');
  const [newBookYear, setNewBookYear] = useState(String(Number(config.ngay_he_thong.slice(0, 4)) + 1));

  const selectedBook = incomingBooks.find((b) => b.id === soVbId) || incomingBooks.find((b) => b.nam === namNay) || incomingBooks[0];
  // Số đến chạy từ 01 kể từ 01/01 của năm ghi trên sổ, nên sổ phải khớp năm của ngày đến
  const namNgayDen = Number((ngayDen || config.ngay_he_thong).slice(0, 4));
  const soDangMo = selectedBook?.nam === namNgayDen;
  const soDenDuKien = padNumber((selectedBook?.so_hien_tai || 0) + 1);

  const bookIncomingDocs = useMemo(
    () =>
      vanBans
        .filter((v) => v.so_vb_id === selectedBook?.id)
        .sort((a, b) => b.so - a.so),
    [vanBans, selectedBook]
  );

  const incomingPager = useTablePagination(bookIncomingDocs, [selectedBook?.id]);

  const handleAddIncomingBook = () => {
    if (!newBookName.trim()) return;
    saveBook({
      ten: newBookName.trim(),
      nam: Number(newBookYear) || 2027,
      huong: 'DEN',
      loai_id: 'loai_den',
      mau_ky_hieu: 'Số đến: {so}',
      so_hien_tai: 0,
      so_luong_so_trong: 0,
      trang_thai: 'DANG_DUNG',
    });
    setNewBookName('');
    setShowAddBook(false);
  };

  const handleExportIncoming = () => {
    if (!selectedBook) return;
    const headers = ['STT', 'Số đến', 'Ngày đến', 'Số, ký hiệu nơi gửi', 'Ngày VB gốc', 'Nơi gửi', 'Trích yếu nội dung', 'Đơn vị hoặc người nhận', 'Ghi chú'];
    const data = [...bookIncomingDocs].reverse().map((v, idx) => [
      idx + 1,
      padNumber(v.so),
      formatDateVN(v.ngay_den),
      v.ky_hieu,
      formatDateVN(v.ngay_vb),
      v.noi_gui,
      v.trich_yeu,
      v.noi_nhan.join('; '),
      v.ghi_chu,
    ]);
    exportToExcel(`So_${selectedBook.ten.replace(/\s+/g, '_')}`, selectedBook.ten, headers, data);
    addToast(`Đã xuất ${bookIncomingDocs.length} văn bản thuộc "${selectedBook.ten}".`, 'success');
  };

  // Sender suggestions from history + seed list
  const senderSuggestions = useMemo(() => {
    const set = new Set(GOI_Y_NOI_GUI);
    vanBans.forEach((v) => {
      if (v.noi_gui) set.add(v.noi_gui);
    });
    return Array.from(set);
  }, [vanBans]);

  // Duplicate check: same ky_hieu AND same noi_gui
  const duplicateDoc = useMemo(() => {
    if (!kyHieu.trim() || !noiGui.trim()) return null;
    const normKH = removeDiacritics(kyHieu);
    const normNG = removeDiacritics(noiGui);
    return (
      vanBans.find(
        (v) =>
          v.trang_thai !== 'DA_HUY' &&
          removeDiacritics(v.ky_hieu) === normKH &&
          removeDiacritics(v.noi_gui) === normNG
      ) || null
    );
  }, [kyHieu, noiGui, vanBans]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!selectedBook) {
      setError('Không tìm thấy sổ văn bản đến.');
      return;
    }
    if (!kyHieu.trim() || !noiGui.trim() || !trichYeu.trim()) {
      setError('Vui lòng điền đầy đủ các trường bắt buộc.');
      return;
    }

    setSubmitting(true);
    const res = await issueIncomingDoc({
      so_vb_id: selectedBook.id,
      ky_hieu: kyHieu,
      loai_vb_ten: loaiVbTen,
      ngay_vb: ngayVb,
      ngay_den: ngayDen,
      noi_gui: noiGui,
      trich_yeu: trichYeu,
      nguoi_ky: '',
      noi_nhan: noiNhan.trim() ? [noiNhan.trim()] : [],
      ghi_chu: ghiChu,
      la_mat: laMat,
      files,
    });
    setSubmitting(false);

    if (!res.ok || !res.doc) {
      setError(res.error || 'Không thể vào sổ văn bản đến.');
      return;
    }

    setCreatedDoc(res.doc);
    addToast(
      `Đã vào sổ văn bản đến Số ${padNumber(res.doc.so)} và gửi thông báo xử lý!`,
      'success'
    );
  };

  if (createdDoc) {
    const createdBook = soVbs.find((b) => b.id === createdDoc.so_vb_id);
    const createdYear = createdBook?.nam ?? Number((createdDoc.ngay_den || createdDoc.ngay_vb).slice(0, 4));
    return (
      <div className="card" style={{ maxWidth: 660, margin: '24px auto' }}>
        <div className="card-body" style={{ textAlign: 'center', padding: '36px 28px' }}>
          <div
            style={{
              width: 58,
              height: 58,
              borderRadius: 999,
              background: '#ecfdf5',
              color: '#059669',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: 14,
            }}
          >
            <IconCheck size={30} />
          </div>
          <h2 style={{ margin: '0 0 6px', fontSize: 21 }}>Đã vào sổ văn bản đến thành công!</h2>
          <p style={{ margin: '0 0 22px', color: 'var(--text-muted)' }}>
            Hệ thống đã cấp số đến, ghi nhận ngày đến và gửi thông báo cho bộ phận xử lý.
          </p>

          <div
            style={{
              background: '#ecfdf5',
              border: '1.5px solid #a7f3d0',
              borderRadius: 16,
              padding: '20px 24px',
              marginBottom: 20,
            }}
          >
            <div style={{ fontSize: 12, fontWeight: 600, color: '#047857', textTransform: 'uppercase' }}>
              Số đến chính thức
            </div>
            <div className="tabular" style={{ fontSize: 34, fontWeight: 800, color: '#065f46', margin: '4px 0' }}>
              {padNumber(createdDoc.so)}/{createdYear}
            </div>
            <div style={{ fontSize: 13, color: '#047857' }}>
              Ngày đến: <strong>{formatDateVN(createdDoc.ngay_den)}</strong> · Ký hiệu gốc:{' '}
              <strong>{createdDoc.ky_hieu}</strong>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
            <button className="btn btn-primary" onClick={() => onOpenDoc(createdDoc.id)}>
              Xem chi tiết văn bản
            </button>
            <button
              className="btn btn-secondary"
              onClick={() => {
                setCreatedDoc(null);
                setKyHieu('');
                setNgayDen(config.ngay_he_thong);
                setTrichYeu('');
                setGhiChu('');
                setNoiGui('');
                setNoiNhan('');
                setFiles([]);
              }}
            >
              Vào sổ văn bản tiếp theo
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 920, margin: '0 auto' }}>
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">
            <IconInbox size={18} />
            Vào sổ văn bản đến
          </h2>
          <span className="badge badge-emerald">
            Ngày đến: {formatDateVN(ngayDen)}
          </span>
        </div>

        <form onSubmit={handleSubmit} className="card-body">
          {duplicateDoc && (
            <div className="alert alert-warning" style={{ marginBottom: 18 }}>
              <IconAlert size={20} />
              <div>
                <strong>Cảnh báo trùng văn bản đến!</strong> Hệ thống đã có văn bản trùng cả số ký hiệu{' '}
                <strong>{duplicateDoc.ky_hieu}</strong> và nơi gửi{' '}
                <strong>{duplicateDoc.noi_gui}</strong> (Số đến: {padNumber(duplicateDoc.so)}, ngày đến{' '}
                {formatDateVN(duplicateDoc.ngay_den)}). Vui lòng kiểm tra kỹ trước khi xác nhận.
              </div>
            </div>
          )}

          {selectedBook && !soDangMo && (
            <div className="alert alert-warning" style={{ marginBottom: 18 }}>
              <IconAlert size={18} />
              <div>
                Sổ <strong>{selectedBook.ten}</strong>{' '}
                {selectedBook.nam > namNay
                  ? `bắt đầu nhận văn bản từ ngày 01/01/${selectedBook.nam}, số đến đầu tiên là 01.`
                  : `đã kết thúc ngày 31/12/${selectedBook.nam}, chỉ còn để tra cứu.`}
              </div>
            </div>
          )}
          <div className="form-grid">
            <div className="form-group">
              <label className="form-label"><span>Số đến dự kiến (tự động, liên tục)</span></label>
              <input className="input tabular" style={{ fontWeight: 700 }} value={soDangMo ? `${soDenDuKien}/${selectedBook?.nam}` : '—'} disabled />
            </div>

            <div className="form-group">
              <label className="form-label" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>Sổ văn bản đến <span className="req">*</span></span>
                {canAddIncomingBook() && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ padding: '1px 6px', fontSize: 11.5 }}
                    onClick={() => setShowAddBook(true)}
                  >
                    <IconPlus size={12} /> Thêm sổ VB đến
                  </button>
                )}
              </label>
              <select
                className="select"
                value={selectedBook?.id || ''}
                onChange={(e) => setSoVbId(e.target.value)}
                required
              >
                {incomingBooks.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.ten}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">
                <span>Tên loại văn bản <span className="req">*</span></span>
              </label>
              <select
                className="select"
                value={loaiVbTen}
                onChange={(e) => setLoaiVbTen(e.target.value)}
              >
                <option value="Công văn">Công văn</option>
                {loaiVbs
                  .filter((l) => l.dang_dung && l.ky_hieu !== 'ĐẾN')
                  .map((l) => (
                    <option key={l.id} value={l.ten}>
                      {l.ten}
                    </option>
                  ))}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">
                <span>Số, ký hiệu của nơi gửi <span className="req">*</span></span>
              </label>
              <input
                className="input"
                value={kyHieu}
                onChange={(e) => setKyHieu(e.target.value)}
                placeholder="Ví dụ: 412/SYT-NVD"
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label">
                <span>Ngày tháng văn bản gốc <span className="req">*</span></span>
                <span className="form-hint">Chọn lịch hoặc điền tay</span>
              </label>
              <input
                type="date"
                className="input tabular"
                value={ngayVb}
                onChange={(e) => setNgayVb(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label">
                <span>Nơi gửi (gợi ý từ lịch sử) <span className="req">*</span></span>
              </label>
              <input
                className="input"
                list="goi-y-noi-gui"
                value={noiGui}
                onChange={(e) => setNoiGui(e.target.value)}
                placeholder="Ví dụ: Sở Y tế Hà Nội"
                required
              />
              <datalist id="goi-y-noi-gui">
                {senderSuggestions.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </div>

            <div className="form-group">
              <label className="form-label">
                <span>Ngày đến <span className="req">*</span></span>
                <span className="form-hint">Mặc định hôm nay, có thể sửa nếu nhập bù</span>
              </label>
              <input
                type="date"
                className="input tabular"
                value={ngayDen}
                max={config.ngay_he_thong}
                onChange={(e) => setNgayDen(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label">
                <span>Đơn vị hoặc người nhận</span>
              </label>
              <input
                className="input"
                value={noiNhan}
                onChange={(e) => setNoiNhan(e.target.value)}
                placeholder="Nhập đơn vị hoặc người nhận (không bắt buộc)..."
              />
            </div>

            <div className="form-group full">
              <label className="form-label">
                <span>Trích yếu nội dung <span className="req">*</span></span>
                <span className="form-hint tabular">{trichYeu.length}/500 ký tự</span>
              </label>
              <textarea
                className="textarea"
                maxLength={500}
                value={trichYeu}
                onChange={(e) => setTrichYeu(e.target.value)}
                placeholder="Nhập trích yếu nội dung văn bản đến..."
                required
              />
            </div>

            <div className="form-group full">
              <label className="form-label">Tải bản scan lên</label>
              <FilePicker files={files} onChange={setFiles} hint="Tên file tự đặt theo quy tắc YYYY.MM.DD_SoKyHieu_TrichYeuVB.pdf" />
            </div>

            <div className="form-group full">
              <label className="form-label">Ghi chú</label>
              <input
                className="input"
                value={ghiChu}
                onChange={(e) => setGhiChu(e.target.value)}
                placeholder="Hạn xử lý, yêu cầu đặc biệt..."
              />
            </div>

            <div className="form-group full">
              <label
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  cursor: 'pointer',
                  fontSize: 13.5,
                  fontWeight: 500,
                }}
              >
                <input
                  type="checkbox"
                  checked={laMat}
                  onChange={(e) => setLaMat(e.target.checked)}
                />
                <IconLock size={15} />
                Văn bản mật (giới hạn người xem)
              </label>
            </div>
          </div>

          {error && (
            <div className="alert alert-danger" style={{ marginTop: 16 }}>
              <IconAlert size={18} /> {error}
            </div>
          )}

          <div
            style={{
              marginTop: 22,
              paddingTop: 18,
              borderTop: '1px solid var(--border)',
              display: 'flex',
              justifyContent: 'flex-end',
              gap: 10,
            }}
          >
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => onNavigate('dashboard')}
            >
              Hủy bỏ
            </button>
            <button type="submit" className="btn btn-emerald btn-lg" disabled={submitting || !soDangMo}>
              <IconCheck size={17} />
              {submitting ? 'Đang lưu...' : `Xác nhận vào sổ đến (Số ${soDenDuKien})`}
            </button>
          </div>
        </form>
      </div>

      {/* Danh sách văn bản đến trong sổ đang chọn */}
      <div className="card" style={{ marginTop: 20 }}>
        <div className="card-header" style={{ flexWrap: 'wrap', gap: 10 }}>
          <div className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <h3 style={{ margin: 0, fontSize: 'inherit', fontWeight: 'inherit' }}>
              Danh sách {selectedBook?.ten}
            </h3>
            <TablePaginationHeader
              totalItems={incomingPager.totalItems}
              pageSize={incomingPager.pageSize}
              onPageSizeChange={incomingPager.setPageSize}
              currentPage={incomingPager.currentPage}
              totalPages={incomingPager.totalPages}
              onPageChange={incomingPager.setCurrentPage}
              unitLabel="văn bản"
            />
          </div>
          <button
            type="button"
            className="btn btn-emerald btn-sm"
            disabled={bookIncomingDocs.length === 0}
            onClick={handleExportIncoming}
          >
            <IconDownload size={14} /> Xuất Sổ VB đến (Excel)
          </button>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Số đến</th>
                <th>Ngày đến</th>
                <th>Số, ký hiệu nơi gửi</th>
                <th>Ngày VB gốc</th>
                <th>Nơi gửi</th>
                <th>Trích yếu nội dung</th>
                <th>Đơn vị / Người nhận</th>
                <th style={{ textAlign: 'right' }}>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {bookIncomingDocs.length === 0 && (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', padding: 24, color: 'var(--text-muted)' }}>
                    Chưa có văn bản nào trong sổ {selectedBook?.ten}. Văn bản đầu tiên sẽ nhận Số đến <strong>01</strong>.
                  </td>
                </tr>
              )}
              {incomingPager.paginatedItems.map((v) => (
                <tr key={v.id}>
                  <td className="tabular"><strong style={{ color: '#047857' }}>{padNumber(v.so)}</strong></td>
                  <td className="tabular">{formatDateVN(v.ngay_den)}</td>
                  <td className="tabular">{v.ky_hieu}</td>
                  <td className="tabular">{formatDateVN(v.ngay_vb)}</td>
                  <td>{v.noi_gui}</td>
                  <td style={{ maxWidth: 260 }}>{v.trich_yeu}</td>
                  <td style={{ fontSize: 12.5 }}>{v.noi_nhan.join(', ')}</td>
                  <td style={{ textAlign: 'right' }}>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => onOpenDoc(v.id)}>
                      <IconEye size={13} /> Chi tiết
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <TablePaginationFooter
          totalItems={incomingPager.totalItems}
          pageSize={incomingPager.pageSize}
          currentPage={incomingPager.currentPage}
          totalPages={incomingPager.totalPages}
          onPageChange={incomingPager.setCurrentPage}
          unitLabel="văn bản"
        />
      </div>

      {/* Modal thêm sổ VB đến (phân quyền Văn thư / Admin) */}
      {showAddBook && (
        <div className="overlay" onClick={() => setShowAddBook(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header"><strong>Thêm sổ văn bản đến mới</strong></div>
            <div className="modal-body">
              <div className="form-group">
                <label className="form-label">Tên sổ VB đến <span className="req">*</span></label>
                <input
                  className="input"
                  value={newBookName}
                  onChange={(e) => setNewBookName(e.target.value)}
                  placeholder="VD: Công văn đến 2028"
                />
              </div>
              <div className="form-group">
                <label className="form-label">Năm áp dụng <span className="req">*</span></label>
                <input
                  className="input tabular"
                  type="number"
                  value={newBookYear}
                  onChange={(e) => setNewBookYear(e.target.value)}
                />
                <div className="form-hint">Số đến sẽ tự động bắt đầu liên tục từ số 01 (không cách số).</div>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-ghost" onClick={() => setShowAddBook(false)}>Hủy</button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={!newBookName.trim()}
                onClick={handleAddIncomingBook}
              >
                Tạo sổ VB đến
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
