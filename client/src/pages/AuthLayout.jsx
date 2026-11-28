import { Link } from 'react-router-dom';
import { Logo } from '../components/Icons.jsx';

const FACTS = [
  ['2.5 µm', 'PM2.5 particles are about 30× thinner than a human hair.'],
  ['≥95%', 'of fine particles stopped by a well-sealed N95 mask.'],
  ['~1 km', 'the precision we read your location at — never stored.'],
];

export function AuthLayout({ children }) {
  return (
    <div className="auth">
      <aside className="auth__panel">
        <Logo />
        <p className="auth__statement">
          Smog season,
          <br />
          handled together.
        </p>
        <p className="auth__lede">
          Live air quality for your district, a plan for today, and an assistant that explains what each choice does for
          your lungs and your city.
        </p>
        <ul className="auth__facts">
          {FACTS.map(([figure, text]) => (
            <li key={figure}>
              <span className="auth__figure">{figure}</span>
              <span>{text}</span>
            </li>
          ))}
        </ul>
      </aside>
      <main id="main" className="auth__main">
        <div className="auth__card">{children}</div>
        <p className="auth__footer">
          <Link to="/privacy">Privacy policy</Link>
        </p>
      </main>
    </div>
  );
}
