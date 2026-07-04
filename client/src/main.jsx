import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Link, Navigate, NavLink, Route, Routes, useNavigate, useParams } from "react-router-dom";
import axios from "axios";
import { Award, Lightbulb, LogOut, PlusCircle, Search, ShieldCheck, ThumbsDown, ThumbsUp } from "lucide-react";
import "./styles.css";

const api = axios.create({ baseURL: import.meta.env.VITE_API_URL || "http://localhost:5000/api" });
api.interceptors.request.use((config) => {
  const token = localStorage.getItem("fixhub_token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

const AuthContext = createContext(null);
const useAuth = () => useContext(AuthContext);

function AuthProvider({ children }) {
  const [user, setUser] = useState(() => JSON.parse(localStorage.getItem("fixhub_user") || "null"));
  async function login(email, password) {
    const { data } = await api.post("/auth/login", { email, password });
    localStorage.setItem("fixhub_token", data.token);
    localStorage.setItem("fixhub_user", JSON.stringify(data.user));
    setUser(data.user);
  }
  async function register(payload) {
    const { data } = await api.post("/auth/register", payload);
    localStorage.setItem("fixhub_token", data.token);
    localStorage.setItem("fixhub_user", JSON.stringify(data.user));
    setUser(data.user);
  }
  function logout() {
    localStorage.removeItem("fixhub_token");
    localStorage.removeItem("fixhub_user");
    setUser(null);
  }
  return <AuthContext.Provider value={useMemo(() => ({ user, login, register, logout }), [user])}>{children}</AuthContext.Provider>;
}

function Layout({ children }) {
  const { user, logout } = useAuth();
  return (
    <>
      <header className="topbar">
        <Link className="brand" to="/"><Lightbulb /><span>FixHub</span></Link>
        <nav>
          <NavLink to="/">Problems</NavLink>
          {user && <NavLink to="/new"><PlusCircle size={17} />Post</NavLink>}
          {user?.role === "admin" && <NavLink to="/admin"><ShieldCheck size={17} />Admin</NavLink>}
          {user ? <button className="ghost" onClick={logout}><LogOut size={17} />{user.name}</button> : <NavLink to="/auth">Login</NavLink>}
        </nav>
      </header>
      <main className="page">{children}</main>
    </>
  );
}

function Guard({ admin, children }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/auth" />;
  if (admin && user.role !== "admin") return <Navigate to="/" />;
  return children;
}

function Home() {
  const [items, setItems] = useState([]);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => {
      api.get("/problems", { params: { search: q, status } }).then((res) => setItems(res.data)).catch(() => setItems([]));
    }, 200);
    return () => clearTimeout(timer);
  }, [q, status]);
  return (
    <section>
      <div className="hero">
        <div>
          <p className="eyebrow">Community problem solving</p>
          <h1>Find peer-vetted solutions for real hurdles.</h1>
          <p>Post a problem, compare ideas, and let the best answer rise through voting and verification.</p>
        </div>
        <Link className="primary" to="/new">Post a Problem</Link>
      </div>
      <div className="filters">
        <label><Search size={18} /><input placeholder="Search problems" value={q} onChange={(event) => setQ(event.target.value)} /></label>
        <select value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="">All statuses</option>
          <option value="open">Open</option>
          <option value="verified">Verified</option>
          <option value="closed">Closed</option>
        </select>
      </div>
      <div className="grid">
        {items.map((problem) => (
          <Link className="card" to={`/problems/${problem._id}`} key={problem._id}>
            <div className="meta"><span className={`pill ${problem.status}`}>{problem.status}</span><span>{problem.category}</span></div>
            <h2>{problem.title}</h2>
            <p>{problem.description}</p>
            <div className="tags">{problem.tags?.map((tag) => <span key={tag}>#{tag}</span>)}</div>
            <small>Posted by {problem.author?.name}</small>
          </Link>
        ))}
      </div>
    </section>
  );
}

function Auth() {
  const [mode, setMode] = useState("login");
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [error, setError] = useState("");
  const auth = useAuth();
  const navigate = useNavigate();
  async function submit(event) {
    event.preventDefault();
    setError("");
    try {
      mode === "login" ? await auth.login(form.email, form.password) : await auth.register(form);
      navigate("/");
    } catch (err) {
      setError(err.response?.data?.message || "Authentication failed");
    }
  }
  return (
    <section className="panel">
      <p className="eyebrow">Welcome to FixHub</p>
      <h1>{mode === "login" ? "Login" : "Create account"}</h1>
      <div className="tabs">
        <button type="button" className={mode === "login" ? "active" : ""} onClick={() => setMode("login")}>Login</button>
        <button type="button" className={mode === "register" ? "active" : ""} onClick={() => setMode("register")}>Register</button>
      </div>
      <form onSubmit={submit}>
        {mode === "register" && <input placeholder="Name" onChange={(event) => setForm({ ...form, name: event.target.value })} />}
        <input placeholder="Email" type="email" onChange={(event) => setForm({ ...form, email: event.target.value })} />
        <input placeholder="Password" type="password" onChange={(event) => setForm({ ...form, password: event.target.value })} />
        {error && <p className="error">{error}</p>}
        <button className="primary">Submit</button>
      </form>
    </section>
  );
}

function NewProblem() {
  const [form, setForm] = useState({ title: "", description: "", category: "", tags: "", priority: "medium" });
  const navigate = useNavigate();
  async function submit(event) {
    event.preventDefault();
    const { data } = await api.post("/problems", { ...form, tags: form.tags.split(",").map((tag) => tag.trim()).filter(Boolean) });
    navigate(`/problems/${data._id}`);
  }
  return (
    <section className="panel">
      <p className="eyebrow">New problem</p>
      <h1>Document the hurdle clearly.</h1>
      <form onSubmit={submit}>
        <input placeholder="Problem title" onChange={(event) => setForm({ ...form, title: event.target.value })} />
        <textarea rows="7" placeholder="Describe the situation and what help you need" onChange={(event) => setForm({ ...form, description: event.target.value })} />
        <input placeholder="Category" onChange={(event) => setForm({ ...form, category: event.target.value })} />
        <input placeholder="Tags separated by commas" onChange={(event) => setForm({ ...form, tags: event.target.value })} />
        <select onChange={(event) => setForm({ ...form, priority: event.target.value })}>
          <option value="medium">Medium priority</option>
          <option value="low">Low priority</option>
          <option value="high">High priority</option>
        </select>
        <button className="primary">Publish Problem</button>
      </form>
    </section>
  );
}

function Details() {
  const { id } = useParams();
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [body, setBody] = useState("");
  const load = () => api.get(`/problems/${id}`).then((res) => setData(res.data));
  useEffect(load, [id]);
  if (!data) return <p>Loading...</p>;
  const canVerify = user && (user.id === data.problem.author?._id || user.role === "admin");
  async function addSolution(event) {
    event.preventDefault();
    await api.post(`/solutions/problem/${id}`, { body });
    setBody("");
    load();
  }
  async function vote(solutionId, value) {
    await api.patch(`/solutions/${solutionId}/vote`, { value });
    load();
  }
  async function best(solutionId) {
    await api.patch(`/solutions/${solutionId}/best`);
    load();
  }
  return (
    <section>
      <article className="detail">
        <span className={`pill ${data.problem.status}`}>{data.problem.status}</span>
        <h1>{data.problem.title}</h1>
        <p>{data.problem.description}</p>
        <div className="tags">{data.problem.tags?.map((tag) => <span key={tag}>#{tag}</span>)}</div>
      </article>
      {user && <form className="detail" onSubmit={addSolution}><h2>Suggest a solution</h2><textarea rows="5" value={body} onChange={(event) => setBody(event.target.value)} placeholder="Share actionable steps" /><button className="primary">Submit Solution</button></form>}
      <h2>Solutions</h2>
      {data.solutions.map((solution) => (
        <article className={`solution ${solution.isBest ? "best" : ""}`} key={solution._id}>
          <div className="score">
            <button onClick={() => vote(solution._id, 1)} disabled={!user}><ThumbsUp size={18} /></button>
            <strong>{solution.score}</strong>
            <button onClick={() => vote(solution._id, -1)} disabled={!user}><ThumbsDown size={18} /></button>
          </div>
          <div>
            <div className="meta"><span>{solution.author?.name}</span>{solution.isBest && <span className="verified"><Award size={16} />Best Solution</span>}</div>
            <p>{solution.body}</p>
            {canVerify && !solution.isBest && <button className="secondary" onClick={() => best(solution._id)}>Mark Best</button>}
          </div>
        </article>
      ))}
    </section>
  );
}

function Admin() {
  const [stats, setStats] = useState(null);
  useEffect(() => {
    api.get("/admin/stats").then((res) => setStats(res.data));
  }, []);
  if (!stats) return <p>Loading...</p>;
  return <section><p className="eyebrow">Administration</p><h1>FixHub overview</h1><div className="stats">{Object.entries(stats).map(([key, value]) => <div className="card" key={key}><strong>{value}</strong><span>{key}</span></div>)}</div></section>;
}

function App() {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/auth" element={<Auth />} />
        <Route path="/new" element={<Guard><NewProblem /></Guard>} />
        <Route path="/problems/:id" element={<Details />} />
        <Route path="/admin" element={<Guard admin><Admin /></Guard>} />
      </Routes>
    </Layout>
  );
}

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
);

