import { BrowserRouter as Router, Routes, Route, Navigate, useNavigate, useParams } from 'react-router-dom'
import { useEffect, useState } from 'react'
import './App.css'

const API_BASE = 'http://localhost:8000'

function useCurrentUser() {
  const [user, setUser] = useState(() => {
    const raw = localStorage.getItem('cc_user')
    return raw ? JSON.parse(raw) : null
  })

  const saveUser = (u) => {
    setUser(u)
    if (u) localStorage.setItem('cc_user', JSON.stringify(u))
    else localStorage.removeItem('cc_user')
  }

  return [user, saveUser]
}

function AuthGate({ children }) {
  const [user] = useCurrentUser()
  if (!user) return <Navigate to="/login" replace />
  return children
}

function LoginPage() {
  const [username, setUsername] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [, setUser] = useCurrentUser()
  const navigate = useNavigate()

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    if (!username.trim()) {
      setError('Please enter a username')
      return
    }
    setLoading(true)
    try {
      const res = await fetch(`${API_BASE}/api/login/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username }),
      })
      const data = await res.json()
      if (!data.ok) throw new Error(data.error || 'Login failed')
      setUser(data.user)
      navigate('/')
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="page page-auth gradient-bg">
      <div className="auth-card glass">
        <h1>ColabCast</h1>
        <p className="subtitle">Real-time presentation collaboration</p>
        <form onSubmit={submit} className="auth-form">
          <label>
            Display name
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="e.g. Angad"
            />
          </label>
          {error && <p className="error">{error}</p>}
          <button className="primary" disabled={loading}>
            {loading ? 'Signing in…' : 'Continue'}
          </button>
        </form>
      </div>
    </div>
  )
}

function HomePage() {
  const [user] = useCurrentUser()
  const [projects, setProjects] = useState([])
  const [name, setName] = useState('')
  const [joinCode, setJoinCode] = useState('')
  const [loading, setLoading] = useState(false)
  const navigate = useNavigate()

  const fetchProjects = async () => {
    const res = await fetch(`${API_BASE}/api/projects/`)
    const data = await res.json()
    if (data.ok) setProjects(data.projects)
  }

  useEffect(() => {
    fetchProjects()
  }, [])

  const createProject = async (e) => {
    e.preventDefault()
    if (!name.trim()) return
    setLoading(true)
    try {
      const res = await fetch(`${API_BASE}/api/projects/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, owner: user.username }),
      })
      const data = await res.json()
      if (data.ok) {
        setName('')
        fetchProjects()
      }
    } finally {
      setLoading(false)
    }
  }

  const joinProject = (code) => {
    navigate(`/project/${code}`)
  }

  return (
    <div className="page page-home">
      <header className="app-header">
        <div className="logo">ColabCast</div>
        <div className="user-pill">
          <span className="avatar">{user.username[0].toUpperCase()}</span>
          <span>{user.username}</span>
        </div>
      </header>
      <main className="home-main">
        <section className="hero-panel glass">
          <h1>Design presentations together in real time</h1>
          <p>Create a project, share the code, and watch everyone&apos;s cursors dance across the canvas.</p>
          <form onSubmit={createProject} className="inline-form">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="New project name"
            />
            <button className="primary" disabled={loading}>
              New project
            </button>
          </form>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (joinCode.trim()) joinProject(joinCode.trim().toUpperCase())
            }}
            className="inline-form secondary"
          >
            <input
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value)}
              placeholder="Enter invite code"
            />
            <button type="submit">Join</button>
          </form>
        </section>
        <section className="projects-panel glass">
          <div className="panel-header">
            <h2>Your projects</h2>
            <button onClick={fetchProjects} className="ghost">
              Refresh
            </button>
          </div>
          {projects.length === 0 ? (
            <p className="muted">No projects yet. Create one to get started.</p>
          ) : (
            <div className="projects-grid">
              {projects.map((p) => (
                <button
                  key={p.code}
                  className="project-card"
                  onClick={() => joinProject(p.code)}
                >
                  <div className="project-title">{p.name}</div>
                  <div className="project-meta">
                    <span>Code: {p.code}</span>
                    <span>Owner: {p.owner}</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  )
}

function ProjectRoom() {
  const { projectCode } = useParams()
  const [user] = useCurrentUser()
  const [socket, setSocket] = useState(null)
  const [participants, setParticipants] = useState({})
  const [chatInput, setChatInput] = useState('')
  const [messages, setMessages] = useState([])
  const [remoteCursors, setRemoteCursors] = useState({})

  useEffect(() => {
    const ws = new WebSocket(
      `ws://localhost:8000/ws/project/${projectCode}/?username=${encodeURIComponent(
        user.username,
      )}`,
    )
    ws.onopen = () => {
      ws.send(JSON.stringify({ type: 'presence', event: 'online', username: user.username }))
    }
    ws.onmessage = (event) => {
      const payload = JSON.parse(event.data)
      if (payload.type === 'chat') {
        setMessages((prev) => [...prev, payload])
      } else if (payload.type === 'cursor') {
        setRemoteCursors((prev) => ({
          ...prev,
          [payload.username]: { x: payload.x, y: payload.y },
        }))
      } else if (payload.type === 'presence') {
        setParticipants((prev) => ({
          ...prev,
          [payload.username]: payload.event === 'online',
        }))
      }
    }
    setSocket(ws)
    return () => ws.close()
  }, [projectCode, user.username])

  useEffect(() => {
    const handler = (e) => {
      if (!socket || socket.readyState !== WebSocket.OPEN) return
      const canvas = document.getElementById('canvas')
      if (!canvas) return
      const rect = canvas.getBoundingClientRect()
      const x = ((e.clientX - rect.left) / rect.width) * 100
      const y = ((e.clientY - rect.top) / rect.height) * 100
      socket.send(
        JSON.stringify({
          type: 'cursor',
          username: user.username,
          x,
          y,
        }),
      )
    }
    window.addEventListener('mousemove', handler)
    return () => window.removeEventListener('mousemove', handler)
  }, [socket, user.username])

  const sendChat = (e) => {
    e.preventDefault()
    if (!chatInput.trim() || !socket || socket.readyState !== WebSocket.OPEN) return
    socket.send(
      JSON.stringify({
        type: 'chat',
        username: user.username,
        message: chatInput,
        ts: Date.now(),
      }),
    )
    setChatInput('')
  }

  const onlineCount = Object.values(participants).filter(Boolean).length

  return (
    <div className="page page-project">
      <header className="app-header">
        <div className="logo">ColabCast</div>
        <div className="room-meta">
          <span className="badge">Room {projectCode}</span>
          <span className="badge success">{onlineCount} online</span>
        </div>
        <div className="header-actions">
          <button className="ghost">Activity</button>
          <button className="ghost">Call</button>
        </div>
      </header>
      <main className="project-main">
        <section id="canvas" className="canvas glass">
          <div className="canvas-placeholder">
            <h2>Collaborative canvas</h2>
            <p>Move your mouse to broadcast your cursor. Everyone&apos;s cursors appear live.</p>
          </div>
          {Object.entries(remoteCursors).map(([name, pos]) => (
            <div
              key={name}
              className="cursor-pill"
              style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
            >
              <span className="cursor-dot" />
              <span className="cursor-label">{name}</span>
            </div>
          ))}
        </section>
        <aside className="sidebar glass">
          <div className="chat-header">
            <h3>Room chat</h3>
          </div>
          <div className="chat-messages">
            {messages.map((m, idx) => (
              <div key={idx} className="chat-message">
                <span className="chat-author">{m.username}</span>
                <span className="chat-text">{m.message}</span>
              </div>
            ))}
          </div>
          <form onSubmit={sendChat} className="chat-input-row">
            <input
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Say something…"
            />
            <button className="primary">Send</button>
          </form>
        </aside>
      </main>
    </div>
  )
}

function App() {
  return (
    <Router>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route
          path="/"
          element={
            <AuthGate>
              <HomePage />
            </AuthGate>
          }
        />
        <Route
          path="/project/:projectCode"
          element={
            <AuthGate>
              <ProjectRoom />
            </AuthGate>
          }
        />
      </Routes>
    </Router>
  )
}

export default App
