import { Leaf } from 'lucide-react';
import { CloudWaves, FoodSticker } from './ProfileSky';
import { Tech } from './TabKit';
import './LogoWelcome.css';

export default function LogoWelcome({ leaving, action }) {
  return <div className="logo-welcome" data-leaving={leaving || undefined} aria-hidden={leaving || undefined}>
    <CloudWaves className="splash-clouds" />
    <div className="logo-welcome-center">
      {['avocado', 'fire', 'berry', 'bowl'].map(name =>
        <div className={'entry-sticker entry-' + name} key={name} aria-hidden="true">
          <div className="entry-float"><FoodSticker name={name} /></div>
        </div>)}
      <div className="logo-welcome-brand brand" role="status" aria-label="Opening NutriScan">
        <span className="brand-mark"><Leaf aria-hidden="true" /></span><Tech>NutriScan</Tech><span className="brand-dot">.</span>
      </div>
      <p className="logo-welcome-message">Your meals. Your nutrition.</p>
      <span className="logo-welcome-accent" aria-hidden="true" />
      {action && <button type="button" className="splash-cancel" onClick={action.run}>{action.label}</button>}
    </div>
  </div>;
}
