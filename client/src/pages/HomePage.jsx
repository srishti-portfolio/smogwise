import { useEffect, useState } from 'react';
import { AqiHero, LocationGate } from '../components/Air.jsx';
import { PlanChooser, SourceNote, SuggestionList, SuggestionSkeleton } from '../components/Suggestions.jsx';
import { useAir } from '../context/AirContext.jsx';
import { useApi } from '../context/ApiContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useAsync, useDocumentTitle } from '../lib/hooks.js';

export function greeting(date = new Date()) {
  const hour = date.getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export default function HomePage() {
  useDocumentTitle('Home');
  const api = useApi();
  const { user } = useAuth();
  const { status, air, coords, error, locate, refresh } = useAir();
  const general = useAsync();
  const plan = useAsync();
  const [mode, setMode] = useState(null);

  // Ask for location as soon as Home opens (the gate explains why and offers search).
  useEffect(() => {
    if (status === 'idle') locate();
  }, [status, locate]);

  // `coords` keeps its identity across AQI refreshes and only changes when the
  // place changes, so guidance is not re-requested on every refresh.
  const hasAir = Boolean(air);
  const runGeneral = general.run;
  const runPlan = plan.run;

  useEffect(() => {
    if (coords && hasAir) runGeneral((signal) => api.getSuggestions(coords, signal));
  }, [coords, hasAir, api, runGeneral]);

  useEffect(() => {
    if (coords && mode) runPlan((signal) => api.getPlan(coords, mode, signal));
  }, [coords, mode, api, runPlan]);

  if (!air) return <LocationGate />;

  return (
    <div className="home">
      <AqiHero air={air} onRefresh={refresh} refreshing={status === 'loading'} />
      {status === 'error' && error && (
        <p className="form-alert form-alert--error" role="alert">
          Could not refresh: {error}
        </p>
      )}

      <section className="panel" aria-labelledby="today-heading">
        <header className="panel__header">
          <p className="eyebrow">
            {greeting()}, {user.username}
          </p>
          <h2 id="today-heading" className="panel__title">
            Today’s read on the air
          </h2>
        </header>
        {general.status === 'loading' && !general.data && <SuggestionSkeleton label="Preparing suggestions…" />}
        {general.status === 'error' && (
          <p className="form-alert form-alert--error" role="alert">
            {general.error.message}
          </p>
        )}
        {general.data && (
          <>
            <SuggestionList items={general.data.suggestions} label="General suggestions" />
            <SourceNote source={general.data.source} />
          </>
        )}
      </section>

      <section className="panel panel--plan" aria-labelledby="plan-heading">
        <header className="panel__header">
          <p className="eyebrow">Your plan</p>
          <h2 id="plan-heading" className="panel__title">
            Are you staying in or heading out today?
          </h2>
          <p className="panel__lede">Pick one and Smogwise will tailor the advice, with the impact of each step.</p>
        </header>
        <PlanChooser mode={mode} onChoose={setMode} disabled={plan.status === 'loading'} />
        {plan.status === 'loading' && <SuggestionSkeleton rows={4} label="Building your plan…" />}
        {plan.status === 'error' && (
          <p className="form-alert form-alert--error" role="alert">
            {plan.error.message}
          </p>
        )}
        {plan.status === 'success' && plan.data && (
          <div aria-live="polite">
            <SuggestionList
              items={plan.data.suggestions}
              label={plan.data.mode === 'outdoor' ? 'Plan for heading out' : 'Plan for staying in'}
            />
            <SourceNote source={plan.data.source} />
          </div>
        )}
      </section>
    </div>
  );
}
