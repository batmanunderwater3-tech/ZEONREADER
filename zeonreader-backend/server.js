// ============================================================
//  ZeonReader Backend  —  server.js
//  Stack : Node.js + Express + bcryptjs + jsonwebtoken
//  Storage : JSON flat-files in ./data/
//  Run    : node server.js   (or: npm run dev  with nodemon)
// ============================================================

'use strict';

const express    = require('express');
const cors       = require('cors');
const bcrypt     = require('bcryptjs');
const jwt        = require('jsonwebtoken');
const fs         = require('fs');
const path       = require('path');
const multer     = require('multer');

// ── Config ────────────────────────────────────────────────
const PORT        = process.env.PORT || 3000;
const JWT_SECRET  = process.env.JWT_SECRET || 'zeonreader-super-secret-change-me-in-prod';
const JWT_EXPIRES = '7d';
const DATA_DIR    = path.join(__dirname, 'data');
const MANGA_FILE  = path.join(DATA_DIR, 'manga.json');
const USERS_FILE  = path.join(DATA_DIR, 'users.json');
const UPLOADS_DIR = path.join(__dirname, 'uploads');

// ── Default seed data ────────────────────────────────────
const DEFAULT_MANGA = [
  {
    id: 1,
    title: 'Solo Leveling',
    type: 'manhwa',
    genre: 'Action',
    cover: 'https://via.placeholder.com/300x400/1a1a1a/00f2fe?text=Solo+Leveling',
    banner: 'https://via.placeholder.com/1200x400/1a1a1a/00f2fe?text=Solo+Leveling+Banner',
    rating: 4.9,
    views: 125430,
    bookmarks: 8932,
    description: 'The story follows Sung Jin-Woo, an E-rank Hunter.',
    authorId: 'admin',
    chapters: [
      {
        id: 'ch1', number: 1, title: 'Chapter 1: The Weakest Hunter',
        pages: 3,
        images: [
          'https://via.placeholder.com/800x1200/1a1a1a/00f2fe?text=Page+1',
          'https://via.placeholder.com/800x1200/1a1a1a/4facfe?text=Page+2',
          'https://via.placeholder.com/800x1200/1a1a1a/00f2fe?text=Page+3'
        ]
      },
      {
        id: 'ch2', number: 2, title: 'Chapter 2: The Double Dungeon',
        pages: 3,
        images: [
          'https://via.placeholder.com/800x1200/1a1a1a/4facfe?text=Page+1',
          'https://via.placeholder.com/800x1200/1a1a1a/00f2fe?text=Page+2',
          'https://via.placeholder.com/800x1200/1a1a1a/4facfe?text=Page+3'
        ]
      }
    ]
  },
  {
    id: 2,
    title: 'Tower of God',
    type: 'manhwa',
    genre: 'Fantasy',
    cover: 'https://via.placeholder.com/300x400/1a1a1a/4facfe?text=Tower+of+God',
    banner: 'https://via.placeholder.com/1200x400/1a1a1a/4facfe?text=Tower+of+God+Banner',
    rating: 4.8,
    views: 98234,
    bookmarks: 5678,
    description: 'Enter the tower and climb to the top.',
    authorId: 'admin',
    chapters: [
      {
        id: 'ch1', number: 1, title: 'Chapter 1: The Ball',
        pages: 2,
        images: [
          'https://via.placeholder.com/800x1200/1a1a1a/4facfe?text=Page+1',
          'https://via.placeholder.com/800x1200/1a1a1a/00f2fe?text=Page+2'
        ]
      }
    ]
  }
];

const DEFAULT_USERS = [
  { username: 'admin',  password: bcrypt.hashSync('admin123',  10), role: 'admin',  bookmarks: [], history: [], pfp: '', email: '' },
  { username: 'user',   password: bcrypt.hashSync('password',  10), role: 'user',   bookmarks: [], history: [], pfp: '', email: '' },
  { username: 'author', password: bcrypt.hashSync('author123', 10), role: 'author', bookmarks: [], history: [], pfp: '', email: '' }
];

