import React from 'react';
import { createRoot } from 'react-dom/client';
import '../../styles/tokens.css';
import { followTextPrefs } from '../../lib/textPrefs';
import { CaptureApp } from './CaptureApp';

followTextPrefs();
const root = document.getElementById('root');
if (root) createRoot(root).render(<React.StrictMode><CaptureApp /></React.StrictMode>);
