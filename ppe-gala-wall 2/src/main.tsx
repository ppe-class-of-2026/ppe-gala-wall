import React from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import Upload from './pages/Upload'
import Wall from './pages/Wall'
import Admin from './pages/Admin'

const base = import.meta.env.BASE_URL.replace(/\/$/, '')
const p = location.pathname.slice(base.length).replace(/\/+$/, '')
const Page = p === '/wall' ? Wall : p === '/admin' ? Admin : Upload
createRoot(document.getElementById('root')!).render(<React.StrictMode><Page /></React.StrictMode>)
