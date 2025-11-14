require('dotenv').config();
const express = require('express');
const path = require('path');
const { MongoClient, ObjectId } = require('mongodb');
const http = require('http');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const server = http.createServer(app);
const { Server } = require('socket.io');
const io = new Server(server);

// Env variables
const PORT = process.env.PORT || 3000;
const MONGODB_URI = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017";
const JWT_SECRET = process.env.JWT_SECRET || "secret123";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "admin123";

// MongoDB Setup
let db, slotsCol, bookingsCol, usersCol;

MongoClient.connect(MONGODB_URI)
  .then(client => {
    db = client.db("parkingdb");
    slotsCol = db.collection("slots");
    bookingsCol = db.collection("bookings");
    usersCol = db.collection("users");
    console.log("💾 Connected to MongoDB");
  })
  .catch(err => console.log("MongoDB Error:", err));


// ---------------------- AUTH MIDDLEWARE ----------------------
function auth(req, res, next) {
  const header = req.headers.authorization;
  if (!header) return res.status(401).json({ error: "Unauthorized" });

  const token = header.split(" ")[1];
  try {
    const user = jwt.verify(token, JWT_SECRET);
    req.user = user;
    next();
  } catch (e) {
    return res.status(401).json({ error: "Invalid Token" });
  }
}


// ---------------------- GET SLOTS ----------------------
app.get("/api/slots", async (req, res) => {
  const slots = await slotsCol.find().sort({ slotNumber: 1 }).toArray();
  res.json(slots);
});


// ---------------------- GET USER BOOKINGS ----------------------
app.get("/api/bookings", auth, async (req, res) => {
  const userId = req.user.id;

  const bookings = await bookingsCol
    .find({ userId })
    .sort({ timestamp: -1 })
    .toArray();

  res.json(bookings);
});


// ---------------------- BOOK SLOT ----------------------
app.post("/api/book", auth, async (req, res) => {
  const { slotNumber, name, vehicleNumber } = req.body;

  if (!slotNumber || !name || !vehicleNumber)
    return res.status(400).json({ error: "Missing details" });

  const slot = await slotsCol.findOne({ slotNumber });

  if (!slot || slot.status === "booked")
    return res.status(400).json({ error: "Slot already booked" });

  await bookingsCol.insertOne({
    slotNumber,
    name,
    vehicleNumber,
    userId: req.user.id,
    timestamp: new Date()
  });

  await slotsCol.updateOne(
    { slotNumber },
    { $set: { status: "booked" } }
  );

  io.emit("slot-updated", { slotNumber, status: "booked" });

  res.json({ ok: true });
});


// ---------------------- CANCEL BOOKING ----------------------
app.post("/api/cancel", auth, async (req, res) => {
  const { slotNumber } = req.body;

  await bookingsCol.deleteMany({
    slotNumber,
    userId: req.user.id
  });

  await slotsCol.updateOne(
    { slotNumber },
    { $set: { status: "available" } }
  );

  io.emit("slot-updated", { slotNumber, status: "available" });

  res.json({ ok: true });
});


// ---------------------- REGISTER ----------------------
app.post("/api/register", async (req, res) => {
  const { username, password } = req.body;

  const exists = await usersCol.findOne({ username });
  if (exists) return res.status(400).json({ error: "User exists" });

  const hash = await bcrypt.hash(password, 10);
  await usersCol.insertOne({ username, password: hash });

  res.json({ ok: true });
});


// ---------------------- LOGIN ----------------------
app.post("/api/login", async (req, res) => {
  const { username, password } = req.body;

  const user = await usersCol.findOne({ username });
  if (!user) return res.status(400).json({ error: "Invalid login" });

  const match = await bcrypt.compare(password, user.password);
  if (!match) return res.status(400).json({ error: "Wrong password" });

  const token = jwt.sign(
    { id: user._id.toString(), username },
    JWT_SECRET,
    { expiresIn: "10h" }
  );

  res.json({ token });
});


// ---------------------- ADMIN: RESET SLOTS ----------------------
app.post("/api/admin/reset", async (req, res) => {
  const { adminPassword } = req.body;

  if (adminPassword !== ADMIN_PASSWORD)
    return res.status(401).json({ error: "Wrong admin password" });

  await slotsCol.updateMany({}, { $set: { status: "available" } });
  await bookingsCol.deleteMany({});

  io.emit("reset");

  res.json({ ok: true });
});


// ---------------------- SOCKET.IO ----------------------
io.on("connection", socket => {
  console.log("User Connected → Real-time active");
});


// ---------------------- SERVER LISTEN ----------------------
server.listen(PORT, () =>
  console.log(`🚀 Server running at http://localhost:${PORT}`)
);