// ── Flat-file store helpers ───────────────────────────────
function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR))    fs.mkdirSync(DATA_DIR,    { recursive: true });
  if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  if (!fs.existsSync(MANGA_FILE))  fs.writeFileSync(MANGA_FILE, JSON.stringify(DEFAULT_MANGA, null, 2));
  if (!fs.existsSync(USERS_FILE))  fs.writeFileSync(USERS_FILE, JSON.stringify(DEFAULT_USERS, null, 2));
}

function readManga()  { return JSON.parse(fs.readFileSync(MANGA_FILE, 'utf8')); }
function readUsers()  { return JSON.parse(fs.readFileSync(USERS_FILE, 'utf8')); }
function writeManga(data) { fs.writeFileSync(MANGA_FILE, JSON.stringify(data, null, 2)); }
function writeUsers(data) { fs.writeFileSync(USERS_FILE, JSON.stringify(data, null, 2)); }

// ── App setup ─────────────────────────────────────────────
ensureDataDir();
const app = express();

app.use(cors({ origin: '*', credentials: true }));
app.use(express.json({ limit: '50mb' }));   // large enough for base64 images
app.use(express.urlencoded({ extended: true, limit: '50mb' }));
app.use('/uploads', express.static(UPLOADS_DIR));
app.use(express.static(path.join(__dirname, 'public')));  // serve frontend

// Multer — disk storage for uploaded chapter images
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOADS_DIR),
  filename:    (req, file, cb) => cb(null, Date.now() + '-' + file.originalname.replace(/\s/g, '_'))
});
const upload = multer({ storage, limits: { fileSize: 20 * 1024 * 1024 } });

// ── JWT middleware ────────────────────────────────────────
function authRequired(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'No token provided' });
  }
  try {
    req.user = jwt.verify(header.slice(7), JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

function adminOnly(req, res, next) {
  if (req.user?.role !== 'admin') return res.status(403).json({ error: 'Admin access required' });
  next();
}

function authorOrAdmin(req, res, next) {
  if (!['author', 'admin'].includes(req.user?.role))
    return res.status(403).json({ error: 'Author or admin access required' });
  next();
}

// Strip password before sending user objects
function safeUser(u) {
  const { password, ...rest } = u;
  return rest;
}

// ────────────────────────────────────────────────────────
//  AUTH ROUTES
// ────────────────────────────────────────────────────────
const auth = express.Router();

// POST /api/auth/register
auth.post('/register', async (req, res) => {
  const { username, password, email } = req.body;
  if (!username || !password)
    return res.status(400).json({ error: 'Username and password are required' });
  if (username.length < 3)
    return res.status(400).json({ error: 'Username must be at least 3 characters' });
  if (!/^[a-zA-Z0-9_]+$/.test(username))
    return res.status(400).json({ error: 'Only letters, numbers and _ allowed' });
  if (password.length < 6)
    return res.status(400).json({ error: 'Password must be at least 6 characters' });

  const users = readUsers();
  if (users.find(u => u.username === username))
    return res.status(409).json({ error: 'Username already taken' });

  const hashed = await bcrypt.hash(password, 10);
  const newUser = {
    username, password: hashed, email: email || '',
    role: 'user', bookmarks: [], history: [],
    pfp: `https://via.placeholder.com/150/1a1a1a/00f2fe?text=${username.slice(0,2).toUpperCase()}`
  };
  users.push(newUser);
  writeUsers(users);

  const token = jwt.sign({ username, role: 'user' }, JWT_SECRET, { expiresIn: JWT_EXPIRES });
  res.status(201).json({ token, user: safeUser(newUser) });
});

// POST /api/auth/login
auth.post('/login', async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password)
    return res.status(400).json({ error: 'Username and password are required' });

  const users = readUsers();
  const user  = users.find(u => u.username === username);
  if (!user)                                 return res.status(401).json({ error: 'Invalid credentials' });
  const match = await bcrypt.compare(password, user.password);
  if (!match)                                return res.status(401).json({ error: 'Invalid credentials' });

  const token = jwt.sign({ username: user.username, role: user.role }, JWT_SECRET, { expiresIn: JWT_EXPIRES });
  res.json({ token, user: safeUser(user) });
});

