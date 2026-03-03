const router = require("express").Router();
const { pool } = require("../db");
const authMiddleware = require("../middleware/auth");

module.exports = (io) => {
  // Get upcoming slots
  router.get("/slots", async (req, res) => {
    try {
      const result = await pool.query(`
        SELECT s.*, 
          COALESCE(MAX(b.amount), 0) as current_bid,
          COUNT(b.id) as bid_count,
          u.username as winner_username
        FROM slots s
        LEFT JOIN bids b ON b.slot_id = s.id
        LEFT JOIN users u ON u.id = s.winner_id
        WHERE s.start_time > NOW() OR s.status = 'live'
        GROUP BY s.id, u.username
        ORDER BY s.start_time ASC
        LIMIT 20
      `);
      res.json(result.rows);
    } catch (e) {
      res.status(500).json({ error: "Server error" });
    }
  });

  // Place a bid
  router.post("/bid", authMiddleware, async (req, res) => {
    const { slotId, amount } = req.body;
    const userId = req.user.id;
    try {
      // Get current highest bid
      const current = await pool.query(
        "SELECT MAX(amount) as max_bid FROM bids WHERE slot_id = $1",
        [slotId]
      );
      const maxBid = parseFloat(current.rows[0].max_bid) || 0;
      if (amount <= maxBid) {
        return res.status(400).json({ error: `Bid must be higher than $${maxBid.toFixed(2)}` });
      }

      // Get slot info
      const slot = await pool.query("SELECT * FROM slots WHERE id = $1", [slotId]);
      if (!slot.rows[0]) return res.status(404).json({ error: "Slot not found" });
      if (slot.rows[0].status !== "upcoming") return res.status(400).json({ error: "Bidding closed" });

      // Insert bid
      await pool.query(
        "INSERT INTO bids (slot_id, user_id, amount) VALUES ($1, $2, $3)",
        [slotId, userId, amount]
      );

      // Update slot winner
      await pool.query(
        "UPDATE slots SET winner_id = $1, winning_bid = $2 WHERE id = $3",
        [userId, amount, slotId]
      );

      const bidData = { slotId, amount, username: req.user.username, bidCount: parseInt(current.rows[0].bid_count || 0) + 1 };
      io.to(`auction_${slotId}`).emit("new_bid", bidData);

      res.json({ success: true, bid: bidData });
    } catch (e) {
      res.status(500).json({ error: "Server error" });
    }
  });

  // Admin: create slots (simple version)
  router.post("/slots/create", authMiddleware, async (req, res) => {
    const { startTime, endTime } = req.body;
    try {
      const result = await pool.query(
        "INSERT INTO slots (start_time, end_time) VALUES ($1, $2) RETURNING *",
        [startTime, endTime]
      );
      res.json(result.rows[0]);
    } catch (e) {
      res.status(500).json({ error: "Server error" });
    }
  });

  return router;
};
