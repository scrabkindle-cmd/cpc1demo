import React, { useMemo, useState } from 'react';
import { useApp } from '../store/AppContext';
import { formatDateVN, padNumber } from '../utils/vietnamese';
import { IconPlus } from './Icons';
import type { SoVanBan } from '../types';

export const BooksPage: React.FC = () => {
  const {
    soVbs,
    vanBans,
    soTrongs,
    loaiVbs,
    config,
    saveBook,
    deleteBook,
    toggleBookStatus,
    setBookStartNumber,
    addToast,
  } = useApp();

  const currentYear = Number(config.ngay_he_thong.slice(0, 4));
  const [edit, setEdit] = useState<Partial<SoVanBan> | null>(null);
  const [startMap, setStartMap] = useState<Record<string, string>>({});

  // Ưu tiên hiển thị các sổ của năm mới lên đầu
  const sortedBooks = useMemo(
    () =>
      [...soVbs].sort((a, b) => {
        if (b.nam !== a.nam) return b.nam - a.nam;
        if (a.huong !== b.huong) return a.huong === 'DI' ? -1 : 1;
        return a.ten.localeCompare(b.ten, 'vi');
      }),
    [soVbs]
  );

  const openNewBookModal = () => {
    const nam = currentYear + 1;
    const defaultLoai = loaiVbs.find((l) => l.id === 'loai_cv') || loaiVbs[0];
    setEdit({
      ten: '',
      nam,
      huong: 'DI',
      mau_ky_hieu: '{so}/{nam}/{ky_hieu}-{ma_cong_ty}',
      so_luong_so_trong: defaultLoai?.id === 'loai_cv' ? 5 : 3,
      loai_id: defaultLoai?.id ?? null,
      ngay_bat_dau: `${nam}-01-01`,
      ngay_ket_thuc: `${nam}-12-31`,
    });
  };

  const handleYearChange = (newNam: number) => {
    if (!edit) return;
    const valid = Number.isInteger(newNam) && newNam >= 2000 && newNam <= 2100;
    setEdit({
      ...edit,
      nam: newNam,
      ...(valid
        ? {
            ngay_bat_dau: `${newNam}-01-01`,
            ngay_ket_thuc: `${newNam}-12-31`,
          }
        : {}),
    });
  };

  return (
    <div className="card">
      <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h2 className="card-title">Sổ văn bản</h2>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
            Các sổ của năm mới ưu tiên hiển thị lên đầu; sổ năm mới bắt đầu từ số <strong>01</strong> từ ngày <strong>01/01</strong>.
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-primary" onClick={openNewBookModal}>
            <IconPlus size={14} /> Thêm sổ mới
          </button>
        </div>
      </div>

      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Tên sổ</th>
              <th>Năm</th>
              <th>Hướng</th>
              <th>Ngày bắt đầu</th>
              <th>Ngày kết thúc</th>
              <th>Số tiếp theo</th>
              <th>Số trống/ngày</th>
              <th>Trạng thái</th>
              <th>Đặt số bắt đầu</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {sortedBooks.map((s) => {
              const startDate = s.ngay_bat_dau || `${s.nam}-01-01`;
              const endDate = s.ngay_ket_thuc || `${s.nam}-12-31`;
              const canDelete =
                s.so_hien_tai === 0 &&
                !vanBans.some((v) => v.so_vb_id === s.id) &&
                !soTrongs.some((st) => st.so_vb_id === s.id);
              return (
                <tr key={s.id}>
                  <td>
                    <strong>{s.ten}</strong>
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                      <code>{s.mau_ky_hieu}</code>
                    </div>
                  </td>
                  <td className="tabular"><strong>{s.nam}</strong></td>
                  <td>
                    <span className={`badge ${s.huong === 'DI' ? 'badge-blue' : 'badge-emerald'}`}>
                      {s.huong === 'DI' ? 'VB đi' : 'VB đến'}
                    </span>
                  </td>
                  <td className="tabular">{formatDateVN(startDate)}</td>
                  <td className="tabular">{formatDateVN(endDate)}</td>
                  <td className="tabular">
                    <strong>{padNumber(s.so_hien_tai + 1)}/{s.nam}</strong>
                  </td>
                  <td className="tabular">{s.huong === 'DI' ? `${s.so_luong_so_trong} số` : '—'}</td>
                  <td>
                    {s.trang_thai === 'DANG_DUNG' ? (
                      <span className="badge badge-emerald">Đang dùng</span>
                    ) : s.trang_thai === 'DA_KHOA' ? (
                      <span className="badge badge-rose">Đã khóa</span>
                    ) : (
                      <span className="badge badge-slate">Ngừng dùng</span>
                    )}
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <input
                      className="input tabular"
                      style={{ width: 68, display: 'inline-block', marginRight: 4 }}
                      type="number"
                      min={1}
                      placeholder="01"
                      value={startMap[s.id] || ''}
                      onChange={(e) => setStartMap({ ...startMap, [s.id]: e.target.value })}
                    />
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      disabled={!startMap[s.id]}
                      onClick={() => {
                        setBookStartNumber(s.id, Number(startMap[s.id]));
                        setStartMap({ ...startMap, [s.id]: '' });
                      }}
                    >
                      Đặt
                    </button>
                  </td>
                  <td style={{ whiteSpace: 'nowrap', textAlign: 'right' }}>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEdit(s)}>
                      Sửa
                    </button>
                    {s.trang_thai === 'DANG_DUNG' ? (
                      <>
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => toggleBookStatus(s.id, 'NGUNG_DUNG')}>
                          Ngừng
                        </button>
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => toggleBookStatus(s.id, 'DA_KHOA')}>
                          Khóa sổ
                        </button>
                      </>
                    ) : s.trang_thai === 'NGUNG_DUNG' ? (
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => toggleBookStatus(s.id, 'DANG_DUNG')}>
                        Dùng lại
                      </button>
                    ) : null}
                    {canDelete && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        style={{ color: '#dc2626' }}
                        title="Xóa sổ chưa phát sinh số"
                        onClick={() => {
                          if (!window.confirm(`Xóa sổ "${s.ten}"?`)) return;
                          const r = deleteBook(s.id);
                          if (!r.ok) addToast(r.error || 'Không thể xóa sổ.', 'error');
                        }}
                      >
                        Xóa
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {edit && (
        <div className="overlay" onClick={() => setEdit(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <strong>{edit.id ? 'Cập nhật sổ văn bản' : 'Thêm sổ văn bản mới'}</strong>
            </div>
            <div className="modal-body">
              <div className="form-group">
                <label className="form-label">Tên sổ <span className="req">*</span></label>
                <input
                  className="input"
                  value={edit.ten || ''}
                  onChange={(e) => setEdit({ ...edit, ten: e.target.value })}
                  placeholder={`VD: Công văn đi ${edit.nam || currentYear + 1}`}
                />
              </div>
              <div className="form-grid">
                <div className="form-group">
                  <label className="form-label">Năm <span className="req">*</span></label>
                  <input
                    className="input tabular"
                    type="number"
                    value={edit.nam || ''}
                    onChange={(e) => handleYearChange(Number(e.target.value))}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Hướng</label>
                  <select
                    className="select"
                    value={edit.huong}
                    onChange={(e) => {
                      const huong = e.target.value as 'DI' | 'DEN';
                      setEdit({
                        ...edit,
                        huong,
                        so_luong_so_trong:
                          huong === 'DEN'
                            ? 0
                            : edit.loai_id === 'loai_hdqt'
                              ? 1
                              : edit.loai_id === 'loai_cv'
                                ? 5
                                : 3,
                        mau_ky_hieu: huong === 'DEN' ? 'Số đến: {so}' : '{so}/{nam}/{ky_hieu}-{ma_cong_ty}',
                      });
                    }}
                  >
                    <option value="DI">Văn bản đi</option>
                    <option value="DEN">Văn bản đến</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Ngày bắt đầu <span className="req">*</span></label>
                  <input
                    className="input tabular"
                    type="date"
                    value={edit.ngay_bat_dau || (edit.nam ? `${edit.nam}-01-01` : '')}
                    onChange={(e) => setEdit({ ...edit, ngay_bat_dau: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Ngày kết thúc <span className="req">*</span></label>
                  <input
                    className="input tabular"
                    type="date"
                    value={edit.ngay_ket_thuc || (edit.nam ? `${edit.nam}-12-31` : '')}
                    onChange={(e) => setEdit({ ...edit, ngay_ket_thuc: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Loại văn bản</label>
                  <select
                    className="select"
                    value={edit.loai_id || ''}
                    onChange={(e) => {
                      const loaiId = e.target.value || null;
                      setEdit({
                        ...edit,
                        loai_id: loaiId,
                        ...(edit.huong === 'DI' && !edit.id
                          ? { so_luong_so_trong: loaiId === 'loai_hdqt' ? 1 : loaiId === 'loai_cv' ? 5 : 3 }
                          : {}),
                      });
                    }}
                  >
                    <option value="">(Theo nơi gửi)</option>
                    {loaiVbs.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.ten}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Số trống mỗi ngày</label>
                  <input
                    className="input tabular"
                    type="number"
                    min={0}
                    value={edit.so_luong_so_trong ?? 0}
                    onChange={(e) => setEdit({ ...edit, so_luong_so_trong: Number(e.target.value) })}
                  />
                  <div className="form-hint">Công văn đi: 5 số · Quyết định: 3 số · Cổ đông-HĐQT: 1 số</div>
                </div>
              </div>
              <div className="form-group">
                <label className="form-label">Mẫu số, ký hiệu</label>
                <input
                  className="input"
                  value={edit.mau_ky_hieu || ''}
                  onChange={(e) => setEdit({ ...edit, mau_ky_hieu: e.target.value })}
                />
                <div className="form-hint">
                  Biến: {'{so}'} {'{nam}'} {'{ky_hieu}'} {'{ma_cong_ty}'}. Sổ mới bắt đầu tự động từ số 01.
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-ghost" onClick={() => setEdit(null)}>
                Đóng
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={!edit.ten?.trim() || !edit.nam}
                onClick={() => {
                  const nam = Number(edit.nam);
                  saveBook({
                    so_hien_tai: 0,
                    ngay_cap_gan_nhat: null,
                    trang_thai: 'DANG_DUNG',
                    ngay_bat_dau: edit.ngay_bat_dau || `${nam}-01-01`,
                    ngay_ket_thuc: edit.ngay_ket_thuc || `${nam}-12-31`,
                    ...edit,
                    ten: edit.ten!.trim(),
                    nam,
                    huong: edit.huong || 'DI',
                  });
                  setEdit(null);
                }}
              >
                Lưu sổ
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
