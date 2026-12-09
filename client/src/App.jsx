import { useState, useEffect, useCallback } from 'react';

let token = localStorage.getItem('token');
async function api(path, method = 'GET', body) {
  const res = await fetch('/api' + path, {
    method, headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) },
    body: body && JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}
const hm = (t) => t.slice(0, 5);
const today = () => new Date().toLocaleDateString('en-CA');

export default function App() {
  const [user, setUser] = useState(() => JSON.parse(localStorage.getItem('user') || 'null'));
  const login = (t, u) => { token = t; localStorage.setItem('token', t); localStorage.setItem('user', JSON.stringify(u)); setUser(u); };
  const logout = () => { token = null; localStorage.clear(); setUser(null); };
  if (!user) return <Auth onLogin={login} />;
  const View = { Customer: Customer, Staff: Staff, Admin: Admin }[user.role];
  return (
    <>
      <div className="top"><span>Welcome, {user.fullName}</span>
        <span><span className="pill">{user.role} Access</span><button onClick={logout}>Logout</button></span></div>
      <View user={user} />
    </>
  );
}

function Auth({ onLogin }) {
  const [reg, setReg] = useState(false), [f, setF] = useState({ role: 'Customer' }), [msg, setMsg] = useState({});
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault(); setMsg({});
    try {
      if (reg) { await api('/auth/register', 'POST', f); setReg(false); setMsg({ ok: 'Account created. Please sign in.' }); }
      else { const d = await api('/auth/login', 'POST', { identifier: f.identifier, password: f.password, role: f.role }); onLogin(d.token, d.user); }
    } catch (er) { setMsg({ err: er.message }); }
  };
  return (
    <div className="center"><form className="box" onSubmit={submit}>
      <div className="brand"><span className="logo">SIG</span>SIGCafe System</div>
      {reg ? <>
        <label>Full Name</label><input required onChange={set('fullName')} />
        <label>Username</label><input required onChange={set('username')} />
        <label>Email</label><input type="email" required onChange={set('email')} />
        <label>Phone (optional)</label><input onChange={set('phoneNumber')} />
      </> : <>
        <label>Username or Email</label><input required onChange={set('identifier')} />
        <label>Login Role</label>
        <select value={f.role} onChange={set('role')}><option>Customer</option><option>Staff</option><option>Admin</option></select>
      </>}
      <label>Password</label><input type="password" required minLength={reg ? 8 : 1} onChange={set('password')} />
      <button className="btn">{reg ? 'Create Account' : 'Sign In'}</button>
      {msg.err && <div className="err">{msg.err}</div>}{msg.ok && <div className="ok">{msg.ok}</div>}
      <p style={{ textAlign: 'center', fontSize: 13 }}>
        <button type="button" className="link" onClick={() => setReg(!reg)}>{reg ? 'Back to sign in' : 'Don\'t have an account? Register as Customer'}</button></p>
    </form></div>
  );
}

const Seats = ({ tables }) => (
  <>
    <div className="seats">{tables.map((t) => (
      <div key={t.tableID} className={'seat ' + t.liveStatus}>{t.tableNumber}<br />{t.liveStatus === 'Available' ? 'Free' : t.liveStatus}</div>))}</div>
    <div className="legend">■ Available (Green) &nbsp;■ Occupied (Red) &nbsp;■ Reserved (Yellow)</div>
  </>
);

