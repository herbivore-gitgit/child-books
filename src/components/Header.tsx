import {
  CalendarDays,
  LayoutGrid,
  Library,
  MessageCircleQuestion,
  MoreHorizontal,
  PencilLine,
  Sparkles,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { useState } from 'react';
import { Modal } from './Modal';

export type TabId = 'recommend' | 'shelf' | 'question' | 'daily' | 'categories' | 'children';

export const TABS: Array<{ id: TabId; label: string; icon: LucideIcon }> = [
  { id: 'recommend', label: '맞춤 추천', icon: Sparkles },
  { id: 'shelf', label: '추천 책장', icon: Library },
  { id: 'question', label: '아이의 질문', icon: MessageCircleQuestion },
  { id: 'daily', label: '일일 기록', icon: CalendarDays },
  { id: 'categories', label: '카테고리 서재', icon: LayoutGrid },
  { id: 'children', label: '아이 프로필', icon: Users },
];

const MOBILE_MAIN: TabId[] = ['recommend', 'shelf', 'daily', 'categories'];
const MOBILE_MORE: TabId[] = ['question', 'children'];

export function Header({ tab, onTab, onRecord }: { tab: TabId; onTab: (t: TabId) => void; onRecord: () => void }) {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-header/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4">
        <button
          type="button"
          onClick={() => onTab('daily')}
          className="font-editorial shrink-0 text-xl whitespace-nowrap text-ink"
        >
          아이의 책방
        </button>
        <nav aria-label="주요 메뉴" className="hidden flex-1 justify-center md:flex">
          <ul className="flex gap-1">
            {TABS.map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  onClick={() => onTab(t.id)}
                  aria-current={tab === t.id ? 'page' : undefined}
                  className={`relative flex h-16 shrink-0 items-center px-3 text-sm whitespace-nowrap transition-colors ${
                    tab === t.id ? 'text-amber-300' : 'text-body hover:text-ink'
                  }`}
                >
                  {t.label}
                  {tab === t.id && <span className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-amber-400" />}
                </button>
              </li>
            ))}
          </ul>
        </nav>
        <button type="button" onClick={onRecord} className="btn-primary ml-auto hidden md:ml-0 md:inline-flex">
          <PencilLine size={16} /> 책 기록하기
        </button>
      </div>
    </header>
  );
}

/** 모바일 하단 탭바 + 책 기록하기 플로팅 버튼 */
export function MobileNav({ tab, onTab, onRecord }: { tab: TabId; onTab: (t: TabId) => void; onRecord: () => void }) {
  const [moreOpen, setMoreOpen] = useState(false);
  const inMore = MOBILE_MORE.includes(tab);

  return (
    <>
      <button
        type="button"
        onClick={onRecord}
        className="btn-primary fixed right-4 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-30 rounded-full px-5 shadow-lg shadow-black/40 md:hidden"
      >
        <PencilLine size={18} /> 책 기록하기
      </button>
      <nav
        aria-label="주요 메뉴"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-header/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
      >
        <ul className="grid grid-cols-5">
          {MOBILE_MAIN.map((id) => {
            const t = TABS.find((x) => x.id === id)!;
            const Icon = t.icon;
            const active = tab === id;
            return (
              <li key={id}>
                <button
                  type="button"
                  onClick={() => onTab(id)}
                  aria-current={active ? 'page' : undefined}
                  className={`flex h-16 w-full flex-col items-center justify-center gap-1 text-[11px] whitespace-nowrap ${
                    active ? 'text-amber-300' : 'text-muted'
                  }`}
                >
                  <Icon size={20} />
                  {t.label}
                </button>
              </li>
            );
          })}
          <li>
            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              className={`flex h-16 w-full flex-col items-center justify-center gap-1 text-[11px] ${
                inMore ? 'text-amber-300' : 'text-muted'
              }`}
            >
              <MoreHorizontal size={20} />
              더보기
            </button>
          </li>
        </ul>
      </nav>
      <Modal open={moreOpen} title="더보기" onClose={() => setMoreOpen(false)}>
        <ul className="grid gap-2">
          {MOBILE_MORE.map((id) => {
            const t = TABS.find((x) => x.id === id)!;
            const Icon = t.icon;
            return (
              <li key={id}>
                <button
                  type="button"
                  className="btn-ghost w-full justify-start"
                  onClick={() => {
                    onTab(id);
                    setMoreOpen(false);
                  }}
                >
                  <Icon size={18} /> {t.label}
                </button>
              </li>
            );
          })}
        </ul>
      </Modal>
    </>
  );
}
