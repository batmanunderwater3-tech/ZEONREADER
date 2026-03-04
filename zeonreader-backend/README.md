# ZeonReader Backend

A Node.js + Express REST API for the ZeonReader manga platform.

## Quick Start

```bash
# 1 — Install dependencies
npm install

# 2 — Start the server
npm start

# Development (auto-reload on save)
npm run dev
```

Open **http://localhost:3000** in your browser.

---

## Default Accounts

| Username | Password  | Role   |
|----------|-----------|--------|
| admin    | admin123  | Admin  |
| user     | password  | User   |
| author   | author123 | Author |

> ⚠️ Change these in production!

---

## Project Structure

```
zeonreader-backend/
├── server.js          ← Express server + all API routes
├── package.json
├── data/              ← Auto-created on first run
│   ├── manga.json     ← All manga / chapter data
│   └── users.json     ← User accounts (bcrypt-hashed passwords)
├── uploads/           ← Uploaded chapter images
└── public/
    └── index.html     ← Frontend SPA (auto-served at /)
```

---

## API Reference

### Auth

| Method | Endpoint            | Auth    | Body                       |
|--------|---------------------|---------|----------------------------|
| POST   | /api/auth/register  | —       | username, password, email? |
| POST   | /api/auth/login     | —       | username, password         |
| GET    | /api/auth/me        | Bearer  | —                          |

### Manga

| Method | Endpoint                        | Auth          | Notes                      |
|--------|---------------------------------|---------------|----------------------------|
| GET    | /api/manga                      | —             | ?type= ?genre= ?search=    |
| GET    | /api/manga/:id                  | —             | Full detail + chapters     |
| POST   | /api/manga                      | author/admin  | Create series              |
| PUT    | /api/manga/:id                  | author/admin  | Update metadata            |
| DELETE | /api/manga/:id                  | author/admin  | Delete series              |
| POST   | /api/manga/:id/chapters         | author/admin  | Add chapter (upload/URL)   |
| DELETE | /api/manga/:id/chapters/:chId   | author/admin  | Delete chapter             |
| GET    | /api/manga/:id/chapters/:chId   | —             | Get single chapter         |

### Users

| Method | Endpoint                   | Auth    | Notes                    |
|--------|----------------------------|---------|--------------------------|
| GET    | /api/users                 | admin   | List all users           |
| PUT    | /api/users/me              | Bearer  | Update profile/password  |
| DELETE | /api/users/me              | Bearer  | Delete own account       |
| PUT    | /api/users/:u/role         | admin   | Set user role            |
| DELETE | /api/users/:u              | admin   | Delete any user          |

### Bookmarks & History

| Method | Endpoint                          | Auth   |
|--------|-----------------------------------|--------|
| GET    | /api/users/me/bookmarks           | Bearer |
| POST   | /api/users/me/bookmarks/:mangaId  | Bearer |
| DELETE | /api/users/me/bookmarks/:mangaId  | Bearer |
| GET    | /api/users/me/history             | Bearer |
| POST   | /api/users/me/history             | Bearer |
| DELETE | /api/users/me/history             | Bearer |

---

## Environment Variables

| Variable    | Default        | Description               |
|-------------|----------------|---------------------------|
| PORT        | 3000           | Server port               |
| JWT_SECRET  | (hardcoded)    | **Change this in prod!**  |

```bash
JWT_SECRET=my-super-secret PORT=8080 node server.js
```

---

## Uploading Chapter Pages

Chapter pages can be sent as:

1. **Base64** — JSON body `{ images: ["data:image/jpeg;base64,..."] }`
2. **URLs** — JSON body `{ imageUrls: "https://..." }` (newline-separated)
3. **File upload** — `multipart/form-data` with field `pages` (files saved to `/uploads/`)

The frontend uses option 1 (base64) by default.

---

## Production Notes

- Replace flat JSON files with a real database (MongoDB / PostgreSQL / SQLite)
- Set a strong `JWT_SECRET` environment variable
- Add rate limiting (`express-rate-limit`)
- Serve behind nginx with HTTPS
- Store images on a CDN instead of base64
