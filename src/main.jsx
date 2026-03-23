import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import EraBilliards from './era-billiards-sheets.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <EraBilliards />
  </StrictMode>,
)