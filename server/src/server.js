require('dotenv').config();
const express = require('express'), cors = require('cors'), bcrypt = require('bcryptjs');
const db = require('./db'), { sign, auth } = require('./auth');
const app = express();
app.get('/', (_q, r) => r.send('SigCafe API is running'));
app.use(cors({ origin: process.env.CORS_ORIGIN })); app.use(express.json());
const wrap = (fn) => (req, res) => fn(req, res).catch((e) => {
  console.error(e); res.status(e.code === 'ER_DUP_ENTRY' ? 409 : 500).json({ error: e.code === 'ER_DUP_ENTRY' ? 'Duplicate value' : 'Server error' });
});
const notify = (userID, reservationID, title, message, type = 'Info') =>
  db.query('INSERT INTO Notifications (userID,reservationID,title,message,type) VALUES (?,?,?,?,?)', [userID, reservationID, title, message, type]);

// ---------- AUTH ----------
app.post('/api/auth/register', wrap(async (req, res) => {
  const { username, password, fullName, email, phoneNumber } = req.body;
  if (!username || !password || !fullName || !email) return res.status(400).json({ error: 'Missing fields' });
  if (password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters' });
  const [r] = await db.query('INSERT INTO Users (username,password,fullName,email,phoneNumber,role) VALUES (?,?,?,?,?,"Customer")',
    [username, await bcrypt.hash(password, 10), fullName, email, phoneNumber || null]);
  res.status(201).json({ userID: r.insertId });
}));

app.post('/api/auth/login', wrap(async (req, res) => {
  const { identifier, password, role } = req.body;           // identifier = username or email, role = login-role dropdown
  const [[u]] = await db.query('SELECT * FROM Users WHERE (username=? OR email=?) AND isActive=1', [identifier, identifier]);
  if (!u || !(await bcrypt.compare(password || '', u.password)) || (role && role !== u.role))
    return res.status(401).json({ error: 'Invalid credentials' });
  delete u.password; res.json({ token: sign(u), user: u });
}));

// ---------- STUDY TABLES ----------
// Live status: Maintenance > Occupied (checked in, not out) > Reserved (booking covers now) > Available
app.get('/api/tables', auth(), wrap(async (req, res) => {
  const [rows] = await db.query(`
    SELECT t.*, CASE
      WHEN t.status='Maintenance' THEN 'Maintenance'
      WHEN EXISTS (SELECT 1 FROM Reservations r JOIN CheckInOut c ON c.reservationID=r.reservationID
                   WHERE r.tableID=t.tableID AND c.checkOutTime IS NULL AND c.noShow=0) THEN 'Occupied'
      WHEN EXISTS (SELECT 1 FROM Reservations r WHERE r.tableID=t.tableID AND r.status IN ('Pending','Confirmed')
                   AND r.reservationDate=CURDATE() AND CURTIME() BETWEEN r.startTime AND r.endTime) THEN 'Reserved'
      ELSE 'Available' END AS liveStatus
    FROM StudyTables t ORDER BY t.tableNumber`);
  res.json(rows);
}));
app.post('/api/tables', auth('Admin'), wrap(async (req, res) => {
  const { tableNumber, capacity, location, hasPowerOutlet } = req.body;
  if (!(capacity >= 1 && capacity <= 10)) return res.status(400).json({ error: 'Capacity must be 1-10' });
  const [r] = await db.query('INSERT INTO StudyTables (tableNumber,capacity,location,hasPowerOutlet) VALUES (?,?,?,?)',
    [tableNumber, capacity, location || null, !!hasPowerOutlet]);
  res.status(201).json({ tableID: r.insertId });
}));
app.put('/api/tables/:id', auth('Admin'), wrap(async (req, res) => {
  const { tableNumber, capacity, status, location, hasPowerOutlet } = req.body;
  await db.query(`UPDATE StudyTables SET tableNumber=COALESCE(?,tableNumber), capacity=COALESCE(?,capacity),
    status=COALESCE(?,status), location=COALESCE(?,location), hasPowerOutlet=COALESCE(?,hasPowerOutlet) WHERE tableID=?`,
    [tableNumber ?? null, capacity ?? null, status ?? null, location ?? null, hasPowerOutlet ?? null, req.params.id]);
  res.json({ ok: true });
}));
app.delete('/api/tables/:id', auth('Admin'), wrap(async (req, res) => {
  await db.query('DELETE FROM StudyTables WHERE tableID=?', [req.params.id]); res.json({ ok: true });
}));

// ---------- RESERVATIONS ----------
const RES_SELECT = `SELECT r.*, t.tableNumber, u.fullName AS customerName,
  (SELECT COUNT(*) FROM CheckInOut c WHERE c.reservationID=r.reservationID AND c.checkOutTime IS NULL) AS checkedIn FROM Reservations r
  JOIN StudyTables t ON t.tableID=r.tableID JOIN Users u ON u.userID=r.userID`;

app.get('/api/reservations', auth(), wrap(async (req, res) => {
  const where = [], p = [];
  if (req.user.role === 'Customer') { where.push('r.userID=?'); p.push(req.user.userID); }
  if (req.query.date) { where.push('r.reservationDate=?'); p.push(req.query.date); }
  if (req.query.status) { where.push('r.status=?'); p.push(req.query.status); }
  const [rows] = await db.query(`${RES_SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY r.reservationDate DESC, r.startTime`, p);
  res.json(rows);
}));

// Validates rules + double-booking check; used for create and modify
async function validateBooking(b, ignoreID = 0) {
  const { tableID, reservationDate, startTime, endTime, numberOfGuests } = b;
  if (!tableID || !reservationDate || !startTime || !endTime || !(numberOfGuests >= 1)) return 'Missing or invalid fields';
  if (endTime <= startTime) return 'End time must be after start time';
  if (reservationDate < new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' })) return 'Date cannot be in the past';
  const [[t]] = await db.query('SELECT capacity,status FROM StudyTables WHERE tableID=?', [tableID]);
  if (!t) return 'Table not found';
  if (t.status === 'Maintenance') return 'Table is under maintenance';
  if (numberOfGuests > t.capacity) return `Table seats only ${t.capacity}`;
  const [[c]] = await db.query(`SELECT COUNT(*) n FROM Reservations WHERE tableID=? AND reservationDate=? AND reservationID<>?
    AND status IN ('Pending','Confirmed') AND startTime<? AND endTime>?`, [tableID, reservationDate, ignoreID, endTime, startTime]);
  return c.n ? 'Table is already booked for that time' : null;
}

app.post('/api/reservations', auth('Customer'), wrap(async (req, res) => {
  const err = await validateBooking(req.body); if (err) return res.status(409).json({ error: err });
  const b = req.body;
  const [r] = await db.query(`INSERT INTO Reservations (userID,tableID,reservationDate,startTime,endTime,numberOfGuests,specialRequests)
    VALUES (?,?,?,?,?,?,?)`, [req.user.userID, b.tableID, b.reservationDate, b.startTime, b.endTime, b.numberOfGuests, b.specialRequests || null]);
  const [staff] = await db.query("SELECT userID FROM Users WHERE role IN ('Staff','Admin') AND isActive=1");
  await Promise.all(staff.map((s) => notify(s.userID, r.insertId, 'New reservation', `Reservation #${r.insertId} awaits approval`, 'Reminder')));
  res.status(201).json({ reservationID: r.insertId, status: 'Pending' });   // = reservation confirmation
}));

app.put('/api/reservations/:id', auth('Customer'), wrap(async (req, res) => {   // modify only while Pending
  const [[r]] = await db.query('SELECT * FROM Reservations WHERE reservationID=? AND userID=?', [req.params.id, req.user.userID]);
  if (!r) return res.status(404).json({ error: 'Not found' });
  if (r.status !== 'Pending') return res.status(409).json({ error: 'Only pending reservations can be modified' });
  const b = { ...r, ...req.body }; const err = await validateBooking(b, r.reservationID);
  if (err) return res.status(409).json({ error: err });
  await db.query(`UPDATE Reservations SET tableID=?,reservationDate=?,startTime=?,endTime=?,numberOfGuests=?,specialRequests=? WHERE reservationID=?`,
    [b.tableID, b.reservationDate, b.startTime, b.endTime, b.numberOfGuests, b.specialRequests, r.reservationID]);
  res.json({ ok: true });
}));

// Staff: Confirmed / Rejected / Cancelled. Customer: Cancelled (own, Pending or Confirmed).
app.patch('/api/reservations/:id/status', auth(), wrap(async (req, res) => {
  const { status } = req.body, isStaff = req.user.role !== 'Customer';
  if (!['Confirmed', 'Rejected', 'Cancelled'].includes(status)) return res.status(400).json({ error: 'Invalid status' });
  if (!isStaff && status !== 'Cancelled') return res.status(403).json({ error: 'Access denied' });
  const [[r]] = await db.query('SELECT * FROM Reservations WHERE reservationID=?', [req.params.id]);
  if (!r || (!isStaff && r.userID !== req.user.userID)) return res.status(404).json({ error: 'Not found' });
  if (!['Pending', 'Confirmed'].includes(r.status)) return res.status(409).json({ error: `Already ${r.status}` });
  if (status === 'Confirmed' && r.status !== 'Pending') return res.status(409).json({ error: 'Not pending' });
  await db.query('UPDATE Reservations SET status=? WHERE reservationID=?', [status, r.reservationID]);
  if (isStaff) await notify(r.userID, r.reservationID, `Reservation ${status}`, `Your reservation #${r.reservationID} was ${status.toLowerCase()}.`,
    status === 'Confirmed' ? 'Approval' : status === 'Rejected' ? 'Rejection' : 'Info');
  res.json({ ok: true });
}));

// ---------- CHECK-IN / CHECK-OUT ----------
app.post('/api/reservations/:id/checkin', auth('Staff', 'Admin'), wrap(async (req, res) => {
  const [[r]] = await db.query('SELECT status FROM Reservations WHERE reservationID=?', [req.params.id]);
  if (!r || r.status !== 'Confirmed') return res.status(409).json({ error: 'Reservation must be Confirmed' });
  const [[open]] = await db.query('SELECT 1 x FROM CheckInOut WHERE reservationID=? LIMIT 1', [req.params.id]);
  if (open) return res.status(409).json({ error: 'Already checked in' });
  await db.query('INSERT INTO CheckInOut (reservationID,checkedInBy) VALUES (?,?)', [req.params.id, req.user.userID]);
  res.status(201).json({ ok: true });
}));
app.post('/api/reservations/:id/checkout', auth('Staff', 'Admin'), wrap(async (req, res) => {
  const [u] = await db.query('UPDATE CheckInOut SET checkOutTime=NOW() WHERE reservationID=? AND checkOutTime IS NULL', [req.params.id]);
  if (!u.affectedRows) return res.status(409).json({ error: 'Not currently checked in' });
  await db.query("UPDATE Reservations SET status='Completed' WHERE reservationID=?", [req.params.id]);
  res.json({ ok: true });
}));

// ---------- REPORTS ----------
const RANGE = { Daily: 'CURDATE()', Weekly: 'DATE_SUB(CURDATE(), INTERVAL 6 DAY)', Monthly: 'DATE_SUB(CURDATE(), INTERVAL 29 DAY)' };
app.get('/api/reports/summary', auth('Admin', 'Staff'), wrap(async (req, res) => {
  const type = RANGE[req.query.type] ? req.query.type : 'Daily', from = RANGE[type];
  const [[tot]] = await db.query(`SELECT COUNT(*) total, SUM(status='Completed') completed, SUM(status IN ('Cancelled','Rejected')) cancelledOrRejected
    FROM Reservations WHERE reservationDate BETWEEN ${from} AND CURDATE()`);
  const [peak] = await db.query(`SELECT HOUR(startTime) hour, COUNT(*) bookings FROM Reservations
    WHERE reservationDate BETWEEN ${from} AND CURDATE() AND status IN ('Confirmed','Completed') GROUP BY hour ORDER BY bookings DESC LIMIT 3`);
  const [[tables]] = await db.query('SELECT COUNT(*) n FROM StudyTables');
  const [[used]] = await db.query(`SELECT COUNT(DISTINCT tableID) n FROM Reservations WHERE reservationDate BETWEEN ${from} AND CURDATE() AND status IN ('Confirmed','Completed')`);
  res.json({ type, ...tot, peakHours: peak, tableUtilization: tables.n ? Math.round((used.n / tables.n) * 100) : 0 });
}));
// Logs a generated report (the actual PDF/Excel file export is left for the team to add)
app.post('/api/reports', auth('Admin'), wrap(async (req, res) => {
  const { reportType, fileFormat } = req.body;
  const [r] = await db.query('INSERT INTO Reports (generatedBy,reportType,fileFormat) VALUES (?,?,?)', [req.user.userID, reportType, fileFormat]);
  res.status(201).json({ reportID: r.insertId });
}));
app.get('/api/reports', auth('Admin'), wrap(async (_q, res) => { const [r] = await db.query('SELECT * FROM Reports ORDER BY generatedAt DESC'); res.json(r); }));

// ---------- NOTIFICATIONS ----------
app.get('/api/notifications', auth(), wrap(async (req, res) => {
  const [r] = await db.query('SELECT * FROM Notifications WHERE userID=? ORDER BY createdAt DESC LIMIT 50', [req.user.userID]); res.json(r);
}));
app.patch('/api/notifications/:id/read', auth(), wrap(async (req, res) => {
  await db.query('UPDATE Notifications SET isRead=1 WHERE notificationID=? AND userID=?', [req.params.id, req.user.userID]); res.json({ ok: true });
}));

// ---------- USER MANAGEMENT (Admin) ----------
app.get('/api/users', auth('Admin'), wrap(async (_q, res) => {
  const [r] = await db.query('SELECT userID,username,fullName,email,role,phoneNumber,isActive,createdAt FROM Users ORDER BY role,fullName'); res.json(r);
}));
app.post('/api/users', auth('Admin'), wrap(async (req, res) => {       // "+ Add New Staff Member"
  const { username, password, fullName, email, role = 'Staff', phoneNumber } = req.body;
  if (!['Staff', 'Admin'].includes(role) || !password || password.length < 8) return res.status(400).json({ error: 'Invalid role or password' });
  const [r] = await db.query('INSERT INTO Users (username,password,fullName,email,role,phoneNumber) VALUES (?,?,?,?,?,?)',
    [username, await bcrypt.hash(password, 10), fullName, email, role, phoneNumber || null]);
  res.status(201).json({ userID: r.insertId });
}));
app.put('/api/users/:id', auth('Admin'), wrap(async (req, res) => {
  const { fullName, email, role, phoneNumber, isActive } = req.body;
  await db.query(`UPDATE Users SET fullName=COALESCE(?,fullName),email=COALESCE(?,email),role=COALESCE(?,role),
    phoneNumber=COALESCE(?,phoneNumber),isActive=COALESCE(?,isActive) WHERE userID=?`,
    [fullName ?? null, email ?? null, role ?? null, phoneNumber ?? null, isActive ?? null, req.params.id]);
  res.json({ ok: true });
}));

app.listen(process.env.PORT || 4000, () => console.log('SigCafe API running'));
