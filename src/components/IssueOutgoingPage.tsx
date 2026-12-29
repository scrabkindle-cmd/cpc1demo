import React, { useMemo, useState } from 'react';
import { DANH_BA_NGUOI_KY } from '../data/mockData';
import { useApp } from '../store/AppContext';
import type { ActiveTab, VanBan } from '../types';
import {
  exportToExcel,
  formatDateTimeVN,
  formatDateVN,
  formatKyHieu,
  padNumber,
  removeDiacritics,
} from '../utils/vietnamese';
import {
  IconAlert,
  IconBookmark,
  IconCheck,
  IconCopy,
  IconDownload,
  IconEdit,
  IconEye,
  IconLock,
  IconPlus,
  IconSearch,
  IconSend,
  IconUpload,
  IconX,
} from './Icons';
import { FilePicker } from './FilePicker';
import { downloadStored } from '../utils/download';
import { isSunday, listSundaysInRange } from '../utils/chotNgay';
import { StatusBadge } from './StatusBadge';

interface Props {
  onNavigate: (tab: ActiveTab) => void;
  onOpenDoc: (docId: string) => void;
}

export const IssueOutgoingPage: React.FC<Props> = ({ onNavigate, onOpenDoc }) => {
  const {
    soVbs,
    loaiVbs,
    vanBans,
    soTrongs,
    attachments,
    config,
    currentUser,
    canViewBook,
    canViewDoc,
    canUseBlankNumbers,
    canManageBlanks,
    canAddDocType,
    getProjectedNumber,
    getFreeBlanksForDate,
    getSubBase,
    getNextSubSuffix,
    getAdjacentDateBounds,
    issueOutgoingDoc,
    issueBlankNumber,
    issueSubNumber,
    addManualBlanks,
    updateBlankDate,
    uploadAttachments,
    saveDocType,
    addToast,
  } = useApp();

  const [soVbId, setSoVbId] = useState('');
  const [loaiIdOverride, setLoaiIdOverride] = useState<string | null>(null);
  const [ngayVb, setNgayVb] = useState(config.ngay_he_thong);
  const [trichYeu, setTrichYeu] = useState('');
  const [nguoiKy, setNguoiKy] = useState('');
  const [noiNhan, setNoiNhan] = useState('');
  const [ghiChu, setGhiChu] = useState('');
  const [laMat, setLaMat] = useState(false);
  const [choice, setChoice] = useState<string>('AUTO'); // AUTO | <so_trong_id>
  const [kyOverride, setKyOverride] = useState<string | null>(null);
  const [lyDo, setLyDo] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState('');
  const [issuedDoc, setIssuedDoc] = useState<VanBan | null>(null);
  const [copied, setCopied] = useState(false);

  // Modal thêm số trống thủ công tại danh sách số
  const [showManualModal, setShowManualModal] = useState(false);
  const [manualCount, setManualCount] = useState('5');
  const [manualReason, setManualReason] = useState('');
  const [manualError, setManualError] = useState('');

  // Modal thêm loại văn bản (cho Văn thư / Admin)
  const [showAddTypeModal, setShowAddTypeModal] = useState(false);
  const [newTypeName, setNewTypeName] = useState('');
  const [newTypeCode, setNewTypeCode] = useState('');

  // Sửa ngày tháng VB trực tiếp trên bảng danh sách số (chỉ trong khoảng ngày liền kề trước/sau)
  const [editingDateKey, setEditingDateKey] = useState<string | null>(null);
  const [editingDateValue, setEditingDateValue] = useState('');

  // Bộ lọc bảng Excel danh sách số theo ngày
  const [listSearch, setListSearch] = useState('');
  const [exportFromDate, setExportFromDate] = useState('');
  const [exportToDate, setExportToDate] = useState('');

  // Ưu tiên hiển thị các sổ năm mới lên đầu
  const activeOutgoingBooks = useMemo(
    () =>
      soVbs
        .filter((s) => s.huong === 'DI' && s.trang_thai === 'DANG_DUNG' && canViewBook(s))
        .sort((a, b) => b.nam - a.nam),
    [soVbs, canViewBook]
  );
  const loaiCuaSo = soVbs.find((b) => b.id === soVbId)?.loai_id;
  const selectedYear = Number(ngayVb.slice(0, 4));
  const selectedBook =
    activeOutgoingBooks.find((b) => b.id === soVbId) ||
    activeOutgoingBooks.find((b) => b.nam === selectedYear && b.loai_id === loaiCuaSo) ||
    activeOutgoingBooks.find((b) => b.nam === selectedYear) ||
    activeOutgoingBooks[0];
  const activeTypes = useMemo(
    () => loaiVbs.filter((l) => l.dang_dung && l.ky_hieu !== 'ĐẾN'),
    [loaiVbs]
  );
  const selectedLoai =
    activeTypes.find((l) => l.id === (loaiIdOverride || selectedBook?.loai_id)) ||
    activeTypes[0];

  const projected = selectedBook ? getProjectedNumber(selectedBook.id, ngayVb) : null;
  const isPast = ngayVb < config.ngay_he_thong;
  const freeBlanks = selectedBook ? getFreeBlanksForDate(selectedBook.id, ngayVb) : [];
  const lastOfDay = selectedBook ? getSubBase(selectedBook.id, ngayVb) : null;
  const canSub = isPast && canManageBlanks() && freeBlanks.length === 0 && lastOfDay !== null;

  // Tự động lấy số nhỏ nhất còn trống trong ngày (hoặc số trống đã chọn từ bảng bên dưới)
  const resolved = (() => {
    if (!selectedBook) {
      return { mode: 'NONE' as const, so: null as number | null, blank: undefined as (typeof soTrongs)[number] | undefined };
    }
    if (choice !== 'AUTO') {
      const pickedB = freeBlanks.find((b) => b.id === choice);
      if (pickedB) {
        return { mode: 'BLANK' as const, so: pickedB.so, blank: pickedB };
      }
    }
    if (freeBlanks.length > 0) {
      return { mode: 'BLANK' as const, so: freeBlanks[0].so, blank: freeBlanks[0] };
    }
    if (!isPast && projected !== null) {
      return { mode: 'NEW' as const, so: projected, blank: undefined };
    }
    if (canSub && lastOfDay !== null) {
      return { mode: 'SUB' as const, so: lastOfDay, blank: undefined };
    }
    return { mode: 'NONE' as const, so: null, blank: undefined };
  })();

  const pickedMode = resolved.mode;
  const pickedSo = resolved.so;
  const pickedBlank = resolved.blank;
  const subSuffix =
    selectedBook && lastOfDay !== null ? getNextSubSuffix(selectedBook.id, lastOfDay) : '';
  const pickedHauTo = pickedMode === 'SUB' ? subSuffix : '';

  const autoKyHieu =
    selectedBook && pickedSo !== null
      ? formatKyHieu(
          selectedBook.mau_ky_hieu,
          pickedSo,
          pickedHauTo,
          selectedLoai?.ky_hieu || 'VB',
          config.ma_cong_ty,
          selectedBook.nam
        )
      : '';
  const kyHieuValue = kyOverride ?? autoKyHieu;
  const soHienThi =
    pickedSo !== null && selectedBook
      ? `${padNumber(pickedSo, pickedHauTo)}/${selectedBook.nam}`
      : '—';

  // Bảng danh sách dạng Excel của sổ đang chọn (gộp cả văn bản đã cấp + số trống + ngày Chủ nhật)
  type ExcelRow =
    | { kind: 'DOC'; so: number; hauTo: string; date: string; doc: VanBan }
    | { kind: 'BLANK'; so: number; date: string; blankId: string; lyDo?: string; nguon?: string }
    | { kind: 'SUNDAY'; date: string };

  const excelRows = ((): ExcelRow[] => {
    if (!selectedBook) return [];
    const nq = removeDiacritics(listSearch.trim());
    const bookDocs = vanBans.filter((v) => v.so_vb_id === selectedBook.id && canViewDoc(v));
    const bookBlanks = soTrongs.filter((st) => st.so_vb_id === selectedBook.id && st.trang_thai === 'TRONG');

    const docs: ExcelRow[] = bookDocs
      .filter((v) => {
        if (exportFromDate && v.ngay_vb < exportFromDate) return false;
        if (exportToDate && v.ngay_vb > exportToDate) return false;
        if (nq) {
          const hay = removeDiacritics(
            [
              padNumber(v.so, v.hau_to),
              v.ky_hieu,
              v.trich_yeu,
              v.nguoi_ky,
              v.noi_nhan.join(' '),
              formatDateVN(v.ngay_vb),
              v.loai_vb_ten,
            ].join(' ')
          );
          if (!hay.includes(nq)) return false;
        }
        return true;
      })
      .map((doc) => ({ kind: 'DOC', so: doc.so, hauTo: doc.hau_to, date: doc.ngay_vb, doc }));

    const blanks: ExcelRow[] = bookBlanks
      .filter((st) => {
        if (exportFromDate && st.ngay_giu < exportFromDate) return false;
        if (exportToDate && st.ngay_giu > exportToDate) return false;
        if (nq) {
          const hay = removeDiacritics(
            [padNumber(st.so), formatDateVN(st.ngay_giu), 'so trong', st.ly_do || ''].join(' ')
          );
          if (!hay.includes(nq)) return false;
        }
        return true;
      })
      .map((st) => ({
        kind: 'BLANK',
        so: st.so,
        date: st.ngay_giu,
        blankId: st.id,
        lyDo: st.ly_do,
        nguon: st.nguon,
      }));

    // Riêng ngày Chủ nhật chỉ hiển thị 1 dòng ngày nghỉ, không tự động cách số trống
    const allDates = [
      ...bookDocs.map((v) => v.ngay_vb),
      ...bookBlanks.map((st) => st.ngay_giu),
    ].filter(Boolean);
    const activeDateSet = new Set(allDates);
    const sundays: ExcelRow[] = [];
    if (allDates.length > 0) {
      const sortedDates = [...allDates].sort();
      const minD = sortedDates[0];
      const maxD = sortedDates[sortedDates.length - 1];
      for (const d of listSundaysInRange(minD, maxD)) {
        if (activeDateSet.has(d)) continue;
        if (exportFromDate && d < exportFromDate) continue;
        if (exportToDate && d > exportToDate) continue;
        if (nq) {
          const hay = removeDiacritics([formatDateVN(d), 'chu nhat', 'ngay nghi'].join(' '));
          if (!hay.includes(nq)) continue;
        }
        sundays.push({ kind: 'SUNDAY', date: d });
      }
    }

    return [...docs, ...blanks, ...sundays].sort((a, b) => {
      if (b.date !== a.date) return b.date.localeCompare(a.date);
      const sa = a.kind === 'SUNDAY' ? 0 : a.so;
      const sb = b.kind === 'SUNDAY' ? 0 : b.so;
      if (sb !== sa) return sb - sa;
      const ha = a.kind === 'DOC' ? a.hauTo : '';
      const hb = b.kind === 'DOC' ? b.hauTo : '';
      return hb.localeCompare(ha);
    });
  })();

  const latestFile = (docId: string) =>
    attachments
      .filter((a) => a.van_ban_id === docId)
      .sort((a, b) => b.phien_ban - a.phien_ban)[0];

  const handleCopy = (text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopied(true);
    addToast(`Đã sao chép: ${text}`, 'success');
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!selectedBook) {
      setError('Vui lòng chọn sổ văn bản.');
      return;
    }
    if (pickedMode === 'NONE' || pickedSo === null) {
      setError('Chưa chọn được số cho ngày văn bản này.');
      return;
    }
    if (!trichYeu.trim()) {
      setError('Vui lòng nhập trích yếu nội dung.');
      return;
    }
    if (trichYeu.trim().length > 500) {
      setError('Trích yếu nội dung không vượt quá 500 ký tự.');
      return;
    }
    if (!nguoiKy.trim()) {
      setError('Vui lòng chọn người ký.');
      return;
    }
    if (pickedMode === 'SUB' && !lyDo.trim()) {
      setError('Bắt buộc ghi rõ lý do chèn số phụ.');
      return;
    }

    const base = {
      so_vb_id: selectedBook.id,
      ngay_vb: ngayVb,
      trich_yeu: trichYeu,
      nguoi_ky: nguoiKy,
      noi_nhan: noiNhan.trim() ? [noiNhan.trim()] : [],
      ghi_chu: ghiChu,
      la_mat: laMat,
      ky_hieu: kyHieuValue,
      loai_vb_ten: selectedLoai?.ten,
    };
    const res =
      pickedMode === 'NEW'
        ? issueOutgoingDoc({ ...base, so: pickedSo })
        : pickedMode === 'SUB'
          ? issueSubNumber({ ...base, ly_do: lyDo })
          : issueBlankNumber({ ...base, so_trong_id: pickedBlank!.id });

    if (!res.ok || !res.doc) {
      setError(res.error || 'Không thể cấp số văn bản.');
      return;
    }
    setIssuedDoc(res.doc);
    addToast(`Đã cấp số ${res.doc.ky_hieu}`, 'success');
    if (files.length > 0) {
      const up = await uploadAttachments(res.doc, files);
      if (!up.ok) addToast(`Đã cấp số nhưng chưa lưu được bản scan: ${up.error}`, 'error');
    }
  };

  const handleManualBlanksSubmit = () => {
    setManualError('');
    if (!selectedBook) return;
    const r = addManualBlanks(selectedBook.id, Number(manualCount), manualReason);
    if (!r.ok) {
      setManualError(r.error || 'Không thể thêm số trống.');
      return;
    }
    addToast(`Đã thêm ${r.count} số trống cho sổ "${selectedBook.ten}".`, 'success');
    setShowManualModal(false);
    setManualReason('');
  };

  const handleAddDocType = () => {
    if (!newTypeName.trim() || !newTypeCode.trim()) return;
    saveDocType({ ten: newTypeName.trim(), ky_hieu: newTypeCode.trim(), dang_dung: true });
    setNewTypeName('');
    setNewTypeCode('');
    setShowAddTypeModal(false);
  };

  const handleExportBookByDate = () => {
    if (!selectedBook) return;
    const headers = [
      'STT',
      'Số VB (Số/Năm)',
      'Ký hiệu VB',
      'Ngày tháng VB',
      'Loại văn bản',
      'Trích yếu nội dung',
      'Người ký',
      'Nơi nhận VB',
      'Ngày tạo',
      'Người tạo',
      'Trạng thái',
      'Tên file scan',
    ];
    // Xuất đầy đủ cả số đã cấp lẫn số trống (và dòng Chủ nhật), xếp theo ngày & số từ nhỏ đến lớn
    const allRows = [...excelRows].sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      const sa = a.kind === 'SUNDAY' ? 0 : a.so;
      const sb = b.kind === 'SUNDAY' ? 0 : b.so;
      if (sa !== sb) return sa - sb;
      const ha = a.kind === 'DOC' ? a.hauTo : '';
      const hb = b.kind === 'DOC' ? b.hauTo : '';
      return ha.localeCompare(hb);
    });
    const data = allRows.map((row, idx) => {
      if (row.kind === 'SUNDAY') {
        return [
          idx + 1,
          '—',
          'Chủ nhật',
          formatDateVN(row.date),
          '',
          'Ngày nghỉ (Chủ nhật) — không tự động cách số trống',
          '',
          '',
          '',
          '',
          'Nghỉ',
          '',
        ];
      }
      if (row.kind === 'BLANK') {
        return [
          idx + 1,
          `${padNumber(row.so)}/${selectedBook.nam}`,
          `Số trống (${row.nguon === 'THU_CONG' ? 'chủ động' : 'cách ngày'})`,
          formatDateVN(row.date),
          '',
          row.lyDo ? `Lý do giữ số: ${row.lyDo}` : 'Số trống chưa sử dụng',
          '',
          '',
          '',
          '',
          'Số trống',
          '',
        ];
      }
      const { doc } = row;
      return [
        idx + 1,
        `${padNumber(doc.so, doc.hau_to)}/${selectedBook.nam}`,
        doc.ky_hieu,
        formatDateVN(doc.ngay_vb),
        doc.loai_vb_ten,
        doc.trich_yeu,
        doc.nguoi_ky,
        doc.noi_nhan.join('; '),
        formatDateTimeVN(doc.ngay_tao),
        doc.nguoi_tao_ten,
        doc.trang_thai === 'DA_CO_SCAN' ? 'Đã có scan' : doc.trang_thai === 'DA_HUY' ? 'Đã hủy' : 'Đã cấp số',
        latestFile(doc.id)?.ten_file || 'Chưa có scan',
      ];
    });
    const suffix = exportFromDate || exportToDate ? `${exportFromDate || 'dau'}_${exportToDate || 'nay'}` : config.ngay_he_thong;
    exportToExcel(`So_${selectedBook.ten.replace(/\s+/g, '_')}_${suffix}`, selectedBook.ten, headers, data);
    addToast(`Đã xuất ${allRows.length} dòng (gồm cả số trống) thuộc "${selectedBook.ten}".`, 'success');
  };

  const handleReset = () => {
    setIssuedDoc(null);
    setTrichYeu('');
    setNoiNhan('');
    setGhiChu('');
    setLaMat(false);
    setNgayVb(config.ngay_he_thong);
    setChoice('AUTO');
    setKyOverride(null);
    setLyDo('');
    setFiles([]);
    setError('');
  };

  if (issuedDoc) {
    const doc = issuedDoc;
    const issuedBook = soVbs.find((b) => b.id === doc.so_vb_id);
    const issuedYear = issuedBook?.nam ?? Number(doc.ngay_vb.slice(0, 4));
    return (
      <div className="card" style={{ maxWidth: 680, margin: '24px auto' }}>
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
          <h2 style={{ margin: '0 0 6px', fontSize: 21 }}>Đã cấp số văn bản đi thành công!</h2>
          <p style={{ margin: '0 0 22px', color: 'var(--text-muted)' }}>
            Ghi số bên dưới lên văn bản, trình ký, đóng dấu và tải bản scan lên để hoàn thành hồ sơ.
          </p>

          <div
            style={{
              background: '#f8fafc',
              border: '1.5px solid #bfdbfe',
              borderRadius: 16,
              padding: '22px 24px',
              marginBottom: 20,
            }}
          >
            <div style={{ fontSize: 12, fontWeight: 600, color: '#64748b', textTransform: 'uppercase' }}>
              Số VB: {padNumber(doc.so, doc.hau_to)}/{issuedYear} · Ký hiệu chính thức
            </div>
            <div
              className="tabular"
              style={{ fontSize: 32, fontWeight: 800, color: '#1e3a8a', margin: '6px 0 14px' }}
            >
              {doc.ky_hieu}
            </div>
            <button className="btn btn-primary" onClick={() => handleCopy(doc.ky_hieu)}>
              {copied ? <IconCheck size={16} /> : <IconCopy size={16} />}
              {copied ? 'Đã sao chép!' : 'Sao chép số, ký hiệu'}
            </button>
          </div>


          <div
            style={{
              textAlign: 'left',
              background: '#ffffff',
              border: '1px solid var(--border)',
              borderRadius: 12,
              padding: 16,
              fontSize: 13,
              marginBottom: 22,
            }}
          >
            <div><strong>Loại & Trích yếu:</strong> [{doc.loai_vb_ten}] {doc.trich_yeu}</div>
            <div style={{ marginTop: 6, color: 'var(--text-secondary)' }}>
              <strong>Ngày VB:</strong> {formatDateVN(doc.ngay_vb)} · <strong>Người ký:</strong> {doc.nguoi_ky} ·{' '}
              <strong>Người tạo:</strong> {doc.nguoi_tao_ten}
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
            <button className="btn btn-emerald" onClick={() => onOpenDoc(doc.id)}>
              <IconUpload size={16} /> Xem / Tải bản scan đã ký
            </button>
            <button className="btn btn-secondary" onClick={handleReset}>
              Lấy số văn bản khác
            </button>
            <button className="btn btn-ghost" onClick={() => onNavigate('documents')}>
              Tra cứu văn bản nội bộ
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 1120, margin: '0 auto' }}>
      {/* Phiếu lấy số văn bản đi */}
      <div className="card" style={{ marginBottom: 20 }}>
        <div className="card-header">
          <h2 className="card-title">
            <IconSend size={18} />
            Phiếu lấy số văn bản đi
          </h2>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <span className="badge badge-blue">Mỗi ngày tự cách {selectedBook?.so_luong_so_trong ?? 3} số trống</span>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="card-body">
          {/* Tự động lấy số nhỏ nhất trong ngày */}
          <div className="projected-box" style={{ marginBottom: 20, display: 'block' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
              <div>
                <div style={{ fontSize: 12, fontWeight: 600, color: '#1e40af', marginBottom: 2 }}>
                  {pickedMode === 'SUB'
                    ? `Chèn số phụ cho ngày ${formatDateVN(ngayVb)}`
                    : choice !== 'AUTO' && pickedMode === 'BLANK'
                      ? `Số trống đang chọn · Ngày ${formatDateVN(ngayVb)}`
                      : `Tự động lấy số nhỏ nhất ngày ${formatDateVN(ngayVb)}`}
                </div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
                  <strong className="tabular" style={{ fontSize: 22, color: '#1d4ed8' }}>{soHienThi}</strong>
                  {kyHieuValue && (
                    <span className="tabular" style={{ fontSize: 13.5, fontWeight: 600, color: '#334155' }}>
                      {kyHieuValue}
                    </span>
                  )}
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                {pickedMode === 'BLANK' && (
                  <span className="badge badge-blue">Còn {freeBlanks.length} số trống trong ngày</span>
                )}
                {pickedMode === 'NEW' && (
                  <span className="badge badge-slate">
                    {isSunday(ngayVb)
                      ? 'Chủ nhật — không tự cách số trống'
                      : `Số kế tiếp · tự cách ${selectedBook?.so_luong_so_trong ?? 3} số trống`}
                  </span>
                )}
                {choice !== 'AUTO' && pickedMode === 'BLANK' && freeBlanks[0] && freeBlanks[0].id !== pickedBlank?.id && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ fontSize: 12 }}
                    onClick={() => {
                      setChoice('AUTO');
                      setKyOverride(null);
                    }}
                  >
                    Về số nhỏ nhất ({padNumber(freeBlanks[0].so)}/{selectedBook?.nam})
                  </button>
                )}
              </div>
            </div>

            {pickedMode === 'NONE' && (
              <div className="alert alert-warning" style={{ marginTop: 10 }}>
                <IconAlert size={18} />
                <div>
                  {!selectedBook
                    ? `Chưa có sổ văn bản đi nào đang dùng cho năm ${ngayVb.slice(0, 4) || '…'}.`
                    : 'Ngày này đã hết số trống. Vui lòng chọn ngày khác hoặc liên hệ Văn thư để chèn số phụ.'}
                </div>
              </div>
            )}
            {pickedMode === 'SUB' && (
              <div className="form-group" style={{ marginTop: 10 }}>
                <div className="form-hint">Ngày này đã hết số trống: số phụ được chèn ngay sau số {padNumber(lastOfDay!)}.</div>
                <label className="form-label"><span>Lý do chèn số phụ ({padNumber(lastOfDay!, subSuffix)}) <span className="req">*</span></span></label>
                <input
                  className="input"
                  value={lyDo}
                  onChange={(e) => setLyDo(e.target.value)}
                  placeholder="VD: Ngày đã hết số trống, cần ban hành gấp văn bản bổ sung..."
                />
              </div>
            )}
          </div>

          <div className="form-grid">
            <div className="form-group">
              <label className="form-label">
                <span>Sổ văn bản <span className="req">*</span></span>
              </label>
              <select
                className="select"
                value={selectedBook?.id || ''}
                onChange={(e) => {
                  const nextId = e.target.value;
                  const nextBook = activeOutgoingBooks.find((b) => b.id === nextId);
                  setSoVbId(nextId);
                  setLoaiIdOverride(null);
                  setChoice('AUTO');
                  setKyOverride(null);
                  if (nextBook) {
                    const startDate = nextBook.ngay_bat_dau || `${nextBook.nam}-01-01`;
                    const endDate = nextBook.ngay_ket_thuc || `${nextBook.nam}-12-31`;
                    if (ngayVb < startDate || ngayVb > endDate) {
                      setNgayVb(startDate);
                    }
                  }
                }}
                required
              >
                {activeOutgoingBooks.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.ten}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>Loại văn bản <span className="req">*</span></span>
                {canAddDocType() && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ padding: '1px 6px', fontSize: 11.5 }}
                    onClick={() => setShowAddTypeModal(true)}
                  >
                    <IconPlus size={12} /> Thêm loại VB
                  </button>
                )}
              </label>
              <select
                className="select"
                value={selectedLoai?.id || ''}
                onChange={(e) => {
                  const loaiId = e.target.value;
                  setLoaiIdOverride(loaiId);
                  setKyOverride(null);
                  // Loại có sổ riêng thì vào sổ riêng cùng năm, loại khác (Tờ trình, Giấy mời...) lấy số trong sổ Công văn đi cùng năm
                  const sameYearBooks = activeOutgoingBooks.filter((b) => b.nam === (selectedBook?.nam ?? selectedYear));
                  const so =
                    sameYearBooks.find((b) => b.loai_id === loaiId) ||
                    sameYearBooks.find((b) => b.loai_id === 'loai_cv') ||
                    activeOutgoingBooks.find((b) => b.loai_id === loaiId) ||
                    activeOutgoingBooks.find((b) => b.loai_id === 'loai_cv');
                  if (so && so.id !== selectedBook?.id) {
                    setSoVbId(so.id);
                    setChoice('AUTO');
                  }
                }}
              >
                {activeTypes.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.ten} ({l.ky_hieu})
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">
                <span>Số VB [Số/Năm] (tự điền)</span>
              </label>
              <input className="input tabular" style={{ fontWeight: 700, color: '#1e3a8a' }} value={soHienThi} disabled />
            </div>

            <div className="form-group">
              <label className="form-label">
                <span>Ký hiệu VB (tự động, có thể sửa tay)</span>
              </label>
              <input
                className="input tabular"
                value={kyHieuValue}
                onChange={(e) => setKyOverride(e.target.value)}
                placeholder="VD: 456/2026/CV-CPC1HN"
              />
            </div>

            <div className="form-group">
              <label className="form-label">
                <span>Ngày tháng VB <span className="req">*</span></span>
                <span className="form-hint">Mặc định hôm nay, chọn lịch hoặc điền tay</span>
              </label>
              <input
                type="date"
                className="input tabular"
                value={ngayVb}
                onChange={(e) => {
                  setNgayVb(e.target.value);
                  setChoice('AUTO');
                  setKyOverride(null);
                }}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label">
                <span>Người ký <span className="req">*</span></span>
                <span className="form-hint">Ban lãnh đạo, Trưởng phòng, Phó phòng</span>
              </label>
              <select
                className="select"
                value={nguoiKy}
                onChange={(e) => setNguoiKy(e.target.value)}
                required
              >
                <option value="">— Chọn người ký —</option>
                {DANH_BA_NGUOI_KY.map((name) => (
                  <option key={name} value={name.split(' — ')[0]}>{name}</option>
                ))}
              </select>
            </div>

            <div className="form-group full">
              <label className="form-label">
                <span>Tên loại và trích yếu nội dung VB <span className="req">*</span></span>
                <span className="form-hint tabular">{trichYeu.length}/500 ký tự</span>
              </label>
              <textarea
                className="textarea"
                maxLength={500}
                value={trichYeu}
                onChange={(e) => setTrichYeu(e.target.value)}
                placeholder="Ví dụ: V/v đề nghị báo giá thiết bị dây chuyền đóng gói..."
                required
              />
            </div>

            <div className="form-group full">
              <label className="form-label">
                <span>Nơi nhận VB</span>
              </label>
              <input
                className="input"
                value={noiNhan}
                onChange={(e) => setNoiNhan(e.target.value)}
                placeholder="VD: Sở Y tế Hà Nội, Cục Quản lý Dược..."
              />
            </div>

            <div className="form-group">
              <label className="form-label">Ngày tạo (tự động hiển thị)</label>
              <input
                className="input tabular"
                value={`${formatDateVN(config.ngay_he_thong)} (hệ thống)`}
                disabled
              />
            </div>

            <div className="form-group">
              <label className="form-label">Người tạo (tự động hiển thị)</label>
              <input
                className="input"
                value={`${currentUser?.ho_ten || ''} — ${currentUser?.phong_ban || ''}`}
                disabled
              />
            </div>

            <div className="form-group full">
              <label className="form-label">Tải bản scan lên (có thể bổ sung sau khi ký, đóng dấu)</label>
              <FilePicker files={files} onChange={setFiles} hint="Tên file tự đặt theo quy tắc YYYY.MM.DD_SoKyHieu_TrichYeuVB.pdf" />
            </div>

            <div className="form-group full">
              <label className="form-label">Ghi chú</label>
              <input
                className="input"
                value={ghiChu}
                onChange={(e) => setGhiChu(e.target.value)}
                placeholder="Ghi chú thêm (nếu có)..."
              />
            </div>

            <div className="form-group full">
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 13.5, fontWeight: 500 }}>
                <input type="checkbox" checked={laMat} onChange={(e) => setLaMat(e.target.checked)} />
                <IconLock size={15} />
                Văn bản mật (giới hạn quyền xem)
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
              marginTop: 20,
              paddingTop: 16,
              borderTop: '1px solid var(--border)',
              display: 'flex',
              justifyContent: 'flex-end',
              gap: 10,
            }}
          >
            <button type="button" className="btn btn-ghost" onClick={handleReset}>
              Nhập lại
            </button>
            <button type="submit" className="btn btn-primary" disabled={pickedMode === 'NONE'}>
              <IconSend size={16} />
              Xác nhận lấy số ({soHienThi})
            </button>
          </div>
        </form>
      </div>

      {/* Bảng danh sách số dạng Excel theo ngày & Xuất Sổ Công văn đi / Quyết định */}
      <div className="card">
        <div className="card-header" style={{ flexWrap: 'wrap', gap: 10 }}>
          <h3 className="card-title">
            Danh sách số: {selectedBook?.ten}
            <span className="badge badge-slate">{excelRows.length} dòng</span>
          </h3>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ position: 'relative' }}>
              <span style={{ position: 'absolute', left: 9, top: 9, color: 'var(--text-muted)' }}>
                <IconSearch size={14} />
              </span>
              <input
                className="input"
                style={{ paddingLeft: 28, width: 210, height: 34, fontSize: 12.5 }}
                placeholder="Tìm số, ký hiệu, trích yếu..."
                value={listSearch}
                onChange={(e) => setListSearch(e.target.value)}
              />
            </div>
            <input
              type="date"
              className="input"
              style={{ width: 138, height: 34, fontSize: 12.5 }}
              value={exportFromDate}
              onChange={(e) => setExportFromDate(e.target.value)}
              title="Từ ngày"
            />
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>→</span>
            <input
              type="date"
              className="input"
              style={{ width: 138, height: 34, fontSize: 12.5 }}
              value={exportToDate}
              onChange={(e) => setExportToDate(e.target.value)}
              title="Đến ngày"
            />
            {canManageBlanks() && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setManualError('');
                  setShowManualModal(true);
                }}
              >
                <IconBookmark size={14} /> Thêm số trống
              </button>
            )}
            <button type="button" className="btn btn-emerald btn-sm" onClick={handleExportBookByDate}>
              <IconDownload size={14} /> Tải sổ theo ngày (Excel)
            </button>
          </div>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Số VB</th>
                <th>Ký hiệu VB</th>
                <th>Ngày tháng VB</th>
                <th>Loại & Trích yếu nội dung</th>
                <th>Người ký / Nơi nhận</th>
                <th>Trạng thái</th>
                <th>Bản scan</th>
                <th style={{ textAlign: 'right' }}>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {excelRows.length === 0 && (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', padding: 28, color: 'var(--text-muted)' }}>
                    Không có dữ liệu phù hợp trong khoảng lọc.
                  </td>
                </tr>
              )}
              {excelRows.map((row) => {
                if (row.kind === 'SUNDAY') {
                  return (
                    <tr key={`sun:${row.date}`} style={{ background: '#fefce8' }}>
                      <td className="tabular" style={{ color: 'var(--text-muted)' }}>—</td>
                      <td>
                        <span className="badge badge-slate">Chủ nhật</span>
                      </td>
                      <td className="tabular" style={{ color: 'var(--text-muted)' }}>
                        {formatDateVN(row.date)}
                      </td>
                      <td style={{ color: 'var(--text-muted)', fontStyle: 'italic' }}>
                        Chủ nhật — không tự động cách thêm số trống
                      </td>
                      <td>—</td>
                      <td><span className="badge badge-slate">Chủ nhật</span></td>
                      <td>—</td>
                      <td style={{ textAlign: 'right' }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => {
                            setNgayVb(row.date);
                            setChoice('AUTO');
                            setKyOverride(null);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                        >
                          Lấy số ngày này
                        </button>
                      </td>
                    </tr>
                  );
                }
                if (row.kind === 'BLANK') {
                  const rowKey = `blank:${row.blankId}`;
                  const canEditRowDate = canManageBlanks() || canUseBlankNumbers();
                  const bounds = selectedBook
                    ? getAdjacentDateBounds(selectedBook.id, row.so, '', row.blankId)
                    : { minDate: null, maxDate: null };
                  const isEditingThis = editingDateKey === rowKey;
                  const isSunBlank = isSunday(row.date);
                  return (
                    <tr key={row.blankId} style={{ background: isSunBlank ? '#fefce8' : '#f8fafc' }}>
                      <td className="tabular">
                        <strong style={{ color: '#2563eb' }}>{padNumber(row.so)}/{selectedBook?.nam}</strong>
                      </td>
                      <td>
                        <span className="badge badge-blue">
                          {isSunBlank
                            ? 'Chủ nhật (1 số)'
                            : `Số trống ${row.nguon === 'THU_CONG' ? '(chủ động)' : '(cách ngày)'}`}
                        </span>
                      </td>
                      <td className="tabular">
                        {isEditingThis ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                              <input
                                type="date"
                                className="input tabular"
                                style={{ width: 132, height: 28, fontSize: 12, padding: '0 6px' }}
                                value={editingDateValue}
                                min={bounds.minDate || undefined}
                                max={bounds.maxDate || undefined}
                                onChange={(e) => setEditingDateValue(e.target.value)}
                              />
                              <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                style={{ padding: '3px 6px' }}
                                title="Lưu ngày"
                                onClick={() => {
                                  const r = updateBlankDate(row.blankId, editingDateValue);
                                  if (!r.ok) addToast(r.error || 'Không thể sửa ngày.', 'error');
                                  else setEditingDateKey(null);
                                }}
                              >
                                <IconCheck size={12} />
                              </button>
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                style={{ padding: '3px 6px' }}
                                title="Hủy"
                                onClick={() => setEditingDateKey(null)}
                              >
                                <IconX size={12} />
                              </button>
                            </div>
                            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                              Cho phép: {bounds.minDate ? formatDateVN(bounds.minDate) : '…'} → {bounds.maxDate ? formatDateVN(bounds.maxDate) : '…'}
                            </span>
                          </div>
                        ) : (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            {formatDateVN(row.date)}
                            {canEditRowDate && (
                              <button
                                type="button"
                                className="icon-btn"
                                style={{ padding: 2 }}
                                title={`Sửa ngày (trong khoảng ${bounds.minDate ? formatDateVN(bounds.minDate) : '…'} → ${bounds.maxDate ? formatDateVN(bounds.maxDate) : '…'})`}
                                onClick={() => {
                                  setEditingDateKey(rowKey);
                                  setEditingDateValue(row.date);
                                }}
                              >
                                <IconEdit size={12} />
                              </button>
                            )}
                          </span>
                        )}
                      </td>
                      <td style={{ color: 'var(--text-muted)', fontStyle: 'italic' }}>
                        {row.lyDo ? `Lý do giữ số: ${row.lyDo}` : '— Chưa sử dụng —'}
                      </td>
                      <td>—</td>
                      <td><span className="badge badge-slate">Trống</span></td>
                      <td>—</td>
                      <td style={{ textAlign: 'right' }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => {
                            setNgayVb(row.date);
                            setChoice(row.blankId);
                            setKyOverride(null);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                        >
                          Chọn số này
                        </button>
                      </td>
                    </tr>
                  );
                }
                const { doc } = row;
                const file = latestFile(doc.id);
                return (
                  <tr key={doc.id}>
                    <td className="tabular">
                      <strong>{padNumber(doc.so, doc.hau_to)}/{selectedBook?.nam}</strong>
                    </td>
                    <td className="tabular">{doc.ky_hieu}</td>
                    <td className="tabular">
                      <span
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                        title="Số đã cấp — ngày đã khóa, không thể chỉnh sửa"
                      >
                        {formatDateVN(doc.ngay_vb)}
                        <span style={{ color: 'var(--text-muted)', display: 'inline-flex' }}>
                          <IconLock size={12} />
                        </span>
                      </span>
                    </td>
                    <td style={{ maxWidth: 300 }}>
                      <span className="badge badge-slate" style={{ marginRight: 6 }}>{doc.loai_vb_ten}</span>
                      {doc.trich_yeu}
                    </td>
                    <td style={{ fontSize: 12.5 }}>
                      <div>{doc.nguoi_ky}</div>
                      <div style={{ color: 'var(--text-muted)' }}>{doc.noi_nhan.join(', ')}</div>
                    </td>
                    <td><StatusBadge status={doc.trang_thai} /></td>
                    <td>
                      {file ? (
                        <span className="badge badge-emerald">Có file</span>
                      ) : (
                        <span className="badge badge-amber">Chờ scan</span>
                      )}
                    </td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => onOpenDoc(doc.id)}>
                        <IconEye size={13} /> Chi tiết
                      </button>
                      {file && (
                        <button type="button" className="btn btn-ghost btn-sm" onClick={async () => { if (!(await downloadStored(file))) addToast('Dữ liệu mẫu, không có file thật để tải.', 'warning'); }}>
                          <IconDownload size={13} /> Tải
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal thêm số trống thủ công */}
      {showManualModal && (
        <div className="overlay" onClick={() => setShowManualModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <strong>Thêm số trống thủ công — {selectedBook?.ten}</strong>
            </div>
            <div className="modal-body">
              {manualError && <div className="alert alert-danger" style={{ marginBottom: 12 }}>{manualError}</div>}
              <div className="form-group">
                <label className="form-label">Số lượng số trống muốn thêm (1 – 50)</label>
                <input
                  className="input tabular"
                  type="number"
                  min={1}
                  max={50}
                  value={manualCount}
                  onChange={(e) => setManualCount(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Lý do giữ số trống <span className="req">*</span></label>
                <textarea
                  className="textarea"
                  value={manualReason}
                  onChange={(e) => setManualReason(e.target.value)}
                  placeholder="VD: Giữ số trống cho đợt ban hành quyết định..."
                />
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-ghost" onClick={() => setShowManualModal(false)}>Hủy</button>
              <button type="button" className="btn btn-primary" onClick={handleManualBlanksSubmit}>
                Xác nhận thêm {manualCount} số
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal thêm loại văn bản (phân quyền Văn thư / Admin) */}
      {showAddTypeModal && (
        <div className="overlay" onClick={() => setShowAddTypeModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <strong>Thêm loại văn bản đi mới</strong>
            </div>
            <div className="modal-body">
              <div className="form-group">
                <label className="form-label">Tên loại văn bản <span className="req">*</span></label>
                <input
                  className="input"
                  value={newTypeName}
                  onChange={(e) => setNewTypeName(e.target.value)}
                  placeholder="VD: Chỉ thị, Quy chế, Biên bản..."
                />
              </div>
              <div className="form-group">
                <label className="form-label">Ký hiệu viết tắt <span className="req">*</span></label>
                <input
                  className="input"
                  value={newTypeCode}
                  onChange={(e) => setNewTypeCode(e.target.value)}
                  placeholder="VD: CT, QC, BB..."
                />
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-ghost" onClick={() => setShowAddTypeModal(false)}>Hủy</button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={!newTypeName.trim() || !newTypeCode.trim()}
                onClick={handleAddDocType}
              >
                Thêm loại VB
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
