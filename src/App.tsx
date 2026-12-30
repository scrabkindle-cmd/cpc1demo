import { useState } from 'react';
import './App.css';
import { AppProvider, useApp } from './store/AppContext';
import type { ActiveTab } from './types';
import { LoginScreen } from './components/LoginScreen';
import { Layout } from './components/Layout';
import { DashboardPage } from './components/DashboardPage';
import { IssueOutgoingPage } from './components/IssueOutgoingPage';
import { IssueIncomingPage } from './components/IssueIncomingPage';
import { DocumentsPage } from './components/DocumentsPage';
import { DocumentDetailDrawer } from './components/DocumentDetailDrawer';
import { BlankNumbersPage } from './components/BlankNumbersPage';
import { BooksPage } from './components/BooksPage';
import { OriginalRecordsPage, type HoSoTarget } from './components/OriginalRecordsPage';
import { AdminPage } from './components/AdminPage';

function Shell() {
  const { currentUser, toasts, dismissToast } = useApp();
  const [tab, setTab] = useState<ActiveTab>('dashboard');
  const [openDocId, setOpenDocId] = useState<string | null>(null);
  // Mở thẳng một hồ sơ gốc, hoặc nhập kho từ một văn bản đã có
  const [hoSoTarget, setHoSoTarget] = useState<HoSoTarget | null>(null);

  const toastBox = (
    <div className="toast-container">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.type}`} onClick={() => dismissToast(t.id)}>
          {t.text}
        </div>
      ))}
    </div>
  );

  if (!currentUser) {
    return (
      <>
        <LoginScreen />
        {toastBox}
      </>
    );
  }

  const props = { onNavigate: setTab, onOpenDoc: setOpenDocId };
  const openHoSo = (id: string) => {
    setOpenDocId(null);
    setHoSoTarget({ hoSoId: id });
    setTab('original-records');
  };
  const nhapHoSo = (docId: string) => {
    setOpenDocId(null);
    setHoSoTarget({ tuVanBanId: docId });
    setTab('original-records');
  };

  return (
    <>
      <Layout activeTab={tab} onNavigate={setTab} onOpenDoc={setOpenDocId} onOpenHoSo={openHoSo}>
        {tab === 'dashboard' && <DashboardPage {...props} onOpenHoSo={openHoSo} />}
        {tab === 'issue-outgoing' && <IssueOutgoingPage key={currentUser.id} {...props} />}
        {tab === 'issue-incoming' && <IssueIncomingPage key={currentUser.id} {...props} />}
        {tab === 'documents' && <DocumentsPage key={currentUser.id} onOpenDoc={setOpenDocId} />}
        {tab === 'original-records' && (
          <OriginalRecordsPage
            key={currentUser.id}
            target={hoSoTarget}
            onTargetChange={setHoSoTarget}
            onOpenDoc={setOpenDocId}
          />
        )}
        {tab === 'books' && <BooksPage />}
        {tab === 'blank-numbers' && <BlankNumbersPage key={currentUser.id} onOpenDoc={setOpenDocId} />}
        {tab === 'admin' && <AdminPage />}
      </Layout>
      {openDocId && (
        <DocumentDetailDrawer
          docId={openDocId}
          hideOriginalRecord={tab === 'issue-outgoing'}
          onClose={() => setOpenDocId(null)}
          onOpenHoSo={openHoSo}
          onNhapHoSo={nhapHoSo}
        />
      )}
      {toastBox}
    </>
  );
}

export default function App() {
  return (
    <AppProvider>
      <Shell />
    </AppProvider>
  );
}
