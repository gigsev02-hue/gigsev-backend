
const {
  initializeApp,
  getApps,
  cert,
} = require("firebase-admin/app");

const {
  getAuth,
} = require("firebase-admin/auth");

const path = require("path");
const fs = require("fs");

let serviceAccount;

try {
  if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
    // Render: Load credentials from environment variable
    serviceAccount = JSON.parse(
      process.env.FIREBASE_SERVICE_ACCOUNT_JSON
    );
  } else {
    // Local development: Load credentials from local JSON file
    const serviceAccountPath = path.join(
      __dirname,
      "../serviceAccountKey.json"
    );

    if (!fs.existsSync(serviceAccountPath)) {
      throw new Error(
        "Firebase credentials missing. Configure FIREBASE_SERVICE_ACCOUNT_JSON."
      );
    }

    serviceAccount = require(serviceAccountPath);
  }

  // Handle escaped newline characters in private key
  if (serviceAccount.private_key) {
    serviceAccount.private_key =
      serviceAccount.private_key.replace(/\\n/g, "\n");
  }

  if (
    !serviceAccount.project_id ||
    !serviceAccount.client_email ||
    !serviceAccount.private_key
  ) {
    throw new Error("Firebase service account credentials are incomplete.");
  }

} catch (error) {
  console.error("Firebase credentials error:", error.message);
  throw error;
}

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
