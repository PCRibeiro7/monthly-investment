import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import '@fontsource-variable/dm-sans';
import '@fontsource-variable/newsreader';
import './styles.css';
import './portfolio/portfolio.css';

const root = document.getElementById('root');
if (!root) throw Error('Missing application root.');

createRoot(root).render(
    <StrictMode>
        <App />
    </StrictMode>
);
