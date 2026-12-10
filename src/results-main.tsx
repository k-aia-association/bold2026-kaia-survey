import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './results/results.css'
import Results from './results/Results'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Results />
  </StrictMode>,
)
