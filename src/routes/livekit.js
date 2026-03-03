const router = require("express").Router();
const { AccessToken } = require("livekit-server-sdk");
const { pool } = require("../db");
const authMiddleware = require("../middleware/auth");

router.post("/token", authMiddleware, async (req, res) => {
  const { slotId } = req.body;
  const userId = req.user.id;

  try {
    const slot = await pool.query("SELECT * FROM slots WHERE id = $1", [slotId]);
    const slotData = slot.rows[0];
    if (!slotData) return res.status(404).json({ error: "Slot not found" });

    const now = new Date();
    const start = new Date(slotData.start_time);
    const end = new Date(slotData.end_time);

    // Check if slot is active
    if (now < start || now > end) {
      return res.status(403).json({ error: "Slot is not currently active" });
    }

    const isBroadcaster = slotData.winner_id === userId;
    const roomName = `slot_${slotId}`;

    const at = new AccessToken(
      process.env.LIVEKIT_API_KEY,
      process.env.LIVEKIT_API_SECRET,
      { identity: req.user.username }
    );

    at.addGrant({
      roomJoin: true,
      room: roomName,
      canPublish: isBroadcaster,
      canSubscribe: true,
    });

    const token = await at.toJwt();

    // Update slot with room name
    await pool.query("UPDATE slots SET livekit_room = $1, status = 'live' WHERE id = $2", [roomName, slotId]);

    res.json({ token, isBroadcaster, roomName, wsUrl: process.env.LIVEKIT_URL });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Server error" });
  }
});

// Listener token (no slot restriction — just tune in)
router.post("/listen", authMiddleware, async (req, res) => {
  const { roomName } = req.body;
  try {
    const at = new AccessToken(
      process.env.LIVEKIT_API_KEY,
      process.env.LIVEKIT_API_SECRET,
      { identity: req.user.username }
    );
    at.addGrant({ roomJoin: true, room: roomName, canPublish: false, canSubscribe: true });
    const token = await at.toJwt();
    res.json({ token, wsUrl: process.env.LIVEKIT_URL });
  } catch (e) {
    res.status(500).json({ error: "Server error" });
  }
});

module.exports = router;
