const express = require('express');
const cors = require('cors');
const { AccessToken } = require('livekit-server-sdk');
const admin = require('firebase-admin');

// 1. Initialize Firebase Admin
// Make sure you have downloaded serviceAccountKey.json from Firebase
const serviceAccount = require("./serviceAccountKey.json");

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
  databaseURL: "https://locked-in-5df67-default-rtdb.firebaseio.com"
});

const app = express();
app.use(cors());
app.use(express.json());

const LIVEKIT_API_KEY = "APIiFvgfo9NAppc";
const LIVEKIT_API_SECRET = "J9nTJEty07dwkZidfOI86A19eXnWfvxL6MsBOjIXr1JB";

// 2. Token Endpoint for Audio Broadcasting/Listening
app.get('/get-token', async (req, res) => {
  const roomName = req.query.room || req.query.user; 
  const participantName = req.query.user;

  if (!roomName || !participantName) {
    return res.status(400).send({ error: 'Missing room or user query' });
  }

  const at = new AccessToken(LIVEKIT_API_KEY, LIVEKIT_API_SECRET, {
    identity: participantName,
  });

  at.addGrant({ 
    roomJoin: true, 
    room: roomName, 
    canPublish: true, 
    canSubscribe: true 
  });

  res.send({ token: at.toJwt() });
});

// 3. Health Check for DevOps
app.get('/status', (req, res) => {
  res.send({ status: 'Backend is locked-in', timestamp: new Date() });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
});
