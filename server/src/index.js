import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";

const app = express();
app.use(helmet());
app.use(cors({ origin: process.env.CLIENT_URL || "http://localhost:5173" }));
app.use(express.json());
app.use(morgan("dev"));

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true },
  role: { type: String, enum: ["user", "admin"], default: "user" },
  reputation: { type: Number, default: 0 },
  isActive: { type: Boolean, default: true }
}, { timestamps: true });
userSchema.pre("save", async function(next) {
  if (this.isModified("password")) this.password = await bcrypt.hash(this.password, 12);
  next();
});
userSchema.methods.checkPassword = function(password) {
  return bcrypt.compare(password, this.password);
};

const problemSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 140 },
  description: { type: String, required: true, trim: true },
  category: { type: String, required: true, trim: true },
  tags: [{ type: String, lowercase: true, trim: true }],
  priority: { type: String, enum: ["low", "medium", "high"], default: "medium" },
  status: { type: String, enum: ["open", "verified", "closed"], default: "open" },
  author: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  bestSolution: { type: mongoose.Schema.Types.ObjectId, ref: "Solution", default: null }
}, { timestamps: true });
problemSchema.index({ title: "text", description: "text", tags: "text" });

const solutionSchema = new mongoose.Schema({
  body: { type: String, required: true, trim: true },
  problem: { type: mongoose.Schema.Types.ObjectId, ref: "Problem", required: true },
  author: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  votes: [{ user: { type: mongoose.Schema.Types.ObjectId, ref: "User" }, value: { type: Number, enum: [1, -1] } }],
  score: { type: Number, default: 0 },
  isBest: { type: Boolean, default: false }
}, { timestamps: true });

const User = mongoose.model("User", userSchema);
const Problem = mongoose.model("Problem", problemSchema);
const Solution = mongoose.model("Solution", solutionSchema);
const cleanUser = (u) => ({ id: u._id, name: u.name, email: u.email, role: u.role, reputation: u.reputation });
const tokenFor = (u) => jwt.sign({ id: u._id, role: u.role }, process.env.JWT_SECRET, { expiresIn: "7d" });
let dbReady = false;
let nextId = 4;
const demo = {
  users: [
    { _id: "1", name: "Admin", email: "admin@fixhub.com", password: "", role: "admin", reputation: 100, isActive: true },
    { _id: "2", name: "Demo User", email: "user@fixhub.com", password: "", role: "user", reputation: 20, isActive: true }
  ],
  problems: [
    {
      _id: "3",
      title: "How can students manage project deadlines?",
      description: "Our team has multiple tasks and deadlines. We need a practical way to divide work and track progress without confusion.",
      category: "Education",
      tags: ["project", "teamwork", "planning"],
      priority: "medium",
      status: "open",
      author: "2",
      bestSolution: null,
      createdAt: new Date().toISOString()
    }
  ],
  solutions: []
};

demo.users[0].password = await bcrypt.hash("admin123", 12);
demo.users[1].password = await bcrypt.hash("user123", 12);

const problemSchemaInput = z.object({
  title: z.string().min(8),
  description: z.string().min(20),
  category: z.string().min(2),
  tags: z.array(z.string()).default([]),
  priority: z.enum(["low", "medium", "high"]).default("medium")
});

function publicProblem(problem) {
  return {
    ...problem,
    author: demo.users.find((user) => user._id === problem.author),
    bestSolution: demo.solutions.find((solution) => solution._id === problem.bestSolution) || null
  };
}

function publicSolution(solution) {
  return {
    ...solution,
    author: demo.users.find((user) => user._id === solution.author)
  };
}

async function auth(req, res, next) {
  try {
    const raw = req.headers.authorization || "";
    const token = raw.startsWith("Bearer ") ? raw.slice(7) : "";
    if (!token) return res.status(401).json({ message: "Authentication required" });
    const data = jwt.verify(token, process.env.JWT_SECRET);
    if (!dbReady) {
      const user = demo.users.find((item) => item._id === data.id && item.isActive);
      if (!user) return res.status(401).json({ message: "Invalid account" });
      req.user = user;
      return next();
    }
    const user = await User.findById(data.id).select("-password");
    if (!user || !user.isActive) return res.status(401).json({ message: "Invalid account" });
    req.user = user;
    next();
  } catch {
    res.status(401).json({ message: "Invalid or expired token" });
  }
}

function admin(req, res, next) {
  return req.user.role === "admin" ? next() : res.status(403).json({ message: "Admin only" });
}

app.get("/api/health", (_req, res) => res.json({ status: "ok", app: "FixHub" }));

