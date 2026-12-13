import Brand from './Brand';
import { SkyHeader } from './TabKit';
import './AuthExperience.css';

export default function AuthExperience({ children, title, headingRef, action }) {
  return <div className="auth-experience cloud-auth">
    <div className="cloud-auth-bar"><Brand />{action}</div>
    {title && <SkyHeader title={title} headingRef={headingRef} />}
    <div className="auth-container auth-experience-content"><div className="auth-shell">
    {children}
    <nav className="auth-legal-links" aria-label="About NutriScan and privacy">
      <a href="/about">About NutriScan</a><a href="/privacy">Privacy policy</a><a href="/terms">Terms of use</a>
    </nav>
  </div></div></div>;
}