// GET /api/auth/me
auth.get('/me', authRequired, (req, res) => {
  const users = readUsers();
  const user  = users.find(u => u.username === req.user.username);
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json(safeUser(user));
});

app.use('/api/auth', auth);

// ────────────────────────────────────────────────────────
//  MANGA ROUTES
// ────────────────────────────────────────────────────────
const mangaRouter = express.Router();

// GET /api/manga  — optional ?type=manga|manhwa  &genre=  &search=
mangaRouter.get('/', (req, res) => {
  let list = readManga();
  const { type, genre, search } = req.query;
  if (type)   list = list.filter(m => m.type   === type);
  if (genre)  list = list.filter(m => m.genre?.toLowerCase().includes(genre.toLowerCase()));
  if (search) list = list.filter(m => m.title.toLowerCase().includes(search.toLowerCase()));
  // strip images from chapter list for lighter response
  const light = list.map(({ chapters, ...m }) => ({
    ...m, chapterCount: chapters.length,
    latestChapter: chapters.length ? chapters[chapters.length - 1].number : null
  }));
  res.json(light);
});

// GET /api/manga/:id  — full detail including chapters + images
mangaRouter.get('/:id', (req, res) => {
  const manga = readManga().find(m => m.id === parseInt(req.params.id));
  if (!manga) return res.status(404).json({ error: 'Manga not found' });
  // increment views (fire-and-forget)
  const all = readManga();
  const idx = all.findIndex(m => m.id === manga.id);
  if (idx !== -1) { all[idx].views = (all[idx].views || 0) + 1; writeManga(all); }
  res.json(manga);
});

// POST /api/manga  — create (author or admin)
mangaRouter.post('/', authRequired, authorOrAdmin, (req, res) => {
  const all = readManga();
  const newId = (Math.max(0, ...all.map(m => m.id)) + 1);
  const { title, type = 'manga', genre = 'Action', cover = '', banner = '', rating = 5.0, description = '' } = req.body;
  if (!title) return res.status(400).json({ error: 'Title is required' });

  const manga = {
    id: newId, title, type, genre, cover, banner,
    rating: parseFloat(rating), views: 0, bookmarks: 0,
    description, authorId: req.user.username, chapters: []
  };
  all.push(manga);
  writeManga(all);
  res.status(201).json(manga);
});

// PUT /api/manga/:id  — update (admin, or author who owns it)
mangaRouter.put('/:id', authRequired, authorOrAdmin, (req, res) => {
  const all = readManga();
  const idx = all.findIndex(m => m.id === parseInt(req.params.id));
  if (idx === -1) return res.status(404).json({ error: 'Manga not found' });
  if (req.user.role !== 'admin' && all[idx].authorId !== req.user.username)
    return res.status(403).json({ error: 'Not authorized to edit this title' });

  const allowed = ['title','type','genre','cover','banner','rating','description'];
  allowed.forEach(k => { if (req.body[k] !== undefined) all[idx][k] = req.body[k]; });
  writeManga(all);
  res.json(all[idx]);
});

// DELETE /api/manga/:id
mangaRouter.delete('/:id', authRequired, authorOrAdmin, (req, res) => {
  let all = readManga();
  const idx = all.findIndex(m => m.id === parseInt(req.params.id));
  if (idx === -1) return res.status(404).json({ error: 'Manga not found' });
  if (req.user.role !== 'admin' && all[idx].authorId !== req.user.username)
    return res.status(403).json({ error: 'Not authorized to delete this title' });
  all.splice(idx, 1);
  writeManga(all);
  res.json({ success: true });
});

// ── Chapter sub-routes ────────────────────────────────────

