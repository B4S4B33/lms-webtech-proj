// createdb.js
const mysql = require("mysql2");

const db = mysql.createConnection({
    host: "localhost",
    user: "root",     // Update with your settings
    password: "root",     // Update as needed
    database: "lms_hackathon"
});

const createusers= `CREATE TABLE if not exists users (
  userid VARCHAR(20) PRIMARY KEY,
  email VARCHAR(100) UNIQUE,
  password VARCHAR(100),
  role VARCHAR(20),
  contact VARCHAR(20)
);`;
db.query(createusers, (err) => {
    if (err) throw err;
    else { console.log("✅ users table ready"); }
});
const createbooks = `
CREATE TABLE IF NOT EXISTS books (
    bookid INT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(100),
    author VARCHAR(100),
    category VARCHAR(50),
    isbn VARCHAR(30),
    quantity INT,
    status VARCHAR(20),
    addedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
`;

db.query(createbooks, (err) => {
    if (err) throw err;
    else { console.log("✅ books table ready"); }
});
// Librarian Table
const createlib = `
CREATE TABLE IF NOT EXISTS librarians (
    librarianid VARCHAR(20) PRIMARY KEY,
    name VARCHAR(100),
    email VARCHAR(100) UNIQUE,
    password VARCHAR(100),
    contact VARCHAR(20)
);`;

// Student Table
const createstd = `
CREATE TABLE IF NOT EXISTS students (
    studentid VARCHAR(20) PRIMARY KEY,
    name VARCHAR(100),
    email VARCHAR(100) UNIQUE,
    password VARCHAR(100),
    contact VARCHAR(20)
);`;

// Reservation Table
const createres = `
CREATE TABLE IF NOT EXISTS reservations (
    reservationid INT AUTO_INCREMENT PRIMARY KEY,
    bookid INT,
    userid VARCHAR(20),           -- can be studentid or librarianid, depending on your usage
    reservedDate DATETIME,
    dueDate DATETIME,
    status VARCHAR(20),           -- Pending/Approved/Rejected/Returned/Late
    FOREIGN KEY (bookid) REFERENCES books(bookid)
);
`;

db.connect((err) => {
    if (err) {
        console.log("❌ MySQL connection error:", err.message);
        process.exit(1);
    }
    console.log("✅ Connected to MySQL database 'library_db'");

    // Create tables
    db.query(createlib, (err) => {
        if (err) { console.log("❌ Error creating librarians table:", err.message); }
        else { console.log("✅ librarians table ready"); }
    });

    db.query(createstd, (err) => {
        if (err) { console.log("❌ Error creating students table:", err.message); }
        else { console.log("✅ students table ready"); }
    });

    db.query(createres, (err) => {
        if (err) { console.log("❌ Error creating reservations table:", err.message); }
        else { console.log("✅ reservations table ready"); }
        db.end();
    });
});
