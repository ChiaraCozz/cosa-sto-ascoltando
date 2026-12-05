
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");

  try {
    const redisUrl = process.env.UPSTASH_REDIS_KV_REST_API_URL;
    const redisToken = process.env.UPSTASH_REDIS_KV_REST_API_TOKEN;

    // Recupera il token Spotify da Upstash
    const saved = await fetch(
      `${redisUrl}/get/spotify:refresh_token`,
      {
        headers: {
          Authorization: `Bearer ${redisToken}`
        }
      }
    );

    const savedData = await saved.json();
    const refreshToken = savedData.result;

    if (!saved.ok || !refreshToken) {
      return res.status(503).json({
        error: "Spotify non è ancora collegato."
      });
    }

    // Richiede un nuovo access token a Spotify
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
          grant_type: "refresh_token",
          refresh_token: refreshToken
        })
      }
    );

    const tokenData = await tokenResponse.json();

    if (!tokenResponse.ok) {
      return res.status(502).json({
        error: "Non riesco ad aggiornare il collegamento Spotify."
      });
    }

    // Salva l'eventuale nuovo refresh token
    if (tokenData.refresh_token) {
      await fetch(
        `${redisUrl}/set/spotify:refresh_token/${encodeURIComponent(tokenData.refresh_token)}`,
        {
          headers: {
            Authorization: `Bearer ${redisToken}`
          }
        }
      );
    }

    const accessToken = tokenData.access_token;

    // Controlla il brano attualmente in riproduzione
    const currentResponse = await fetch(
      "https://api.spotify.com/v1/me/player/currently-playing",
      {
        headers: {
          Authorization: `Bearer ${accessToken}`
        }
      }
    );

    let track = null;
    let source = "recent";

    if (currentResponse.status === 200) {
      const currentData = await currentResponse.json();

      if (
        currentData.is_playing &&
        currentData.item &&
        currentData.item.type === "track"
      ) {
        track = currentData.item;
        source = "current";
      }
    }

    // Se non sta suonando nulla, recupera l'ultimo brano ascoltato
    if (!track) {
      const recentResponse = await fetch(
        "https://api.spotify.com/v1/me/player/recently-played?limit=1",
        {
          headers: {
            Authorization: `Bearer ${accessToken}`
          }
        }
      );

      if (!recentResponse.ok) {
        return res.status(502).json({
          error: "Non riesco a recuperare l'ultimo brano."
        });
      }

      const recentData = await recentResponse.json();
      track = recentData.items?.[0]?.track;

      if (!track) {
        return res.status(404).json({
          error: "Non trovo ancora brani da mostrare."
        });
      }
    }

    const artist = track.artists
      .map(item => item.name)
      .join(", ");

    const query = encodeURIComponent(
      `${track.name} ${artist}`
    );

    return res.status(200).json({
      title: track.name,
      artist,
      album: track.album?.name || "",
      image: track.album?.images?.[0]?.url || null,
      spotifyUrl: track.external_urls?.spotify || null,
      youtubeUrl: `https://www.youtube.com/results?search_query=${query}`,
      source
    });

  } catch (error) {
    return res.status(500).json({
      error: "Si è verificato un errore temporaneo."
    });
  }
}