// POST /api/manga/:id/chapters  — add chapter (with optional image upload)
mangaRouter.post('/:id/chapters', authRequired, authorOrAdmin, upload.array('pages'), (req, res) => {
  const all = readManga();
  const idx = all.findIndex(m => m.id === parseInt(req.params.id));
  if (idx === -1) return res.status(404).json({ error: 'Manga not found' });
  if (req.user.role !== 'admin' && all[idx].authorId !== req.user.username)
    return res.status(403).json({ error: 'Not authorized' });

  const { number, title, imageUrls } = req.body;
  if (!number || !title) return res.status(400).json({ error: 'Chapter number and title required' });

  // images: uploaded files first, then URLs from body
  let images = [];
  if (req.files && req.files.length > 0) {
    images = req.files.map(f => `/uploads/${f.filename}`);
  }
  if (imageUrls) {
    const urls = Array.isArray(imageUrls) ? imageUrls : imageUrls.split('\n').map(s => s.trim()).filter(Boolean);
    images = images.concat(urls);
  }
  // base64 images sent in JSON body
  if (req.body.images) {
    const b64list = Array.isArray(req.body.images) ? req.body.images : JSON.parse(req.body.images);
    images = images.concat(b64list);
  }

  if (images.length === 0) return res.status(400).json({ error: 'At least one page image is required' });

  const chNum = parseInt(number);
  const chId  = `ch${chNum}_${Date.now()}`;

  // replace if same number
  all[idx].chapters = all[idx].chapters.filter(c => c.number !== chNum);
  all[idx].chapters.push({ id: chId, number: chNum, title, pages: images.length, images });
  all[idx].chapters.sort((a, b) => a.number - b.number);
  writeManga(all);
  res.status(201).json(all[idx].chapters.find(c => c.id === chId));
});

// DELETE /api/manga/:id/chapters/:chapterId
mangaRouter.delete('/:id/chapters/:chapterId', authRequired, authorOrAdmin, (req, res) => {
  const all = readManga();
  const idx = all.findIndex(m => m.id === parseInt(req.params.id));
  if (idx === -1) return res.status(404).json({ error: 'Manga not found' });
  if (req.user.role !== 'admin' && all[idx].authorId !== req.user.username)
    return res.status(403).json({ error: 'Not authorized' });

  const before = all[idx].chapters.length;
  all[idx].chapters = all[idx].chapters.filter(c => c.id !== req.params.chapterId);
  if (all[idx].chapters.length === before)
    return res.status(404).json({ error: 'Chapter not found' });
  writeManga(all);
  res.json({ success: true });
});

// GET /api/manga/:id/chapters/:chapterId
mangaRouter.get('/:id/chapters/:chapterId', (req, res) => {
  const manga = readManga().find(m => m.id === parseInt(req.params.id));
  if (!manga) return res.status(404).json({ error: 'Manga not found' });
  const chapter = manga.chapters.find(c => c.id === req.params.chapterId);
  if (!chapter) return res.status(404).json({ error: 'Chapter not found' });
  res.json(chapter);
});

app.use('/api/manga', mangaRouter);

// ────────────────────────────────────────────────────────
//  USER ROUTES
// ────────────────────────────────────────────────────────
const usersRouter = express.Router();
usersRouter.use(authRequired);

// GET /api/users  — admin only, list all users
usersRouter.get('/', adminOnly, (req, res) => {
  res.json(readUsers().map(safeUser));
});

// ── "me" endpoints (current user) ────────────────────────

