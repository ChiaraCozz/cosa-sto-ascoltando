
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

  const { code, state, error } = req.query;

  if (error) {
    return res.status(400).send("Accesso Spotify non autorizzato.");
  }

  if (!state || state !== cookies.spotify_auth_state || !code) {
    return res.status(400).send("Verifica di sicurezza non riuscita.");
  }

  try {
    const credentials = Buffer.from(
      `${process.env.SPOTIFY_CLIENT_ID}:${process.env.SPOTIFY_CLIENT_SECRET}`
    ).toString("base64");

    const tokenResponse = await fetch(
      "https://accounts.spotify.com/api/token",
      {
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
      }
    );

    const tokens = await tokenResponse.json();

    if (!tokenResponse.ok) {
      return res.status(400).send(
        "Errore Spotify: " +
        (tokens.error_description || tokens.error || "risposta non valida")
      );
    }

    if (!tokens.refresh_token) {
      return res.status(400).send(
        "Spotify non ha restituito il refresh token."
      );
    }

    const redisResponse = await fetch(
      `${process.env.UPSTASH_REDIS_KV_REST_API_URL}/set/spotify:refresh_token/${encodeURIComponent(tokens.refresh_token)}`,
      {
        headers: {
          Authorization: `Bearer ${process.env.UPSTASH_REDIS_KV_REST_API_TOKEN}`
        }
      }
    );

    if (!redisResponse.ok) {
      return res.status(500).send("Errore nel salvataggio sicuro.");
    }

    res.setHeader("Set-Cookie",
      "spotify_auth_state=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0"
    );

    return res.redirect("/");
  } catch (err) {
    return res.status(500).send("Errore durante il collegamento.");
  }
}
