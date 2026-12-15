import React from 'react';
import { createRoot } from 'react-dom/client';
import '../../styles/tokens.css';
import { followTextPrefs } from '../../lib/textPrefs';
import { OnboardingApp } from './OnboardingApp';

followTextPrefs();
const root = document.getElementById('root');
if (root) createRoot(root).render(<React.StrictMode><OnboardingApp /></React.StrictMode>);
