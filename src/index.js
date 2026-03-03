require("dotenv").config();
const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const cors = require("cors");
const { pool, initDB } = require("./db");

const authRoutes = require("./routes/auth");
const auctionRoutes = require("./routes/auction");
const livekitRoutes = require("./routes/livekit");
const stripeRoutes = require("./routes/stripe");

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: process.env.FRONTEND_URL || "*", methods: ["GET", "POST"] },
});

app.use(cors({ origin: process.env.FRONTEND_URL || "*" }));
app.use(express.json());

// Routes
app.use("/api/auth", authRoutes);
app.use("/api/auction", auctionRoutes(io));
app.use("/api/livekit", livekitRoutes);
app.use("/api/stripe", stripeRoutes(io));

app.get("/health", (req, res) => res.json({ status: "ok" }));

// Socket.io — real-time auction
io.on("connection", (socket) => {
  console.log("Client connected:", socket.id);

  socket.on("join_auction", (slotId) => {
    socket.join(`auction_${slotId}`);
  });

  socket.on("disconnect", () => {
    console.log("Client disconnected:", socket.id);
  });
});

const PORT = process.env.PORT || 4000;
initDB().then(() => {
  server.listen(PORT, () => console.log(`Locked-In backend running on port ${PORT}`));
});
