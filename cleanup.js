const admin = require('firebase-admin');
// You will need to download your serviceAccountKey.json from Firebase Project Settings
const serviceAccount = require('./serviceAccountKey.json');

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});

const db = admin.firestore();

async function cleanInactiveUsers() {
  const fiveMinutesAgo = Date.now() - (5 * 60 * 1000);
  const snapshot = await db.collection('active_users')
    .where('lastSeen', '<', fiveMinutesAgo)
    .get();

  const batch = db.batch();
  snapshot.forEach(doc => {
    batch.delete(doc.ref);
  });

  await batch.commit();
  console.log(`Cleaned up ${snapshot.size} inactive users.`);
}

// Run every 2 minutes
setInterval(cleanInactiveUsers, 120000);
