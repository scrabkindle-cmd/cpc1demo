import React, { useState } from 'react';
import { useApp } from '../store/AppContext';
import type { ActiveTab } from '../types';
import { formatDateVN, formatDateTimeVN } from '../utils/vietnamese';
import {
  IconBell,
  IconBookmark,
  IconCalendar,
  IconFileText,
  IconHome,
  IconInbox,
  IconLogOut,
  IconRefresh,
  IconSend,
  IconSettings,
  IconShield,
} from './Icons';
import { ROLE_LABELS, RoleBadge } from './StatusBadge';

interface LayoutProps {
  activeTab: ActiveTab;
  onNavigate: (tab: ActiveTab) => void;
  onOpenDoc: (docId: string) => void;
  onOpenHoSo: (hoSoId: string) => void;
  children: React.ReactNode;
}

const TAB_TITLES: Record<ActiveTab, string> = {
  dashboard: 'Tổng quan & Việc cần làm',
  'issue-outgoing': 'Lấy số văn bản đi',
  'issue-incoming': 'Vào sổ văn bản đến',
  documents: 'Lưu và tra cứu văn bản nội bộ',
  'original-records': 'Theo dõi bản lưu hồ sơ gốc',
  books: 'Quản lý sổ văn bản',
  'blank-numbers': 'Số trống & số phụ',
  admin: 'Quản trị hệ thống Văn thư',
};

