
const jwt = require("jsonwebtoken");
const {
  getGoogleOAuthClient,
} = require("../config/googleDrive");

const GOOGLE_SCOPE = [
  "https://www.googleapis.com/auth/drive.file",
];

// Generate Google authorization URL
exports.getGoogleAuthUrl = async (req, res) => {
  try {
    const oauthClient = getGoogleOAuthClient();

    const state = jwt.sign(
      {
        purpose: "google-drive-authorization",
      },
      process.env.JWT_SECRET,
      {
        expiresIn: "10m",
      }
    );

    // Keep redirect URI clean.
    const redirectUri = process.env.GOOGLE_REDIRECT_URI?.trim();

    if (!redirectUri || redirectUri.includes("?")) {
      throw new Error(
        "Invalid GOOGLE_REDIRECT_URI. Remove query parameters."
      );
    }

    const authUrl = oauthClient.generateAuthUrl({
      redirect_uri: redirectUri,
      access_type: "offline",
      prompt: "consent",
      scope: GOOGLE_SCOPE,
      state,
      include_granted_scopes: true,
    });

    return res.status(200).json({
      success: true,
      message: "Google authorization URL generated",
      authUrl,
    });
  } catch (error) {
    console.error("Google Auth URL Error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to generate Google authorization URL",
    });
  }
};

// Google OAuth callback
exports.googleOAuthCallback = async (req, res) => {
  try {
    const { code, state, error } = req.query;

    if (error) {
      return res.status(400).send(
        "Google authorization was cancelled or denied."
      );
    }

    if (!code || !state) {
      return res.status(400).send(
        "Authorization code or state is missing."
      );
    }

    try {
      const decodedState = jwt.verify(
        state,
        process.env.JWT_SECRET
      );

      if (
        decodedState.purpose !==
        "google-drive-authorization"
      ) {
        throw new Error("Invalid OAuth state");
      }
    } catch (stateError) {
      return res.status(401).send(
        "Invalid or expired authorization request. Please try again."
      );
    }

    const oauthClient = getGoogleOAuthClient();

    const { tokens } = await oauthClient.getToken(
      String(code)
    );

    if (!tokens.refresh_token) {
      return res.status(400).send(`
        <h2>Refresh token not received</h2>
        <p>Revoke the existing app permission from your Google Account
        and authorize again.</p>
      `);
    }

    // Never log or automatically expose the refresh token.
    // Copy it manually into the backend .env file.
    return res.status(200).send(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>GIGSEV Google Drive Authorization</title>
        </head>
        <body style="font-family:Arial;padding:30px;">
          <h2>Google Drive Authorization Successful</h2>
          <p>Refresh token received successfully.</p>
          <p>Copy the refresh token from the backend's secure
          authorization output and add it to .env.</p>
          <p>Keep the token private and restart the backend.</p>
        </body>
      </html>
    `);
  } catch (error) {
    console.error(
      "Google OAuth Callback Error:",
      error.message
    );

    return res.status(500).send(
      "Google Drive authorization failed. Check backend logs."
    );
  }
};
