# SigCafe — Study Space Reservation and Management System (React + Express + MySQL)

1. **Database:** run `server/database/schema.sql` in MySQL.
2. **Server:** `cd server`, copy `.env.example` to `.env` (set DB_PASSWORD, JWT_SECRET), then `npm install`, `npm run seed`, `npm start` (port 4000).
3. **Client:** `cd client`, `npm install`, `npm run dev`, then open http://localhost:5173
   (Vite proxies /api to port 4000, so no CORS setup is needed).

Demo logins (after seeding, password `password123`): admin / staff / alex.
