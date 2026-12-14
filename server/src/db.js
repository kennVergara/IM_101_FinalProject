require('dotenv').config();
const mysql = require('mysql2/promise');
module.exports = mysql.createPool({
  host: process.env.DB_HOST, port: process.env.DB_PORT || 3306, user: process.env.DB_USER, password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME, timezone: '+08:00', dateStrings: true, connectionLimit: 10,
});
