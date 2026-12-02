import { useCallback, useEffect, useState } from 'react';
import { AuthGate } from './components/AuthGate';
import { ClassChatView } from './components/ClassChatView';
import { ClassGuideView } from './components/ClassGuideView';
import { ClassNetworkView } from './components/ClassNetworkView';
import { ClassPulseView } from './components/ClassPulseView';
import { ComposeView } from './components/ComposeView';
import { CounselBoard } from './components/CounselBoard';
import { NoteCounselView } from './components/NoteCounselView';
import { SupabaseSqlView } from './components/SupabaseSqlView';
import { TopBar } from './components/TopBar';
import {
  fetchClassNotice,
  fetchCounsels,
  getAuthStatus,
  logoutSession,
} from './lib/apiClient';
import { isSupabaseConfigured } from './lib/supabaseClient';
import type {
  ActiveView,
  AuthStatusInfo,
  ClassNotice,
  CounselPost,
  SessionUser,
} from './types/counsel';

export default function App() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [activeView, setActiveView] = useState<ActiveView>('board');
  const [composeDefaultPrivate, setComposeDefaultPrivate] = useState(false);
  const [authStatus, setAuthStatus] = useState<AuthStatusInfo>({
    backend: isSupabaseConfigured ? 'supabase' : 'server',
    needsSetup: false,
    envManaged: false,
    supabaseConfigured: isSupabaseConfigured,
  });
  const [statusLoading, setStatusLoading] = useState(true);
  const [posts, setPosts] = useState<CounselPost[]>([]);
  const [notice, setNotice] = useState<ClassNotice | null>(null);
  const [postsLoading, setPostsLoading] = useState(false);
  const [postsError, setPostsError] = useState<string | null>(null);

  const loadAuthStatus = useCallback(async () => {
    setStatusLoading(true);
    try {
      const info = await getAuthStatus();
      setAuthStatus(info);
    } catch {
      // Keep default status if check fails briefly
    } finally {
      setStatusLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAuthStatus();
  }, [loadAuthStatus]);

  const refreshBoardData = useCallback(async (currentUser: SessionUser) => {
    setPostsLoading(true);
    setPostsError(null);
    try {
      const [list, currentNotice] = await Promise.all([
        fetchCounsels(currentUser),
        fetchClassNotice(currentUser),
      ]);
      setPosts(list);
      setNotice(currentNotice);
    } catch (err) {
      setPostsError(
        err instanceof Error ? err.message : '고민 목록을 불러오지 못했습니다.'
      );
    } finally {
      setPostsLoading(false);
    }
  }, []);

  const handleAuthenticated = (session: SessionUser) => {
    setUser(session);
    if (
      activeView !== 'chat' &&
      activeView !== 'pulse' &&
      activeView !== 'note-counsel' &&
      activeView !== 'network' &&
      activeView !== 'compose'
    ) {
      setActiveView('board');
    } else if (activeView === 'network' && session.role !== 'teacher') {
      setActiveView('note-counsel');
    }
    void refreshBoardData(session);
  };

  const handleLogout = async () => {
    await logoutSession(user);
    setUser(null);
    setPosts([]);
    setNotice(null);
    setActiveView('board');
  };

  const handleNavigate = (view: ActiveView) => {
    if (
      !user &&
      (view === 'compose' ||
        view === 'chat' ||
        view === 'pulse' ||
        view === 'note-counsel' ||
        view === 'network')
    ) {
      setActiveView('board');
      return;
    }
    if (view === 'network' && user?.role !== 'teacher') {
      setActiveView('note-counsel');
      return;
    }
    if (view !== 'compose') {
      setComposeDefaultPrivate(false);
    }
    setActiveView(view);
  };

  const handlePostCreated = (created: CounselPost) => {
    setPosts((prev) => [created, ...prev]);
    setComposeDefaultPrivate(false);
    setActiveView('board');
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F6] text-stone-900">
      <TopBar
        user={user}
        activeView={activeView}
        onNavigate={handleNavigate}
        onLogout={() => void handleLogout()}
      />

      <main className="flex-1">
        {activeView === 'sql' ? (
          <SupabaseSqlView supabaseConfigured={authStatus.supabaseConfigured} />
        ) : activeView === 'guide' ? (
          <ClassGuideView user={user} authStatus={authStatus} />
        ) : !user ? (
          statusLoading ? (
            <div className="mx-auto max-w-5xl px-4 py-16 text-center text-sm text-stone-500">
              상담소 연결 상태를 확인하고 있습니다...
            </div>
          ) : (
            <AuthGate
              authStatus={authStatus}
              onAuthenticated={handleAuthenticated}
              onSetupComplete={loadAuthStatus}
              onOpenSql={() => setActiveView('sql')}
            />
          )
        ) : activeView === 'chat' ? (
          <ClassChatView
            user={user}
            notice={notice}
            onNoticeChange={setNotice}
          />
        ) : activeView === 'pulse' ? (
          <ClassPulseView
            user={user}
            onOpenPrivateCounsel={() => {
              setComposeDefaultPrivate(true);
              setActiveView('compose');
            }}
          />
        ) : activeView === 'note-counsel' ? (
          <NoteCounselView user={user} />
        ) : activeView === 'network' ? (
          user.role === 'teacher' ? (
            <ClassNetworkView user={user} />
          ) : (
            <NoteCounselView user={user} />
          )
        ) : activeView === 'compose' ? (
          <ComposeView
            user={user}
            defaultPrivate={composeDefaultPrivate}
            onCreated={handlePostCreated}
            onCancel={() => {
              setComposeDefaultPrivate(false);
              setActiveView('board');
            }}
          />
        ) : (
          <CounselBoard
            user={user}
            posts={posts}
            notice={notice}
            loading={postsLoading}
            error={postsError}
            onRefresh={() => refreshBoardData(user)}
            onOpenCompose={() => {
              setComposeDefaultPrivate(false);
              setActiveView('compose');
            }}
            onPostsChange={setPosts}
            onNoticeChange={setNotice}
          />
        )}
      </main>

      <footer className="border-t border-stone-200 bg-white py-6">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 text-xs text-stone-500 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span>Mind-LINK-App · 중학교 우리반 30명(남 13 · 여 17) 마음 상담소</span>
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => setActiveView('guide')}
              className="hover:text-orange-700 cursor-pointer"
            >
              우리반 안내
            </button>
            <button
              type="button"
              onClick={() => setActiveView('sql')}
              className="hover:text-orange-700 cursor-pointer"
            >
              Supabase SQL 스크립트
            </button>
            <span className="text-stone-300" aria-hidden="true">·</span>
            <span className="font-semibold text-orange-700">made by 써비쌤</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
