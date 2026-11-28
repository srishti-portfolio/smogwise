import { useCallback, useEffect, useMemo, useState } from 'react';
import { Avatar } from '../components/AppShell.jsx';
import { Calendar } from '../components/Calendar.jsx';
import { ContributionPanel } from '../components/ContributionPanel.jsx';
import { LocationEditor } from '../components/LocationEditor.jsx';
import { AccountSection, AvatarPicker, LifestyleForm, PasswordForm, ProfileForm } from '../components/ProfileForms.jsx';
import { useAir } from '../context/AirContext.jsx';
import { useApi } from '../context/ApiContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { currentStreak, monthRange, startOfMonth, toISODate } from '../lib/calendar.js';
import { useAsync, useDocumentTitle } from '../lib/hooks.js';

export default function YouPage({ today = new Date() }) {
  useDocumentTitle('You');
  const api = useApi();
  const { user } = useAuth();
  const { coords } = useAir();
  const todayIso = toISODate(today);

  const [month, setMonth] = useState(() => startOfMonth(today));
  const [selected, setSelected] = useState(todayIso);
  const log = useAsync([]);
  const ideas = useAsync([]);
  const { run: runLog, setData: setLog } = log;
  const runIdeas = ideas.run;
  const range = useMemo(() => monthRange(month), [month]);

  useEffect(() => {
    runLog(async (signal) => (await api.listContributions(range, signal)).contributions);
  }, [api, range, runLog]);

  useEffect(() => {
    runIdeas(async (signal) => (await api.getActions(coords, signal)).actions);
  }, [api, coords, runIdeas]);

  const loggedDays = useMemo(() => new Set(log.data.map((c) => c.day)), [log.data]);
  const savedForDay = useMemo(() => log.data.filter((c) => c.day === selected), [log.data, selected]);
  const streak = currentStreak(loggedDays, todayIso);

  const save = useCallback(
    async (day, items) => {
      const { contributions } = await api.saveContributions(day, items);
      setLog((current) => [...current.filter((c) => c.day !== day), ...contributions]);
    },
    [api, setLog],
  );

  const memberSince = new Date(user.createdAt).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });

  return (
    <div className="you">
      <header className="you__header">
        <Avatar user={user} size={64} />
        <div>
          <p className="eyebrow">Member since {memberSince}</p>
          <h1 className="page-title">{user.username}</h1>
        </div>
        <dl className="stats">
          <div>
            <dt>Actions this month</dt>
            <dd>{log.data.length}</dd>
          </div>
          <div>
            <dt>Day streak</dt>
            <dd>{streak}</dd>
          </div>
        </dl>
      </header>

      <section className="panel" aria-labelledby="log-heading">
        <header className="panel__header">
          <p className="eyebrow">Your contribution</p>
          <h2 id="log-heading" className="panel__title">
            Clean-air log
          </h2>
          <p className="panel__lede">
            Every action below cuts smog for your whole street. Tick what you did, add your own with +, and save.
          </p>
        </header>
        {log.status === 'error' && (
          <p className="form-alert form-alert--error" role="alert">
            {log.error.message}
          </p>
        )}
        <div className="log">
          <Calendar
            month={month}
            onMonthChange={setMonth}
            selected={selected}
            onSelect={setSelected}
            todayIso={todayIso}
            loggedDays={loggedDays}
          />
          <ContributionPanel
            key={`${selected}|${log.status}`}
            day={selected}
            saved={savedForDay}
            suggestions={ideas.data}
            suggestionsLoading={ideas.status === 'loading'}
            isFuture={selected > todayIso}
            onSave={save}
          />
        </div>
      </section>

      <section className="panel" aria-labelledby="profile-heading">
        <header className="panel__header">
          <p className="eyebrow">Account</p>
          <h2 id="profile-heading" className="panel__title">
            Profile
          </h2>
        </header>
        <div className="grid-2 grid-2--wide">
          <AvatarPicker />
          <ProfileForm />
        </div>
      </section>

      <section className="panel" aria-labelledby="location-heading">
        <header className="panel__header">
          <p className="eyebrow">Air quality</p>
          <h2 id="location-heading" className="panel__title">
            Your location
          </h2>
          <p className="panel__lede">
            Change the place Smogwise reads the air for. Home and your clean-air ideas switch to it straight away.
          </p>
        </header>
        <LocationEditor />
      </section>

      <section className="panel" aria-labelledby="household-heading">
        <header className="panel__header">
          <p className="eyebrow">Tailoring</p>
          <h2 id="household-heading" className="panel__title">
            Household and lifestyle
          </h2>
          <p className="panel__lede">Optional. Used only to tailor guidance. Never shared beyond the AI request.</p>
        </header>
        <LifestyleForm />
      </section>

      <div className="grid-2 grid-2--wide">
        <section className="panel" aria-labelledby="password-heading">
          <header className="panel__header">
            <h2 id="password-heading" className="panel__title">
              Password
            </h2>
          </header>
          <PasswordForm />
        </section>
        <section className="panel" aria-labelledby="account-heading">
          <header className="panel__header">
            <h2 id="account-heading" className="panel__title">
              Privacy and account
            </h2>
          </header>
          <AccountSection />
        </section>
      </div>
    </div>
  );
}
