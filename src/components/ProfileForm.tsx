import { useState, type FormEvent } from 'react';
import { saveProfile, type Me } from '../lib/api';
import type { Gender } from '../lib/types';
import Logo from './Logo';

/** Shown once, after first sign-in: Garmr does not know the gender and birth date that Body stats need. */
export default function ProfileForm({ name, onSaved }: { name: string; onSaved: (me: Me) => void }) {
  const [gender, setGender] = useState<Gender>('male');
  const [birthdate, setBirthdate] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      onSaved(await saveProfile({ gender, birthdate })); // on success this form unmounts, so busy stays set
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
      setBusy(false);
    }
  };

  return (
    <main className="auth">
      <form className="gr-card auth-card" data-variant="elevated" onSubmit={submit}>
        <Logo big />
        <p className="muted center">Welcome, {name}. Two more details for your body stats.</p>
        <fieldset className="gr-field-group">
          <legend className="gr-field-group__legend">Gender</legend>
          <div className="gender">
            {(['male', 'female'] as const).map((g) => (
              <button key={g} type="button" className="gr-button" data-variant={gender === g ? 'primary' : 'secondary'} aria-pressed={gender === g} onClick={() => setGender(g)}>
                {g === 'male' ? '♂ Male' : '♀ Female'}
              </button>
            ))}
          </div>
        </fieldset>
        <div className="gr-field">
          <label className="gr-field__label" htmlFor="profile-birth">Birth date</label>
          <input id="profile-birth" className="gr-text-field" type="date" max={new Date().toLocaleDateString('en-CA')} value={birthdate} onChange={(e) => setBirthdate(e.target.value)} required />
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="gr-button" disabled={busy}>{busy ? 'Saving…' : 'Continue'}</button>
      </form>
    </main>
  );
}
