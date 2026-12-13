// npm run seed  -> creates demo Admin / Staff / Customer accounts (password: password123)
require('dotenv').config();
const bcrypt = require('bcryptjs'), db = require('./db');
(async () => {
  const h = await bcrypt.hash('password123', 10);
  await db.query(`INSERT IGNORE INTO Users (username,password,fullName,email,role) VALUES
    ('admin',?,'Admin User','admin@sigcafe.com','Admin'),('staff',?,'Staff Member','staff@sigcafe.com','Staff'),
    ('alex',?,'Alex Chen','alex@gmail.com','Customer')`, [h, h, h]);
  console.log('Seeded'); process.exit(0);
})();
