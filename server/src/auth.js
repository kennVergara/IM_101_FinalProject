const jwt = require('jsonwebtoken');
const sign = (u) => jwt.sign({ userID: u.userID, role: u.role }, process.env.JWT_SECRET, { expiresIn: '8h' });
function auth(...roles) {            // auth() = any logged-in user; auth('Staff','Admin') = those roles only
  return (req, res, next) => {
    const t = (req.headers.authorization || '').replace('Bearer ', '');
    try { req.user = jwt.verify(t, process.env.JWT_SECRET); } catch { return res.status(401).json({ error: 'Not logged in' }); }
    if (roles.length && !roles.includes(req.user.role)) return res.status(403).json({ error: 'Access denied' });
    next();
  };
}
module.exports = { sign, auth };