function Customer() {
  const [tables, setTables] = useState([]), [mine, setMine] = useState([]), [notes, setNotes] = useState([]);
  const [f, setF] = useState({ reservationDate: today(), startTime: '14:00', endTime: '16:00', numberOfGuests: 2 }), [msg, setMsg] = useState({});
  const load = useCallback(async () => {
    const [t, r, n] = await Promise.all([api('/tables'), api('/reservations'), api('/notifications')]);
    setTables(t); setMine(r); setNotes(n);
    setF((p) => ({ ...p, tableID: p.tableID || t.find((x) => x.status !== 'Maintenance')?.tableID }));
  }, []);
  useEffect(() => { load(); const i = setInterval(load, 15000); return () => clearInterval(i); }, [load]);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault(); setMsg({});
    try { await api('/reservations', 'POST', { ...f, tableID: +f.tableID, numberOfGuests: +f.numberOfGuests }); setMsg({ ok: 'Reservation submitted — waiting for approval.' }); load(); }
    catch (er) { setMsg({ err: er.message }); }
  };
  const cancel = async (id) => { try { await api(`/reservations/${id}/status`, 'PATCH', { status: 'Cancelled' }); load(); } catch (e) { setMsg({ err: e.message }); } };
  const modify = async (r) => {
    const d = prompt('New date (YYYY-MM-DD):', r.reservationDate), s = prompt('Start time (HH:MM):', hm(r.startTime)), e = prompt('End time (HH:MM):', hm(r.endTime));
    if (d && s && e) try { await api('/reservations/' + r.reservationID, 'PUT', { reservationDate: d, startTime: s, endTime: e }); load(); } catch (er) { setMsg({ err: er.message }); }
  };
  return (
    <div className="wrap">
      <div className="grid2">
        <div><h3>Live Seat Map</h3><Seats tables={tables} /></div>
        <form onSubmit={submit}><h3>Create New Reservation</h3>
          <label>Select Table</label>
          <select value={f.tableID || ''} onChange={set('tableID')}>{tables.filter((t) => t.status !== 'Maintenance').map((t) =>
            <option key={t.tableID} value={t.tableID}>{t.tableNumber} ({t.capacity} seats) - {t.liveStatus}</option>)}</select>
          <label>Reservation Date</label><input type="date" min={today()} value={f.reservationDate} onChange={set('reservationDate')} required />
          <label>Start Time</label><input type="time" value={f.startTime} onChange={set('startTime')} required />
          <label>End Time</label><input type="time" value={f.endTime} onChange={set('endTime')} required />
          <label>Number of Guests</label><input type="number" min="1" value={f.numberOfGuests} onChange={set('numberOfGuests')} required />
          <button className="btn">Submit Reservation</button>
          {msg.err && <div className="err">{msg.err}</div>}{msg.ok && <div className="ok">{msg.ok}</div>}
        </form>
      </div>
      <hr style={{ margin: '28px 0', borderColor: '#e3d9cc' }} />
      <h3>My Reservations</h3>
      {mine.length === 0 && <p>No reservations yet.</p>}
      {mine.map((r) => (
        <div className="row" key={r.reservationID}>
          <div><b>{r.reservationDate} · {hm(r.startTime)} - {hm(r.endTime)}</b><br />Table {r.tableNumber}</div>
          <span className={'badge ' + r.status}>{r.status}</span>
          <span>{r.status === 'Pending' && <button className="link" onClick={() => modify(r)}>Modify</button>}{' '}
            {['Pending', 'Confirmed'].includes(r.status) && <button className="link" onClick={() => cancel(r.reservationID)}>Cancel</button>}</span>
        </div>))}
      {notes.length > 0 && <><h3 style={{ marginTop: 24 }}>Notifications</h3>
        {notes.slice(0, 5).map((n) => <div className="row" key={n.notificationID}><span><b>{n.title}</b> — {n.message}</span></div>)}</>}
    </div>
  );
}

function Staff() {
  const [list, setList] = useState([]), [q, setQ] = useState(''), [err, setErr] = useState('');
  const load = useCallback(async () => setList(await api('/reservations?date=' + today())), []);
  useEffect(() => { load(); const i = setInterval(load, 15000); return () => clearInterval(i); }, [load]);
  const act = async (path, method, body) => { setErr(''); try { await api(path, method, body); load(); } catch (e) { setErr(e.message); } };
  const pending = list.filter((r) => r.status === 'Pending');
  const active = list.filter((r) => r.status === 'Confirmed' && r.customerName.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="wrap">
      {err && <div className="err">{err}</div>}
      <div className="grid2">
        <div className="panel"><h3 className="hd">Pending Reservation Requests</h3>
          {pending.length === 0 && <p>No pending requests for today.</p>}
          {pending.map((r) => (
            <div className="row" key={r.reservationID}><span><b>{r.customerName}</b><br />Table {r.tableNumber} · {hm(r.startTime)} - {hm(r.endTime)}</span>
              <span><button className="sm" onClick={() => act(`/reservations/${r.reservationID}/status`, 'PATCH', { status: 'Confirmed' })}>Approve</button>
                <button className="sm red" onClick={() => act(`/reservations/${r.reservationID}/status`, 'PATCH', { status: 'Rejected' })}>Reject</button></span></div>))}
        </div>
        <div className="panel"><h3 className="hd">Active Occupancy & Check-in/out</h3>
          <label>Search Reservation by Name</label><input placeholder="Type customer name..." value={q} onChange={(e) => setQ(e.target.value)} />
          <div style={{ height: 12 }} />
          {active.map((r) => (
            <div className="row" key={r.reservationID}><span><b>{r.customerName}</b><br />Table {r.tableNumber} · {hm(r.startTime)} - {hm(r.endTime)}</span>
              {r.checkedIn ? <button className="sm" onClick={() => act(`/reservations/${r.reservationID}/checkout`, 'POST')}>Check-out</button>
                : <button className="sm" onClick={() => act(`/reservations/${r.reservationID}/checkin`, 'POST')}>Check-in</button>}</div>))}
        </div>
      </div>
      <div className="panel" style={{ maxWidth: 520 }}><h3 className="hd">Today's Reservation Timeline</h3>
        {list.filter((r) => ['Pending', 'Confirmed', 'Completed'].includes(r.status)).sort((a, b) => a.startTime.localeCompare(b.startTime)).map((r) => (
          <div key={r.reservationID} style={{ padding: '8px 0', borderBottom: '1px solid #eee' }}>
            {hm(r.startTime)} - {hm(r.endTime)} → Table {r.tableNumber} ({r.customerName}) {r.status === 'Pending' && 'Pending'}</div>))}
      </div>
    </div>
  );
}

