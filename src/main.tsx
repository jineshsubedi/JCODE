import {createRoot} from 'react-dom/client';
import App from './App.tsx';
// Fonts are bundled with the app: no request to a font CDN.
import '@fontsource-variable/dm-sans';
import '@fontsource-variable/plus-jakarta-sans';
import '@fontsource-variable/jetbrains-mono';
import './index.css';

createRoot(document.getElementById('root')!).render(<App />);
