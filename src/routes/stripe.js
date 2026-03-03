const router = require("express").Router();
const stripe = require("stripe")(process.env.STRIPE_SECRET_KEY);
const { pool } = require("../db");
const authMiddleware = require("../middleware/auth");

module.exports = (io) => {
  // Create payment intent for winning bid
  router.post("/pay-bid", authMiddleware, async (req, res) => {
    const { slotId } = req.body;
    const userId = req.user.id;

    try {
      const slot = await pool.query("SELECT * FROM slots WHERE id = $1", [slotId]);
      const slotData = slot.rows[0];
      if (!slotData) return res.status(404).json({ error: "Slot not found" });
      if (slotData.winner_id !== userId) return res.status(403).json({ error: "You are not the winner" });
      if (slotData.stripe_payment_intent) return res.status(400).json({ error: "Already paid" });

      const amount = Math.round(slotData.winning_bid * 100); // cents
      const paymentIntent = await stripe.paymentIntents.create({
        amount,
        currency: "usd",
        metadata: { slotId, userId },
      });

      await pool.query("UPDATE slots SET stripe_payment_intent = $1 WHERE id = $2", [paymentIntent.id, slotId]);

      res.json({ clientSecret: paymentIntent.client_secret });
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: "Server error" });
    }
  });

  // Stripe webhook — confirm payment and activate slot
  router.post("/webhook", express.raw({ type: "application/json" }), async (req, res) => {
    const sig = req.headers["stripe-signature"];
    let event;
    try {
      event = stripe.webhooks.constructEvent(req.body, sig, process.env.STRIPE_WEBHOOK_SECRET);
    } catch (e) {
      return res.status(400).send(`Webhook error: ${e.message}`);
    }

    if (event.type === "payment_intent.succeeded") {
      const { slotId } = event.data.object.metadata;
      await pool.query("UPDATE slots SET status = 'paid' WHERE id = $1", [slotId]);
      io.emit("slot_paid", { slotId });
    }

    res.json({ received: true });
  });

  return router;
};
