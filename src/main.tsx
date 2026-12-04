import {Component, StrictMode, type ReactNode} from 'react';
import {AthleteProfileStartupError} from './hooks/useCanonicalAthleteSettings';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Intercept Google Maps RefererNotAllowedMapError to prevent unhandled host container crash reports
const rawConsoleError = console.error;
console.error = function (...args: any[]) {
  const combined = args.map(a => (typeof a === 'string' ? a : (a?.message || ''))).join(' ');
  if (
    combined.includes('Google Maps JavaScript API error') ||
    combined.includes('RefererNotAllowedMapError') ||
    combined.includes('gm_authFailure')
  ) {
    console.warn('[VeloAnalytics Maps Notice]: Google Maps API key has HTTP Referrer restrictions on this domain. Reverting to OpenStreetMap.', ...args);
    window.dispatchEvent(new CustomEvent('velo:google-maps-auth-error', {
      detail: { message: combined, url: window.location.origin }
    }));
    return;
  }
  rawConsoleError.apply(console, args);
};

// Global Google Maps auth failure callback
(window as any).gm_authFailure = function () {
  console.warn('[VeloAnalytics Maps Notice]: Google Maps authentication failed (gm_authFailure). Reverted to OpenStreetMap.');
  window.dispatchEvent(new CustomEvent('velo:google-maps-auth-error', {
    detail: { message: 'gm_authFailure', url: window.location.origin }
  }));
};

class ProfileStartupBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError(error: unknown) {
    if (!(error instanceof AthleteProfileStartupError)) throw error;
    return { failed: true };
  }
  render() {
    if (this.state.failed) return <main role="alert" style={{padding: 24}}>
      <h1>Athlete profile could not be opened</h1>
      <p>Local configuration failed validation or migration. No automatic reset has been performed. Preserve the local storage and activity data before investigating or restoring a verified backup.</p>
      <button type="button" onClick={() => window.location.reload()}>Retry</button>
    </main>;
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ProfileStartupBoundary><App /></ProfileStartupBoundary>
  </StrictMode>,
);