export const Layout: React.FC<LayoutProps> = ({
  activeTab,
  onNavigate,
  onOpenDoc,
  onOpenHoSo,
  children,
}) => {
  const {
    currentUser,
    users,
    config,
    notifications,
    soTrongs,
    phieuMuonTras,
    quickLogin,
    logout,
    canRegisterIncoming,
    canUseBlankNumbers,
    canManageBlanks,
    canManageBooks,
    isAdmin,
    markNotificationRead,
    markAllNotificationsRead,
    resetDemoData,
  } = useApp();

  const [showNotif, setShowNotif] = useState(false);

  if (!currentUser) return null;

  const myNotifs = notifications.filter(
    (n) =>
      n.nguoi_nhan_ids.length === 0 ||
      n.nguoi_nhan_ids.includes(currentUser.id) ||
      (n.phong_ban_nhan && n.phong_ban_nhan.includes(currentUser.phong_ban))
  );
  const unreadCount = myNotifs.filter((n) => !n.da_doc_boi.includes(currentUser.id)).length;
  const quaHan = phieuMuonTras.filter((p) => p.trang_thai === 'DANG_MUON' && p.han_tra < config.ngay_he_thong).length;
  const availableBlanks = soTrongs.filter((s) => s.trang_thai === 'TRONG').length;

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <div className="brand-logo">CPC</div>
          <div>
            <div className="brand-title">CPC1HN Văn thư</div>
            <div className="brand-sub">Cấp số & Lưu trữ nội bộ</div>
          </div>
        </div>

        <nav className="sidebar-nav">
          <div className="nav-section-label">Tổng quan</div>
          <button
            className={`nav-item ${activeTab === 'dashboard' ? 'active' : ''}`}
            onClick={() => onNavigate('dashboard')}
          >
            <IconHome size={18} />
            Trang chủ
          </button>

          <div className="nav-section-label">Quản lý văn bản</div>

          {(currentUser.vai_tro === 'NHAN_VIEN' || currentUser.vai_tro === 'VAN_THU') && (
            <button
              className={`nav-item ${activeTab === 'issue-outgoing' ? 'active' : ''}`}
              onClick={() => onNavigate('issue-outgoing')}
            >
              <IconSend size={18} />
              1. Lấy số văn bản đi
            </button>
          )}

          {canRegisterIncoming() && (
            <button
              className={`nav-item ${activeTab === 'issue-incoming' ? 'active' : ''}`}
              onClick={() => onNavigate('issue-incoming')}
            >
              <IconInbox size={18} />
              2. Vào sổ văn bản đến
            </button>
          )}

          <button
            className={`nav-item ${activeTab === 'documents' ? 'active' : ''}`}
            onClick={() => onNavigate('documents')}
          >
            <IconFileText size={18} />
            3. Tra cứu văn bản nội bộ
          </button>

          <button
            className={`nav-item ${activeTab === 'original-records' ? 'active' : ''}`}
            onClick={() => onNavigate('original-records')}
          >
            <IconShield size={18} />
            4. Hồ sơ gốc
            {quaHan > 0 && <span className="nav-badge" title="Hồ sơ quá hạn trả">{quaHan}</span>}
          </button>

          <div className="nav-section-label">Điều hành & Cấu hình</div>

          {canManageBooks() && (
            <button
              className={`nav-item ${activeTab === 'books' ? 'active' : ''}`}
              onClick={() => onNavigate('books')}
            >
              <IconCalendar size={18} />
              Sổ văn bản
            </button>
          )}

          {(canUseBlankNumbers() || canManageBlanks() || currentUser.vai_tro === 'LANH_DAO') && (
            <button
              className={`nav-item ${activeTab === 'blank-numbers' ? 'active' : ''}`}
              onClick={() => onNavigate('blank-numbers')}
            >
              <IconBookmark size={18} />
              Quản lý số trống
              <span className="nav-badge info">{availableBlanks}</span>
            </button>
          )}

          {isAdmin() && (
            <button
              className={`nav-item ${activeTab === 'admin' ? 'active' : ''}`}
              onClick={() => onNavigate('admin')}
            >
              <IconSettings size={18} />
              Quản trị hệ thống
            </button>
          )}
        </nav>

        <div className="sidebar-footer">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
            <div>
              <div style={{ color: 'var(--text-primary)', fontWeight: 600, fontSize: 13 }}>{currentUser.ho_ten}</div>
              <div style={{ color: 'var(--text-muted)', fontSize: 11.5 }}>{currentUser.phong_ban}</div>
            </div>
            <RoleBadge role={currentUser.vai_tro} />
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              className="btn btn-sm btn-secondary"
              style={{ flex: 1, fontSize: 12 }}
              onClick={resetDemoData}
              title="Khôi phục dữ liệu mẫu"
            >
              <IconRefresh size={13} /> Reset mẫu
            </button>
            <button
              className="btn btn-sm btn-secondary"
              style={{ color: '#ff4d4f', fontSize: 12 }}
              onClick={logout}
              title="Đăng xuất"
            >
              <IconLogOut size={13} /> Thoát
            </button>
          </div>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <h1 className="topbar-title">{TAB_TITLES[activeTab]}</h1>
          </div>

          <div className="topbar-right">
            <div className="server-date-pill tabular" title="Ngày theo giờ Việt Nam">
              <IconCalendar size={14} />
              {config.gia_lap_ngay ? 'Giả lập:' : 'Hôm nay:'} <strong>{formatDateVN(config.ngay_he_thong)}</strong>
            </div>

            <div className="role-switcher" title="Chuyển nhanh vai trò để trải nghiệm phân quyền">
              <span>Vai trò demo:</span>
              <select
                value={currentUser.id}
                onChange={(e) => quickLogin(e.target.value)}
              >
                {users
                  .filter((u) => u.dang_hoat_dong)
                  .map((u) => (
                    <option key={u.id} value={u.id}>
                      {ROLE_LABELS[u.vai_tro]} ({u.ho_ten})
                    </option>
                  ))}
              </select>
            </div>

            <div style={{ position: 'relative' }}>
              <button
                className="icon-btn"
                onClick={() => setShowNotif((v) => !v)}
                title="Thông báo"
              >
                <IconBell size={18} />
                {unreadCount > 0 && (
                  <span
                    style={{
                      position: 'absolute',
                      top: -4,
                      right: -4,
                      minWidth: 18,
                      height: 18,
                      borderRadius: 999,
                      background: '#e11d48',
                      color: '#fff',
                      fontSize: 10.5,
                      fontWeight: 700,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      padding: '0 4px',
                    }}
                  >
                    {unreadCount}
                  </span>
                )}
              </button>

              {showNotif && (
                <div className="popover">
                  <div
                    style={{
                      padding: '12px 16px',
                      borderBottom: '1px solid var(--border)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <strong style={{ fontSize: 13.5 }}>Thông báo ({myNotifs.length})</strong>
                    {unreadCount > 0 && (
                      <button
                        className="btn btn-ghost btn-sm"
                        style={{ padding: '2px 8px', fontSize: 12 }}
                        onClick={markAllNotificationsRead}
                      >
                        Đánh dấu đã đọc
                      </button>
                    )}
                  </div>
                  <div style={{ overflowY: 'auto', maxHeight: 380 }}>
                    {myNotifs.length === 0 ? (
                      <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-muted)' }}>
                        Không có thông báo mới.
                      </div>
                    ) : (
                      myNotifs.map((n) => {
                        const isUnread = !n.da_doc_boi.includes(currentUser.id);
                        return (
                          <div
                            key={n.id}
                            onClick={() => {
                              markNotificationRead(n.id);
                              if (n.van_ban_id) {
                                onOpenDoc(n.van_ban_id);
                                setShowNotif(false);
                              } else if (n.ho_so_id) {
                                onOpenHoSo(n.ho_so_id);
                                setShowNotif(false);
                              }
                            }}
                            style={{
                              padding: '12px 16px',
                              borderBottom: '1px solid var(--border)',
                              background: isUnread ? '#f0f7ff' : '#fff',
                              cursor: 'pointer',
                            }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                              <strong style={{ fontSize: 13, color: 'var(--text-primary)' }}>
                                {n.tieu_de}
                              </strong>
                              {isUnread && (
                                <span
                                  style={{
                                    width: 8,
                                    height: 8,
                                    borderRadius: 999,
                                    background: '#2563eb',
                                    marginTop: 5,
                                    flexShrink: 0,
                                  }}
                                />
                              )}
                            </div>
                            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 3 }}>
                              {n.noi_dung}
                            </div>
                            <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 5 }}>
                              {formatDateTimeVN(n.thoi_gian)}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="page-content">{children}</main>
      </div>
    </div>
  );
};
