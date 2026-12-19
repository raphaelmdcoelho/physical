import { useEffect, useState } from 'react';
import ImportButton from './components/ImportButton';
import ProfileForm from './components/ProfileForm';
import SignInScreen from './components/SignInScreen';
import Logo from './components/Logo';
import { fetchMe, hasProfile, listMonths, logout, saveMonth, saveProfile, toUser, type Me } from './lib/api';
import type { Gender, MonthEntry, User } from './lib/types';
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
  // Arrow keys, Home and End move between tabs (the grass-ds tabs leave this to the app).
  const onTabKey = (e: React.KeyboardEvent) => {
    const i = TABS.findIndex((t) => t.id === tab);
    const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: TABS.length - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    const id = TABS[(next + TABS.length) % TABS.length].id;
    setTab(id);
    document.getElementById(`tab-${id}`)?.focus();
  };
  const [months, setMonths] = useState<Record<string, MonthEntry>>();
  const [monthsError, setMonthsError] = useState('');
  const [reloads, setReloads] = useState(0); // bumped after an import, to fetch everything again
  useEffect(() => {
    setMonthsError('');
    listMonths().then(setMonths).catch((e: Error) => setMonthsError(e.message));
  }, [reloads]);
  const setMonth = async (key: string, entry: MonthEntry) => {
    const saved = await saveMonth(key, entry);
    setMonths((m) => ({ ...m, [key]: saved }));
  };
  const year = new Date().getFullYear();

  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string }>();
  const changeGender = (gender: Gender) => {
    setSaving(true);
    setNotice(undefined);
    saveProfile({ gender, birthdate: user.birthdate })
      .then(onUser)
      .catch((e: Error) => setNotice({ ok: false, text: e.message }))
      .finally(() => setSaving(false));
  };

  return (
    <div className="app">
      <header className="topbar">
        <Logo />
        <div className="user">
          <span className="user-name" title={user.email}>{user.name}</span>
          <select className="select-control" disabled={saving} value={user.gender} onChange={(e) => changeGender(e.target.value as Gender)} aria-label="Body frame gender" title="Body frame">
            <option value="male">♂ Male</option>
            <option value="female">♀ Female</option>
          </select>
          <ImportButton onDone={() => setReloads((n) => n + 1)} onMessage={setNotice} />
          <button className="gr-button" data-variant="secondary" onClick={onLogout} title={user.email}>
            Log out
          </button>
        </div>
      </header>

      <main className="content">
        <div className="gr-tabs">
          <div className="gr-tabs__list" role="tablist" aria-label="Sections" onKeyDown={onTabKey}>
            {TABS.map((t) => (
              <button key={t.id} id={`tab-${t.id}`} className="gr-tabs__tab" role="tab" type="button" aria-controls="panel" aria-selected={tab === t.id} tabIndex={tab === t.id ? 0 : -1} onClick={() => setTab(t.id)}>
                {t.label}
              </button>
            ))}
          </div>
          <div className="gr-tabs__panel" role="tabpanel" id="panel" aria-labelledby={`tab-${tab}`}>
        {notice && <p className={notice.ok ? 'muted' : 'error'} role={notice.ok ? 'status' : 'alert'}>{notice.text}</p>}
        {monthsError && <p className="error" role="alert">{monthsError}</p>}
        {tab === 'body' && months && <BodyTab user={user} year={year} months={months} onSave={setMonth} />}
        {tab === 'evolution' && months && <EvolutionTab year={year} months={months} />}
        {tab === 'pressure' && <PressureTab key={reloads} />}
          </div>
        </div>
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
        window.location.href = await logout();
      }}
    />
  );
}
