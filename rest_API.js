const express = require("express");
const bodyParser = require("body-parser");
const mysql = require("mysql2");
const path = require("path");

const app = express();
const port = 3000;

app.use(bodyParser.json());
app.use(express.static(path.join(__dirname, "public")));

const db = mysql.createConnection({
    host: "localhost",
    user: "root",
    password: "root",
    database: "lms_hackathon"
});

db.connect(err => {
    if (err) {
        console.error("Database connection failed:", err);
        process.exit();
    }
    console.log("Database connected successfully");
});

// Register
app.post("/api/auth/register", (req, res) => {
    const { email, password, role, contact } = req.body;
    const prefix = role === "librarian" ? "l" : "s";
    db.query("SELECT COUNT(*) AS count FROM users WHERE role = ?", [role], (err, result) => {
        if (err) return res.status(500).json({ error: err.message });
        const nextId = prefix + (result[0].count + 1);
        db.query(
            "INSERT INTO users (userid, email, password, role, contact) VALUES (?, ?, ?, ?, ?)",
            [nextId, email, password, role, contact],
            (err2) => {
                if (err2) return res.status(500).json({ error: err2.message });
                res.json({ userId: nextId });
            }
        );
    });
});

// Login
app.post("/api/auth/login", (req, res) => {
    const { userId, password, role } = req.body;
    db.query(
        "SELECT * FROM users WHERE userid = ? AND password = ? AND role = ?",
        [userId, password, role],
        (err, result) => {
            if (err) return res.status(500).json({ error: err.message });
            if (result.length === 0) return res.status(401).send("Invalid credentials");
            res.json({ userId, role: result[0].role });
        }
    );
});

// Book routes
app.get("/api/books", (req, res) => {
    let sql = "SELECT * FROM books";
    let params = [];
    let clauses = [];
    if (req.query.title) {
        clauses.push("title LIKE ?");
        params.push("%" + req.query.title + "%");
    }
    if (req.query.author) {
        clauses.push("author LIKE ?");
        params.push("%" + req.query.author + "%");
    }
    if (clauses.length) sql += " WHERE " + clauses.join(" AND ");
    db.query(sql, params, (err, result) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(result);
    });
});

app.post("/api/books", (req, res) => {
    const { title, author, category, status } = req.body;
    db.query(
        "INSERT INTO books (title, author, category, status) VALUES (?, ?, ?, ?)",
        [title, author, category, status || "Available"],
        (err) => {
            if (err) return res.status(500).json({ error: err.message });
            res.sendStatus(200);
        }
    );
});

app.put("/api/books/:id", (req, res) => {
    const { title, author, category, status } = req.body;
    db.query(
        "UPDATE books SET title=?, author=?, category=?, status=? WHERE bookid=?",
        [title, author, category, status, req.params.id],
        (err) => {
            if (err) return res.status(500).json({ error: err.message });
            res.sendStatus(200);
        }
    );
});

app.delete("/api/books/:id", (req, res) => {
    const bookId = req.params.id;
    // remove any reservations referencing this book first to avoid FK constraint errors
    db.query("DELETE FROM reservations WHERE bookid=?", [bookId], (err) => {
        if (err) {
            console.error('Error deleting reservations for book', bookId, err);
            return res.status(500).json({ error: err.message });
        }
        db.query("DELETE FROM books WHERE bookid=?", [bookId], (err2, result) => {
            if (err2) return res.status(500).json({ error: err2.message });
            if (result.affectedRows === 0) return res.status(404).json({ error: 'Book not found' });
            res.sendStatus(200);
        });
    });
});

// Reservation routes
app.post("/api/reservations", (req, res) => {
    const { bookId, userId } = req.body;
    const reservedDate = new Date();
    const dueDate = new Date(reservedDate);
    dueDate.setDate(dueDate.getDate() + 14);
    console.log('Reservation request:', { bookId, userId });
    db.query(
        "INSERT INTO reservations (bookid, userid, reservedDate, dueDate, status) VALUES (?, ?, ?, ?, 'Pending')",
        [bookId, userId, reservedDate, dueDate],
        (err, result) => {
            if (err) {
                console.error('Error inserting reservation:', err);
                return res.status(500).json({ error: err.message });
            }
            const insertedId = result.insertId;
            db.query("UPDATE books SET status='Reserved' WHERE bookid=?", [bookId], (err2) => {
                if (err2) console.error("Reservation book update error:", err2);
                // fetch the inserted reservation with joins and return it
                db.query(
                    `SELECT r.*, b.title AS bookTitle, u.email AS userName
                     FROM reservations r
                     JOIN books b ON r.bookid = b.bookid
                     LEFT JOIN users u ON u.userid = r.userid
                     WHERE r.reservationid = ?`,
                    [insertedId],
                    (err3, rows) => {
                        if (err3) {
                            console.error('Error fetching new reservation:', err3);
                            return res.sendStatus(200);
                        }
                        res.json(rows[0]);
                    }
                );
            });
        }
    );
});

