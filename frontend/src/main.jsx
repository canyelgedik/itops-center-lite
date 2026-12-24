import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { resolveLanguage, setLanguage } from './i18n'

setLanguage(resolveLanguage())

console.log('%cIT Ops Center', 'color:#60a5fa;font-size:14px;font-weight:600');
console.log('%cDesigned & built by Can Yelgedik', 'color:#94a3b8');

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