app.post("/api/auth/register", async (req, res, next) => {
  try {
    const data = z.object({ name: z.string().min(2), email: z.string().email(), password: z.string().min(6) }).parse(req.body);
    if (!dbReady) {
      if (demo.users.some((user) => user.email === data.email.toLowerCase())) return res.status(409).json({ message: "Email already registered" });
      const user = { _id: String(nextId++), name: data.name, email: data.email.toLowerCase(), password: await bcrypt.hash(data.password, 12), role: "user", reputation: 0, isActive: true };
      demo.users.push(user);
      return res.status(201).json({ user: cleanUser(user), token: tokenFor(user) });
    }
    if (await User.findOne({ email: data.email })) return res.status(409).json({ message: "Email already registered" });
    const user = await User.create(data);
    res.status(201).json({ user: cleanUser(user), token: tokenFor(user) });
  } catch (error) {
    next(error);
  }
});

app.post("/api/auth/login", async (req, res, next) => {
  try {
    if (!dbReady) {
      const user = demo.users.find((item) => item.email === String(req.body.email).toLowerCase());
      if (!user || !(await bcrypt.compare(req.body.password, user.password))) return res.status(401).json({ message: "Invalid email or password" });
      return res.json({ user: cleanUser(user), token: tokenFor(user) });
    }
    const user = await User.findOne({ email: req.body.email });
    if (!user || !(await user.checkPassword(req.body.password))) return res.status(401).json({ message: "Invalid email or password" });
    res.json({ user: cleanUser(user), token: tokenFor(user) });
  } catch (error) {
    next(error);
  }
});

app.get("/api/auth/me", auth, (req, res) => res.json({ user: cleanUser(req.user) }));

app.get("/api/problems", async (req, res, next) => {
  try {
    if (!dbReady) {
      const search = String(req.query.search || "").toLowerCase();
      const status = String(req.query.status || "");
      const problems = demo.problems
        .filter((problem) => !status || problem.status === status)
        .filter((problem) => !search || `${problem.title} ${problem.description} ${problem.tags.join(" ")}`.toLowerCase().includes(search))
        .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
        .map(publicProblem);
      return res.json(problems);
    }
    const filter = {};
    if (req.query.status) filter.status = req.query.status;
    if (req.query.search) filter.$text = { $search: req.query.search };
    const problems = await Problem.find(filter).populate("author", "name reputation").populate("bestSolution").sort({ createdAt: -1 });
    res.json(problems);
  } catch (error) {
    next(error);
  }
});

app.post("/api/problems", auth, async (req, res, next) => {
  try {
    const data = problemSchemaInput.parse(req.body);
    if (!dbReady) {
      const problem = {
        _id: String(nextId++),
        ...data,
        tags: data.tags.map((tag) => tag.trim().toLowerCase()).filter(Boolean),
        status: "open",
        author: req.user._id,
        bestSolution: null,
        createdAt: new Date().toISOString()
      };
      demo.problems.push(problem);
      return res.status(201).json(problem);
    }
    const problem = await Problem.create({ ...data, tags: data.tags.map((t) => t.trim().toLowerCase()).filter(Boolean), author: req.user._id });
    res.status(201).json(problem);
  } catch (error) {
    next(error);
  }
});

app.get("/api/problems/:id", async (req, res, next) => {
  try {
    if (!dbReady) {
      const problem = demo.problems.find((item) => item._id === req.params.id);
      if (!problem) return res.status(404).json({ message: "Problem not found" });
      const solutions = demo.solutions
        .filter((solution) => solution.problem === problem._id)
        .sort((a, b) => Number(b.isBest) - Number(a.isBest) || b.score - a.score)
        .map(publicSolution);
      return res.json({ problem: publicProblem(problem), solutions });
    }
    const problem = await Problem.findById(req.params.id).populate("author", "name reputation").populate("bestSolution");
    if (!problem) return res.status(404).json({ message: "Problem not found" });
    const solutions = await Solution.find({ problem: problem._id }).populate("author", "name reputation").sort({ isBest: -1, score: -1, createdAt: -1 });
    res.json({ problem, solutions });
  } catch (error) {
    next(error);
  }
});

app.post("/api/solutions/problem/:problemId", auth, async (req, res, next) => {
  try {
    z.object({ body: z.string().min(20) }).parse(req.body);
    if (!dbReady) {
      const problem = demo.problems.find((item) => item._id === req.params.problemId);
      if (!problem) return res.status(404).json({ message: "Problem not found" });
      const solution = { _id: String(nextId++), body: req.body.body, problem: problem._id, author: req.user._id, votes: [], score: 0, isBest: false, createdAt: new Date().toISOString() };
      demo.solutions.push(solution);
      return res.status(201).json(solution);
    }
    const problem = await Problem.findById(req.params.problemId);
    if (!problem) return res.status(404).json({ message: "Problem not found" });
    const solution = await Solution.create({ body: req.body.body, problem: problem._id, author: req.user._id });
    res.status(201).json(solution);
  } catch (error) {
    next(error);
  }
});