app.get("/api/reservations/user/:userId", (req, res) => {
    const userId = req.params.userId;
    console.log('GET /api/reservations/user/:userId for', userId);
    db.query(
        "SELECT r.reservationid, r.bookid, r.userid, r.reservedDate, r.dueDate, r.status, b.title AS bookTitle FROM reservations r JOIN books b ON r.bookid = b.bookid WHERE r.userid = ?",
        [userId],
        (err, result) => {
            if (err) {
                console.error('Error fetching user reservations:', err);
                return res.status(500).json({ error: err.message });
            }
            console.log(`Reservations for ${userId}: ${result.length}`);
            res.json(result);
        }
    );
});

app.get("/api/reservations", (req, res) => {
    const status = req.query.status || "%";
    console.log('GET /api/reservations status=', status);
    db.query(
        `SELECT r.*, b.title AS bookTitle, u.email AS userName, r.dueDate, r.reservedDate
         FROM reservations r
         JOIN books b ON r.bookid = b.bookid
         LEFT JOIN users u ON u.userid = r.userid
         WHERE r.status LIKE ?`,
        [status],
        (err, result) => {
            if (err) {
                console.error('Error fetching reservations:', err);
                return res.status(500).json({ error: err.message });
            }
            try {
                // compute lateReturn boolean per row
                const now = new Date();
                const rows = result.map((row) => {
                    const due = row.dueDate ? new Date(row.dueDate) : null;
                    return Object.assign({}, row, {
                        lateReturn: due ? now > due : false
                    });
                });
                console.log(`Reservations returned: ${rows.length}`);
                return res.json(rows);
            } catch (mapErr) {
                console.error('Error processing reservation rows:', mapErr);
                // return raw result to avoid crashing the connection
                return res.json(result);
            }
        }
    );
});

app.put("/api/reservations/:id/status", (req, res) => {
    const { status } = req.body;
    db.query(
        "UPDATE reservations SET status=? WHERE reservationid=?",
        [status, req.params.id],
        (err) => {
            if (err) return res.status(500).json({ error: err.message });
            // after updating reservation status, update the related book status when appropriate
            db.query("SELECT bookid FROM reservations WHERE reservationid=?", [req.params.id], (err2, rows) => {
                if (err2) {
                    console.error('Error fetching reservation after update:', err2);
                    return res.sendStatus(200);
                }
                if (!rows || rows.length === 0) return res.sendStatus(200);
                const bookid = rows[0].bookid;
                if (status === 'Approved') {
                    db.query("UPDATE books SET status='Issued' WHERE bookid=?", [bookid], (err3) => {
                        if (err3) console.error('Error updating book status to Issued:', err3);
                        return res.sendStatus(200);
                    });
                } else if (status === 'Rejected') {
                    db.query("UPDATE books SET status='Available' WHERE bookid=?", [bookid], (err3) => {
                        if (err3) console.error('Error updating book status to Available after rejection:', err3);
                        return res.sendStatus(200);
                    });
                } else {
                    // other statuses: just acknowledge
                    return res.sendStatus(200);
                }
            });
        }
    );
});

app.delete("/api/reservations/:id", (req, res) => {
    db.query("SELECT bookid FROM reservations WHERE reservationid=?", [req.params.id], (err, result) => {
        if (err) return res.status(500).json({ error: err.message });
        if (result.length === 0) return res.sendStatus(404);
        const bookid = result[0].bookid;
        db.query("DELETE FROM reservations WHERE reservationid=?", [req.params.id], (err) => {
            if (err) return res.status(500).json({ error: err.message });
            db.query("UPDATE books SET status='Available' WHERE bookid=?", [bookid], (err2) => {
                if (err2) console.error("Book status reset error:", err2);
                res.sendStatus(200);
            });
        });
    });
});

// Reports
app.get("/api/reports", (req, res) => {
    db.query(
        `SELECT 
            (SELECT COUNT(*) FROM books) AS totalBooks,
            (SELECT COUNT(*) FROM books WHERE status='Issued' AND DATE(addedAt)=CURDATE()) AS booksIssuedToday,
            (SELECT COUNT(*) FROM reservations WHERE status='Pending') AS pendingReservations,
            (SELECT COUNT(*) FROM reservations WHERE status='Approved') AS activeIssues,
            (SELECT COUNT(*) FROM reservations WHERE status='Late') AS overdueReturns
        `,
        (err, result) => {
            if (err) return res.status(500).json({ error: err.message });
            res.json(result[0]);
        }
    );
});

app.get('/', (req, res) => {
    // serve the login/dashboard page (file is lowercase on disk)
    res.sendFile(path.join(__dirname, 'public', 'dashboard.html'));
});

app.listen(port, () => {
    console.log(`Server running at http://localhost:${port}/`);
});
