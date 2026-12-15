import { useState } from 'react';
import { Button, Card, Banner, Field } from '../ui/index.jsx';
import { useT } from '../i18n.js';

/** Staff guard entry. Verifies the token against the staff-only GET /reports before accepting it. */
export function LoginScreen({ api, onLogin, initialError = null }) {
  const { t } = useT();
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialError);

  async function submit(e) {
    e.preventDefault();
    const value = token.trim();
    if (!value) return;
    setBusy(true);
    setError(null);
    try {
      await api.getReports(value);
      setToken('');
      onLogin(value);
    } catch (err) {
      setError(err.kind || 'network');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="ops-login">
      <h2>{t('loginTitle')}</h2>
      <p>{t('loginHint')}</p>
      {error && <Banner tone="error">{t(`err_${error}`)}</Banner>}
      <form onSubmit={submit} className="ops-login__form">
        <Field label={t('tokenLabel')} id="staff-token">
          <input
            id="staff-token"
            className="nd-input"
            type="password"
            autoComplete="off"
            value={token}
            onChange={(e) => setToken(e.target.value)}
          />
        </Field>{' '}
        <Button type="submit" disabled={busy || !token.trim()}>
          {busy ? t('checking') : t('loginButton')}
        </Button>
      </form>
    </Card>
  );
}