// PUT /api/users/me  — update username | password | pfp | email
usersRouter.put('/me', async (req, res) => {
  const users = readUsers();
  const idx   = users.findIndex(u => u.username === req.user.username);
  if (idx === -1) return res.status(404).json({ error: 'User not found' });

  const { newUsername, currentPassword, newPassword, pfp, email } = req.body;

  // Username change
  if (newUsername) {
    if (newUsername.length < 3) return res.status(400).json({ error: 'Username too short' });
    if (!/^[a-zA-Z0-9_]+$/.test(newUsername)) return res.status(400).json({ error: 'Invalid characters in username' });
    if (users.find(u => u.username === newUsername && u.username !== req.user.username))
      return res.status(409).json({ error: 'Username already taken' });
    if (!currentPassword || !(await bcrypt.compare(currentPassword, users[idx].password)))
      return res.status(401).json({ error: 'Incorrect current password' });
    users[idx].username = newUsername;
  }

  // Password change
  if (newPassword) {
    if (!currentPassword || !(await bcrypt.compare(currentPassword, users[idx].password)))
      return res.status(401).json({ error: 'Incorrect current password' });
    if (newPassword.length < 6) return res.status(400).json({ error: 'New password too short' });
    users[idx].password = await bcrypt.hash(newPassword, 10);
  }

  // Profile picture (URL or base64)
  if (pfp !== undefined) users[idx].pfp = pfp;

  // Email
  if (email !== undefined) users[idx].email = email;

  writeUsers(users);

  // Issue a fresh token if username changed
  const finalUsername = users[idx].username;
  const token = (newUsername && newUsername !== req.user.username)
    ? jwt.sign({ username: finalUsername, role: users[idx].role }, JWT_SECRET, { expiresIn: JWT_EXPIRES })
    : null;

  res.json({ user: safeUser(users[idx]), ...(token ? { token } : {}) });
});

// DELETE /api/users/me  — delete own account
usersRouter.delete('/me', async (req, res) => {
  const { password } = req.body;
  const users = readUsers();
  const user  = users.find(u => u.username === req.user.username);
  if (!user) return res.status(404).json({ error: 'User not found' });
  if (!password || !(await bcrypt.compare(password, user.password)))
    return res.status(401).json({ error: 'Incorrect password' });
  writeUsers(users.filter(u => u.username !== req.user.username));
  res.json({ success: true });
});

// ── Bookmarks ─────────────────────────────────────────────

// GET /api/users/me/bookmarks
usersRouter.get('/me/bookmarks', (req, res) => {
  const user  = readUsers().find(u => u.username === req.user.username);
  if (!user) return res.status(404).json({ error: 'User not found' });
  const manga = readManga().filter(m => (user.bookmarks || []).includes(m.id));
  res.json({ bookmarks: user.bookmarks || [], manga });
});

// POST /api/users/me/bookmarks/:mangaId
usersRouter.post('/me/bookmarks/:mangaId', (req, res) => {
  const id    = parseInt(req.params.mangaId);
  const users = readUsers();
  const idx   = users.findIndex(u => u.username === req.user.username);
  if (idx === -1) return res.status(404).json({ error: 'User not found' });
  if (!users[idx].bookmarks) users[idx].bookmarks = [];
  if (!users[idx].bookmarks.includes(id)) {
    users[idx].bookmarks.push(id);
    // increment manga bookmark count
    const manga = readManga();
    const mIdx  = manga.findIndex(m => m.id === id);
    if (mIdx !== -1) { manga[mIdx].bookmarks = (manga[mIdx].bookmarks || 0) + 1; writeManga(manga); }
  }
  writeUsers(users);
  res.json({ bookmarks: users[idx].bookmarks });
});

// DELETE /api/users/me/bookmarks/:mangaId
usersRouter.delete('/me/bookmarks/:mangaId', (req, res) => {
  const id    = parseInt(req.params.mangaId);
  const users = readUsers();
  const idx   = users.findIndex(u => u.username === req.user.username);
  if (idx === -1) return res.status(404).json({ error: 'User not found' });
  const before = (users[idx].bookmarks || []).length;
  users[idx].bookmarks = (users[idx].bookmarks || []).filter(b => b !== id);
  if (users[idx].bookmarks.length < before) {
    const manga = readManga();
    const mIdx  = manga.findIndex(m => m.id === id);
    if (mIdx !== -1) { manga[mIdx].bookmarks = Math.max(0, (manga[mIdx].bookmarks || 1) - 1); writeManga(manga); }
  }
  writeUsers(users);
  res.json({ bookmarks: users[idx].bookmarks });
});

// ── History ───────────────────────────────────────────────

// GET /api/users/me/history
usersRouter.get('/me/history', (req, res) => {
  const user = readUsers().find(u => u.username === req.user.username);
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json(user.history || []);
});

