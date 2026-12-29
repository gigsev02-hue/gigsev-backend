
const {
  initializeApp,
  getApps,
  cert,
} = require("firebase-admin/app");

const {
  getAuth,
} = require("firebase-admin/auth");

const serviceAccount = require("../serviceAccountKey.json");

// Initialize Firebase Admin only once
const firebaseApp =
  getApps().length === 0
    ? initializeApp({
        credential: cert(serviceAccount),
      })
    : getApps()[0];

// Export Firebase Authentication
const firebaseAuth = getAuth(firebaseApp);

module.exports = firebaseAuth;
