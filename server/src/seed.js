// npm run seed -> sets the password of every sample user to "password123" (run once after importing schema.sql)
require('dotenv').config();
const bcrypt = require('bcryptjs'), db = require('./db');
(async () => {
  const h = await bcrypt.hash('password123', 10);
  const [r] = await db.query("UPDATE Users SET password=? WHERE password='RESET_ME'", [h]);
  console.log('Passwords set for', r.affectedRows, 'users'); process.exit(0);
})();
