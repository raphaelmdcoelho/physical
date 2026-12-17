import { useEffect, useState } from 'react';
import SignInScreen from './components/SignInScreen';
import Logo from './components/Logo';
import { fetchMe, logout } from './lib/api';
import { downloadExport } from './lib/export';
import { useUserData } from './lib/useUserData';
import type { Gender, User } from './lib/types';
import BodyTab from './tabs/BodyTab';
import EvolutionTab from './tabs/EvolutionTab';
import PressureTab from './tabs/PressureTab';

const TABS = [
  { id: 'body', label: 'Body' },
  { id: 'evolution', label: 'Evolution' },
  { id: 'pressure', label: 'Pressure' },
] as const;
type TabId = (typeof TABS)[number]['id'];

function Shell({ user, onLogout }: { user: User; onLogout: () => void }) {
  const [tab, setTab] = useState<TabId>('body');
  const { data, setMonth, addReading, removeReading } = useUserData(user.id);
  const year = new Date().getFullYear();

  // shortcut: gender only lives in this page until the Profile form saves it on the server (#11).
  const [gender, setGender] = useState<Gender>(user.gender);
  const framed = { ...user, gender };

  return (
    <div className="app">
      <header className="topbar">
        <Logo />
        <nav className="tabs" aria-label="Sections">
          {TABS.map((t) => (
            <button key={t.id} className={tab === t.id ? 'on' : ''} aria-current={tab === t.id ? 'page' : undefined} onClick={() => setTab(t.id)}>
              {t.label}
            </button>
          ))}
        </nav>
        <div className="user">
          <select className="select-control" value={gender} onChange={(e) => setGender(e.target.value as Gender)} aria-label="Body frame gender" title="Body frame">
            <option value="male">♂ Male</option>
            <option value="female">♀ Female</option>
          </select>
          <button className="gr-button" data-variant="secondary" onClick={() => downloadExport(data)} title="Download all your data as a JSON file">
            Export
          </button>
          <button className="gr-button" data-variant="secondary" onClick={onLogout} title={user.email}>
            Log out
          </button>
        </div>
      </header>

      <main className="content">
        {tab === 'body' && <BodyTab user={framed} year={year} months={data.months} onSave={setMonth} />}
        {tab === 'evolution' && <EvolutionTab year={year} months={data.months} />}
        {tab === 'pressure' && <PressureTab readings={data.pressure} onAdd={addReading} onRemove={removeReading} />}
      </main>
    </div>
  );
}

export default function App() {
  // undefined: still asking the server; null: nobody signed in.
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchMe()
      .then((u) => setUser(u ?? null))
      .catch((e: Error) => setError(e.message));
  }, []);

  if (error) return <main className="auth"><p className="error" role="alert">{error}</p></main>;
  if (user === undefined) return null;
  if (!user) return <SignInScreen />;
  return (
    <Shell
      key={user.id}
      user={user}
      onLogout={async () => {
        await logout();
        setUser(null);
      }}
    />
  );
}
