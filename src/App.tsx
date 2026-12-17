import { useEffect, useState } from 'react';
import ProfileForm from './components/ProfileForm';
import SignInScreen from './components/SignInScreen';
import Logo from './components/Logo';
import { fetchMe, hasProfile, logout, saveProfile, toUser, type Me } from './lib/api';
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

function Shell({ user, onUser, onLogout }: { user: User; onUser: (me: Me) => void; onLogout: () => void }) {
  const [tab, setTab] = useState<TabId>('body');
  const { data, setMonth, addReading, removeReading } = useUserData(user.id);
  const year = new Date().getFullYear();

  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const changeGender = (gender: Gender) => {
    setSaving(true);
    setNotice('');
    saveProfile({ gender, birthdate: user.birthdate })
      .then(onUser)
      .catch((e: Error) => setNotice(e.message))
      .finally(() => setSaving(false));
  };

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
          <select className="select-control" disabled={saving} value={user.gender} onChange={(e) => changeGender(e.target.value as Gender)} aria-label="Body frame gender" title="Body frame">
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
        {notice && <p className="error" role="alert">{notice}</p>}
        {tab === 'body' && <BodyTab user={user} year={year} months={data.months} onSave={setMonth} />}
        {tab === 'evolution' && <EvolutionTab year={year} months={data.months} />}
        {tab === 'pressure' && <PressureTab readings={data.pressure} onAdd={addReading} onRemove={removeReading} />}
      </main>
    </div>
  );
}

export default function App() {
  // undefined: still asking the server; null: nobody signed in.
  const [me, setMe] = useState<Me | null | undefined>(undefined);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchMe()
      .then((m) => setMe(m ?? null))
      .catch((e: Error) => setError(e.message));
  }, []);

  if (error) return <main className="auth"><p className="error" role="alert">{error}</p></main>;
  if (me === undefined) return null;
  if (!me) return <SignInScreen />;
  if (!hasProfile(me)) return <ProfileForm name={me.name} onSaved={setMe} />;
  return (
    <Shell
      key={me.id}
      user={toUser(me)}
      onUser={setMe}
      onLogout={async () => {
        await logout();
        setMe(null);
      }}
    />
  );
}