app.patch("/api/solutions/:id/vote", auth, async (req, res, next) => {
  try {
    const value = Number(req.body.value);
    if (![1, -1].includes(value)) return res.status(400).json({ message: "Vote value must be 1 or -1" });
    if (!dbReady) {
      const solution = demo.solutions.find((item) => item._id === req.params.id);
      if (!solution) return res.status(404).json({ message: "Solution not found" });
      const existing = solution.votes.find((vote) => vote.user === req.user._id);
      if (existing) existing.value = existing.value === value ? 0 : value;
      else solution.votes.push({ user: req.user._id, value });
      solution.votes = solution.votes.filter((vote) => vote.value !== 0);
      solution.score = solution.votes.reduce((sum, vote) => sum + vote.value, 0);
      return res.json(solution);
    }
    const solution = await Solution.findById(req.params.id);
    if (!solution) return res.status(404).json({ message: "Solution not found" });
    const existing = solution.votes.find((vote) => vote.user.equals(req.user._id));
    if (existing) existing.value = existing.value === value ? 0 : value;
    else solution.votes.push({ user: req.user._id, value });
    solution.votes = solution.votes.filter((vote) => vote.value !== 0);
    solution.score = solution.votes.reduce((sum, vote) => sum + vote.value, 0);
    await solution.save();
    res.json(solution);
  } catch (error) {
    next(error);
  }
});

app.patch("/api/solutions/:id/best", auth, async (req, res, next) => {
  try {
    if (!dbReady) {
      const solution = demo.solutions.find((item) => item._id === req.params.id);
      if (!solution) return res.status(404).json({ message: "Solution not found" });
      const problem = demo.problems.find((item) => item._id === solution.problem);
      if (!problem) return res.status(404).json({ message: "Problem not found" });
      if (problem.author !== req.user._id && req.user.role !== "admin") return res.status(403).json({ message: "Only owner or admin can verify best solution" });
      demo.solutions.filter((item) => item.problem === problem._id).forEach((item) => { item.isBest = false; });
      solution.isBest = true;
      problem.bestSolution = solution._id;
      problem.status = "verified";
      const author = demo.users.find((user) => user._id === solution.author);
      if (author) author.reputation += 10;
      return res.json({ problem: publicProblem(problem), solution: publicSolution(solution) });
    }
    const solution = await Solution.findById(req.params.id);
    const problem = await Problem.findById(solution.problem);
    if (!problem.author.equals(req.user._id) && req.user.role !== "admin") return res.status(403).json({ message: "Only owner or admin can verify best solution" });
    await Solution.updateMany({ problem: problem._id }, { isBest: false });
    solution.isBest = true;
    await solution.save();
    problem.bestSolution = solution._id;
    problem.status = "verified";
    await problem.save();
    await User.findByIdAndUpdate(solution.author, { $inc: { reputation: 10 } });
    res.json({ problem, solution });
  } catch (error) {
    next(error);
  }
});

app.get("/api/admin/stats", auth, admin, async (_req, res, next) => {
  try {
    if (!dbReady) {
      return res.json({
        users: demo.users.length,
        problems: demo.problems.length,
        solutions: demo.solutions.length,
        verified: demo.problems.filter((problem) => problem.status === "verified").length
      });
    }
    res.json({
      users: await User.countDocuments(),
      problems: await Problem.countDocuments(),
      solutions: await Solution.countDocuments(),
      verified: await Problem.countDocuments({ status: "verified" })
    });
  } catch (error) {
    next(error);
  }
});

app.use((err, _req, res, _next) => {
  const message = err.issues ? err.issues.map((issue) => issue.message).join(", ") : err.message || "Server error";
  res.status(err.status || 500).json({ message });
});

try {
  await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 3000 });
  dbReady = true;
  console.log("MongoDB connected. FixHub is running with database storage.");
} catch (error) {
  dbReady = false;
  console.warn("MongoDB not connected. FixHub is running in demo memory mode.");
  console.warn("For permanent storage, start MongoDB or update MONGO_URI in server/.env.");
  console.warn(error.message);
}

app.listen(process.env.PORT || 5000, () => {
  console.log(`FixHub API running on http://localhost:${process.env.PORT || 5000}`);
  if (!dbReady) {
    console.log("Demo login: admin@fixhub.com / admin123");
    console.log("Demo login: user@fixhub.com / user123");
  }
});
