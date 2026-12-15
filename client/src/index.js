import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import './motion.css';
import App from './App';
import './redesign.css';
import './CloudShell.css';

import { registerReminders } from './utils/reminders';

registerReminders().catch(() => {}); // A user gesture is needed for permission, not registration.
const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(<React.StrictMode><App /></React.StrictMode>);
