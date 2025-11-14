require('dotenv').config();
const { MongoClient } = require('mongodb');

const MONGODB_URI = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017";

(async () => {
  try {
    console.log("⏳ Connecting to MongoDB...");
    const client = new MongoClient(MONGODB_URI);

    await client.connect();
    const db = client.db("parkingdb");

    const slots = db.collection("slots");
    const bookings = db.collection("bookings");

    console.log("🧹 Clearing old data...");
    await slots.deleteMany({});
    await bookings.deleteMany({});

    console.log("🚗 Creating 30 parking slots...");
    const slotData = Array.from({ length: 30 }, (_, i) => ({
      slotNumber: i + 1,
      status: "available"
    }));

    await slots.insertMany(slotData);

    console.log("✅ Seed completed! 30 fresh slots inserted.");
    await client.close();
  } catch (error) {
    console.error("❌ Seed error:", error);
  }
})();
