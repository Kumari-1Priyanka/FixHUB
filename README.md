# FixHub

FixHub is a MERN stack crowdsourcing application for structured problem-solving through community collaboration.

## Features

- User registration and login with JWT
- User and Administrator roles
- Create, search, and view problems
- Add solutions to problems
- Upvote and downvote solutions
- Mark one verified Best Solution
- Admin dashboard statistics
- Responsive React interface

## Run

First install the packages:

```bash
npm install --prefix server
npm install --prefix client
```

On Windows, you can also run `install-and-start.bat`.

MongoDB is optional for demo. If MongoDB is not running, the backend starts in memory mode.

Demo login accounts:

```text
Admin: admin@fixhub.com / admin123
User: user@fixhub.com / user123
```

Backend:

```bash
cd server
npm run dev
```

Frontend:

```bash
cd client
npm run dev
```

Frontend URL: `http://localhost:5173`
Backend URL: `http://localhost:5000`

For permanent database storage, start MongoDB first or paste a MongoDB Atlas URL into `server/.env`.