function Admin() {
  const [tab, setTab] = useState('Dashboard'), [tables, setTables] = useState([]), [users, setUsers] = useState([]);
  const [type, setType] = useState('Daily'), [sum, setSum] = useState(null), [msg, setMsg] = useState('');
  const load = useCallback(async () => { setTables(await api('/tables')); setUsers(await api('/users')); }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { api('/reports/summary?type=' + type).then(setSum).catch(() => {}); }, [type]);
  const run = async (fn) => { try { await fn(); await load(); setMsg(''); } catch (e) { setMsg(e.message); } };
  const addTable = () => { const n = prompt('Table number (e.g. T09):'), c = prompt('Capacity (1-10):'); n && c && run(() => api('/tables', 'POST', { tableNumber: n, capacity: +c })); };
  const editTable = (t) => { const c = prompt('Capacity:', t.capacity), s = prompt('Status (Available / Maintenance):', t.status); c && s && run(() => api('/tables/' + t.tableID, 'PUT', { capacity: +c, status: s })); };
  const delTable = (t) => confirm('Delete ' + t.tableNumber + '?') && run(() => api('/tables/' + t.tableID, 'DELETE'));
  const addStaff = () => { const fullName = prompt('Full name:'), username = prompt('Username:'), email = prompt('Email:'), password = prompt('Password (min 8 chars):');
    fullName && run(() => api('/users', 'POST', { fullName, username, email, password, role: 'Staff' })); };
  const editUser = (u) => { const role = prompt('Role (Customer / Staff / Admin):', u.role); role && run(() => api('/users/' + u.userID, 'PUT', { role })); };
  const delUser = (u) => confirm('Delete ' + u.email + '? Their reservations are deleted too.') && run(() => api('/users/' + u.userID, 'DELETE'));
  const expire = () => run(async () => { const r = await api('/reservations/expire', 'POST'); setMsg(r.expired + ' stale pending request(s) cancelled.'); });
  const toggle = (u) => run(() => api('/users/' + u.userID, 'PUT', { isActive: u.isActive ? 0 : 1 }));
  const gen = (fileFormat) => run(async () => { await api('/reports', 'POST', { reportType: type, fileFormat }); setMsg('Report logged (' + fileFormat + ').'); });
  const show = (n) => tab === 'Dashboard' || tab === n;
  return (
    <div className="admin">
      <div className="side">{['Dashboard', 'Manage Tables', 'Reports', 'User Management'].map((t) =>
        <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{t}</button>)}</div>
      <div className="panel">
        {msg && <div className="err">{msg}</div>}
        {tab === 'Dashboard' && <p><button className="sm" style={{ margin: 0 }} onClick={expire}>Cancel stale pending requests</button></p>}
        {show('Manage Tables') && <><h3>Manage Study Spaces / Tables</h3>
          <div className="chips">{tables.map((t) => <span className={'chip ' + (t.status === 'Maintenance' ? 'Occupied' : '')} key={t.tableID}>
            {t.tableNumber} ({t.capacity}) <button className="link" onClick={() => editTable(t)}>Edit</button> <button className="link" onClick={() => delTable(t)}>Del</button></span>)}</div>
          <button className="sm" style={{ margin: 0 }} onClick={addTable}>+ Add New Table</button><hr style={{ margin: '24px 0' }} /></>}
        {show('Reports') && <><h3>Report Generation</h3>
          <select style={{ width: 180 }} value={type} onChange={(e) => setType(e.target.value)}><option>Daily</option><option>Weekly</option><option>Monthly</option></select>
          <button className="sm" onClick={() => gen('PDF')}>Generate PDF</button><button className="sm" onClick={() => gen('Excel')}>Generate Excel</button>
          {sum && <div className="summary"><b>Preview Summary ({sum.type})</b><br />Total Reservations: {sum.total} | Peak Hour: {sum.peakHour != null ? sum.peakHour + ':00' : '—'} | Table Utilization: {sum.tableUtilization}%</div>}
          <hr style={{ margin: '24px 0' }} /></>}
        {show('User Management') && <><h3>User Management</h3>
          {users.map((u) => <div className="row" key={u.userID} style={{ opacity: u.isActive ? 1 : 0.5 }}><span>{u.email} — {u.role}</span>
            <span><button className="sm" onClick={() => editUser(u)}>Edit</button><button className="sm red" onClick={() => toggle(u)}>{u.isActive ? 'Deactivate' : 'Activate'}</button><button className="sm red" onClick={() => delUser(u)}>Delete</button></span></div>)}
          <button className="sm" style={{ margin: 0 }} onClick={addStaff}>+ Add New Staff Member</button></>}
      </div>
    </div>
  );
}
