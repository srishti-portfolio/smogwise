import { Link } from 'react-router-dom';
import { Logo } from '../components/Icons.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useDocumentTitle } from '../lib/hooks.js';

export const PRIVACY_UPDATED = '22 November 2026';

const SECTIONS = [
  {
    id: 'collect',
    title: 'What we collect',
    body: (
      <ul>
        <li>
          <strong>Account:</strong> your username, email address and a one-way bcrypt hash of your password. We never
          store or see your actual password.
        </li>
        <li>
          <strong>Profile picture (optional):</strong> resized to 256 px in your browser before upload. Re-encoding
          removes hidden photo metadata such as GPS coordinates.
        </li>
        <li>
          <strong>Household profile (optional):</strong> sensitive groups at home, usual commute, cooking fuel and
          whether you own a purifier. Used only to tailor advice.
        </li>
        <li>
          <strong>Conversations</strong> you have with the assistant, and the <strong>clean-air actions</strong> you
          log on the calendar.
        </li>
      </ul>
    ),
  },
  {
    id: 'location',
    title: 'Your location',
    body: (
      <>
        <p>
          Location is only requested when you open Home, and you can search for a city instead. Your device rounds
          coordinates to two decimal places (about 1 km) <em>before</em> sending them. They travel in the request body,
          never in a URL, so they do not end up in browser history or server logs.
        </p>
        <p>
          We use the rounded coordinates to fetch air quality (Open-Meteo / Copernicus, or the World Air Quality Index)
          and your district name (OpenStreetMap Nominatim). <strong>We do not save your location to our database.</strong>{' '}
          Results are cached in server memory for up to 10 minutes, keyed by the rounded area, then discarded.
        </p>
      </>
    ),
  },
  {
    id: 'ai',
    title: 'AI processing',
    body: (
      <p>
        To generate guidance and chat replies we send your message, recent messages in that conversation, your
        district’s air quality and your household profile to the Google Gemini API. We do not send your name, email or
        precise location. Please do not share medical records or other sensitive personal details in chats. Smogwise
        gives general guidance, not medical advice.
      </p>
    ),
  },
  {
    id: 'cookies',
    title: 'Cookies',
    body: (
      <p>
        We use a single, essential session cookie to keep you signed in. It is HttpOnly (invisible to scripts),
        Secure and SameSite=Strict, and expires after 7 days. We use no analytics, advertising or tracking cookies, and
        we do not sell or share your data.
      </p>
    ),
  },
  {
    id: 'security',
    title: 'How we protect it',
    body: (
      <ul>
        <li>Encrypted connections (HTTPS/TLS) everywhere, including to our Neon PostgreSQL database.</li>
        <li>Passwords hashed with bcrypt; changing your password signs out every other device.</li>
        <li>Each account can only ever read or change its own chats, log and profile.</li>
        <li>Rate limiting on sign-in and AI features, strict security headers and input validation on every request.</li>
      </ul>
    ),
  },
  {
    id: 'rights',
    title: 'Your choices and rights',
    body: (
      <ul>
        <li>View and correct your name, email, picture and household profile at any time on the You tab.</li>
        <li>Delete individual conversations from the Assistant tab.</li>
        <li>
          <strong>Delete your account</strong> from the You tab: your profile, chats and log are erased immediately and
          permanently.
        </li>
      </ul>
    ),
  },
  {
    id: 'retention',
    title: 'Retention',
    body: (
      <p>
        We keep your data while your account exists. When you delete your account, everything linked to it is removed
        from our database at once. Encrypted database backups held by our hosting provider expire on their normal
        rotation.
      </p>
    ),
  },
  {
    id: 'children',
    title: 'Families and children',
    body: (
      <p>
        Smogwise is designed to help families, but accounts are for people aged 13 and over. Children under 13 should
        use it with a parent or guardian, who should hold the account.
      </p>
    ),
  },
  {
    id: 'changes',
    title: 'Changes to this policy',
    body: <p>If we change how we handle your data, we will update this page and the date below before the change applies.</p>,
  },
];

export default function PrivacyPage() {
  useDocumentTitle('Privacy policy');
  const { status } = useAuth();
  const back = status === 'authenticated' ? { to: '/you', label: 'Back to your account' } : { to: '/login', label: 'Back to sign in' };

  return (
    <div className="doc">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="doc__top">
        <Link to="/" aria-label="Smogwise home">
          <Logo />
        </Link>
        <Link to={back.to}>{back.label}</Link>
      </header>
      <main id="main" className="doc__main">
        <p className="eyebrow">Last updated {PRIVACY_UPDATED}</p>
        <h1 className="page-title">Privacy policy</h1>
        <p className="doc__lede">
          Smogwise exists to help you breathe cleaner air, not to collect data. Here is exactly what we store, why, and
          how to remove it.
        </p>
        <nav className="doc__toc" aria-label="On this page">
          <ol>
            {SECTIONS.map((section) => (
              <li key={section.id}>
                <a href={`#${section.id}`}>{section.title}</a>
              </li>
            ))}
          </ol>
        </nav>
        {SECTIONS.map((section) => (
          <section key={section.id} id={section.id} aria-labelledby={`${section.id}-title`} className="doc__section">
            <h2 id={`${section.id}-title`}>{section.title}</h2>
            {section.body}
          </section>
        ))}
      </main>
    </div>
  );
}