// POST /api/users/me/history  — body: { mangaId, chapterId }
usersRouter.post('/me/history', (req, res) => {
  const { mangaId, chapterId } = req.body;
  if (!mangaId || !chapterId) return res.status(400).json({ error: 'mangaId and chapterId required' });
  const users = readUsers();
  const idx   = users.findIndex(u => u.username === req.user.username);
  if (idx === -1) return res.status(404).json({ error: 'User not found' });
  if (!users[idx].history) users[idx].history = [];
  users[idx].history = users[idx].history.filter(h => !(h.mangaId === mangaId && h.chapterId === chapterId));
  users[idx].history.unshift({ mangaId: parseInt(mangaId), chapterId, ts: Date.now() });
  if (users[idx].history.length > 100) users[idx].history = users[idx].history.slice(0, 100);
  writeUsers(users);
  res.json(users[idx].history);
});

// DELETE /api/users/me/history  — clears all history
usersRouter.delete('/me/history', (req, res) => {
  const users = readUsers();
  const idx   = users.findIndex(u => u.username === req.user.username);
  if (idx === -1) return res.status(404).json({ error: 'User not found' });
  users[idx].history = [];
  writeUsers(users);
  res.json({ success: true });
});

// ── Admin user management ─────────────────────────────────

// PUT /api/users/:username/role  — admin only
usersRouter.put('/:username/role', adminOnly, (req, res) => {
  const { role } = req.body;
  if (!['user','author','admin'].includes(role))
    return res.status(400).json({ error: 'Invalid role' });
  if (req.params.username === 'admin')
    return res.status(400).json({ error: 'Cannot change the root admin role' });
  const users = readUsers();
  const idx   = users.findIndex(u => u.username === req.params.username);
  if (idx === -1) return res.status(404).json({ error: 'User not found' });
  users[idx].role = role;
  writeUsers(users);
  res.json(safeUser(users[idx]));
});

// DELETE /api/users/:username  — admin only
usersRouter.delete('/:username', adminOnly, (req, res) => {
  if (req.params.username === 'admin')
    return res.status(400).json({ error: 'Cannot delete the root admin account' });
  const users = readUsers();
  if (!users.find(u => u.username === req.params.username))
    return res.status(404).json({ error: 'User not found' });
  writeUsers(users.filter(u => u.username !== req.params.username));
  res.json({ success: true });
});

app.use('/api/users', usersRouter);

// ────────────────────────────────────────────────────────
//  HEALTH CHECK
// ────────────────────────────────────────────────────────
app.get('/api/health', (req, res) => res.json({ status: 'ok', version: '1.0.0' }));

// ── Catch-all: serve frontend SPA ─────────────────────────
app.get('*', (req, res) => {
  const indexPath = path.join(__dirname, 'public', 'index.html');
  if (fs.existsSync(indexPath)) return res.sendFile(indexPath);
  res.status(404).json({ error: 'Not found' });
});

// ── Start ──────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`
╔══════════════════════════════════════╗
║   ZEONREADER  Backend  v1.0.0        ║
║   Running on  http://localhost:${PORT}   ║
╚══════════════════════════════════════╝

  API Endpoints:
  ─────────────────────────────────────
  POST   /api/auth/register
  POST   /api/auth/login
  GET    /api/auth/me

  GET    /api/manga            (list)
  POST   /api/manga            (create)
  GET    /api/manga/:id        (detail)
  PUT    /api/manga/:id        (update)
  DELETE /api/manga/:id        (delete)

  POST   /api/manga/:id/chapters
  DELETE /api/manga/:id/chapters/:chId

  GET    /api/users             (admin)
  PUT    /api/users/me          (update profile)
  DELETE /api/users/me          (delete account)
  PUT    /api/users/:u/role     (admin)
  DELETE /api/users/:u          (admin)

  GET    /api/users/me/bookmarks
  POST   /api/users/me/bookmarks/:mangaId
  DELETE /api/users/me/bookmarks/:mangaId

  GET    /api/users/me/history
  POST   /api/users/me/history
  DELETE /api/users/me/history

  GET    /api/health
  ─────────────────────────────────────
  Frontend  →  http://localhost:${PORT}
  `);
});
