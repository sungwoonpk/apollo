import React from 'react';
import { createRoot } from 'react-dom/client';
import '../../styles/tokens.css';
import { followTextPrefs } from '../../lib/textPrefs';
import { OrbApp } from './OrbApp';

followTextPrefs();
const root = document.getElementById('root');
if (root) createRoot(root).render(<React.StrictMode><OrbApp /></React.StrictMode>);
