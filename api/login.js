
import crypto from "crypto";

export default function handler(req, res) {
  const state = crypto.randomBytes(16).toString("hex");

  res.setHeader("Set-Cookie",
    `spotify_auth_state=${state}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=600`
  );

  const params = new URLSearchParams({
    response_type: "code",
    client_id: process.env.SPOTIFY_CLIENT_ID,
    scope: "user-read-currently-playing user-read-recently-played",
    redirect_uri: process.env.SPOTIFY_REDIRECT_URI,
    state
  });

  res.redirect(
    `https://accounts.spotify.com/authorize?${params.toString()}`
  );
}
