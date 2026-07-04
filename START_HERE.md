# FixHub Start Guide

If the code is not running, it is usually one of these things:

1. Node packages are not installed.
2. The backend and frontend were not started in separate terminals.
3. Another app is already using port `5000` or `5173`.

MongoDB is optional for demo. If MongoDB is not running, the backend automatically starts in memory mode so the project can still be shown in college.

## Step 1: Install packages

Open a terminal in the `fixhub` folder and run:

```bash
npm install --prefix server
npm install --prefix client
```

On Windows, you can also run `install-and-start.bat`.

## Step 2: Start backend

```bash
cd server
npm run dev
```

Demo login accounts:

```text
Admin: admin@fixhub.com / admin123
User: user@fixhub.com / user123
```

## Step 3: Start frontend

Open another terminal:

```bash
cd client
npm run dev
```

Open `http://localhost:5173` in your browser.

## Optional: Use MongoDB

For permanent storage, start local MongoDB or replace `MONGO_URI` in `server/.env` with your MongoDB Atlas URL.

Local MongoDB URL:

```text
mongodb://127.0.0.1:27017/fixhub
```
