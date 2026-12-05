
import crypto from "crypto";

export default async function handler(req, res) {
  const cookies = Object.fromEntries(
    (req.headers.cookie || "")
      .split(";")
      .filter(Boolean)
      .map(c => {
        const i = c.indexOf("=");
        return [c.slice(0, i).trim(), c.slice(i + 1).trim()];
      })
  );

  const state = req.query.state;
  const code = req.query.code;

  if (!state || state !== cookies.spotify_auth_state) {
    return res.status(400).send("Verifica di sicurezza non riuscita.");
  }

  if (!code) {
    return res.status(400).send("Autorizzazione Spotify non completata.");
  }

  try {
    const credentials = Buffer.from(
      `${process.env.SPOTIFY_CLIENT_ID}:${process.env.SPOTIFY_CLIENT_SECRET}`
    ).toString("base64");

    const response = await fetch("https://accounts.spotify.com/api/token", {
      method: "POST",
      headers: {
        Authorization: `Basic ${credentials}`,
        "Content-Type": "application/x-www-form-urlencoded"
      },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: process.env.SPOTIFY_REDIRECT_URI
      })
    });

    const data = await response.json();

    if (!response.ok || !data.refresh_token) {
      return res.status(400).send("Spotify non ha completato il collegamento. Riprova.");
    }

    res.setHeader("Set-Cookie", [
      `spotify_refresh_token=${encodeURIComponent(data.refresh_token)}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=15552000`,
      "spotify_auth_state=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0"
    ]);

    return res.redirect("/");
  } catch (error) {
    return res.status(500).send("Errore durante il collegamento a Spotify.");
  }
}
