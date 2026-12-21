import { Check, LogOut, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { LoginCard } from '../components/LoginCard';
import { useApp, type Child } from '../context/AppContext';
import { setActiveChild } from '../lib/repo';
import { ChildFormModal } from './ChildFormModal';
import { DeleteChildModal } from './DeleteChildModal';
import { FamilySection } from './FamilySection';

export function ChildrenPage() {
  const { user, ready, children, activeChild, signOutUser } = useApp();
  const [editing, setEditing] = useState<Child | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [deleting, setDeleting] = useState<Child | null>(null);

  if (!user) return <LoginCard />;
  if (!ready) return <p className="py-20 text-center text-muted">불러오는 중…</p>;

  return (
    <div className="mx-auto grid max-w-3xl gap-6">
      <section className="card flex flex-wrap items-center justify-between gap-3 p-5">
        <div className="min-w-0">
          <p className="text-ink">{user.displayName ?? '보호자'}</p>
          <p className="truncate text-sm text-muted">{user.email}</p>
        </div>
        <button type="button" className="btn-ghost" onClick={() => void signOutUser()}>
          <LogOut size={16} /> 로그아웃
        </button>
      </section>

      <section aria-labelledby="children-title">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h1 id="children-title" className="font-editorial text-2xl">
            아이 프로필
          </h1>
          <button
            type="button"
            className="btn-primary"
            onClick={() => {
              setEditing(null);
              setFormOpen(true);
            }}
          >
            <Plus size={16} /> 아이 추가
          </button>
        </div>

        {children.length === 0 ? (
          <div className="card p-8 text-center text-sm">
            아이 프로필을 추가하면 아이별 기록과 목표 달성을 볼 수 있어요.
          </div>
        ) : (
          <ul className="grid gap-3">
            {children.map((c) => {
              const active = activeChild?.id === c.id;
              return (
                <li key={c.id} className={`card p-4 ${active ? 'border-amber-400/60' : ''}`}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="font-editorial text-lg">
                        {c.name}
                        {active && <span className="ml-2 align-middle text-xs text-amber-300">선택됨</span>}
                      </h2>
                      <p className="text-sm">
                        {c.birthYear}년생 · {c.ageGroup}
                        {c.ageGroupOverride && <span className="text-muted"> (직접 지정)</span>} · 하루{' '}
                        {c.dailyGoalMinutes}분
                      </p>
                      {c.interests.length > 0 && <p className="mt-1 text-sm text-muted">{c.interests.join(' · ')}</p>}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {!active && (
                        <button type="button" className="btn-ghost" onClick={() => setActiveChild(user.uid, c.id)}>
                          <Check size={14} /> 이 아이 보기
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn-ghost"
                        onClick={() => {
                          setEditing(c);
                          setFormOpen(true);
                        }}
                      >
                        <Pencil size={14} /> 수정
                      </button>
                      <button type="button" className="btn-ghost" onClick={() => setDeleting(c)}>
                        <Trash2 size={14} /> 삭제
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <FamilySection />

      <ChildFormModal open={formOpen} child={editing} onClose={() => setFormOpen(false)} />
      <DeleteChildModal child={deleting} onClose={() => setDeleting(null)} />
    </div>
  );
}
