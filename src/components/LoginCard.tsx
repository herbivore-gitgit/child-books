import { LogIn } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { firebaseConfigured } from '../lib/firebase';

export function LoginCard({ message }: { message?: string }) {
  const { signIn } = useApp();
  return (
    <div className="card mx-auto max-w-md p-6 text-center">
      <h2 className="font-editorial text-xl">로그인하고 기록을 시작해요</h2>
      <p className="mt-2 text-sm leading-relaxed">
        {message ?? 'Google 계정으로 로그인하면 기록이 저장되고, 배우자와 함께 볼 수 있어요.'}
      </p>
      {!firebaseConfigured && (
        <p className="mt-3 text-xs text-amber-300">
          Firebase 설정(.env의 VITE_FIREBASE_*)이 비어 있어요. README의 설정 방법을 확인해 주세요.
        </p>
      )}
      <button type="button" className="btn-primary mt-5 w-full" onClick={() => void signIn()}>
        <LogIn size={18} /> Google로 로그인
      </button>
    </div>
  );
}
