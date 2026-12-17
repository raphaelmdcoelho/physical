import { useState } from 'react';
import Logo from './Logo';

const MESSAGES: Record<string, string> = {
  access_denied: "Garmr says you don't have access to Physcal. Ask the admin to grant it.",
  failed: "Signing in didn't work. Try again.",
};

export default function SignInScreen() {
  // Garmr's callback sends failures back as /?auth_error=<code>; show it once and clean the address bar.
  const [error] = useState(() => {
    const code = new URLSearchParams(window.location.search).get('auth_error');
    if (code) window.history.replaceState(null, '', window.location.pathname);
    return code ? (MESSAGES[code] ?? MESSAGES.failed) : '';
  });

  return (
    <main className="auth">
      <div className="gr-card auth-card" data-variant="elevated">
        <Logo big />
        <p className="muted center">Track your muscles, body and blood pressure.</p>
        {error && <p className="error" role="alert">{error}</p>}
        <a className="gr-button" href="/auth/login">Sign in with Garmr</a>
      </div>
    </main>
  );
}
