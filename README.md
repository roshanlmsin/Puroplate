# Hindi Watch

A zero-dependency web app that lists the latest Hindi movies and web series using the free [TMDB API](https://developer.themoviedb.org/).

## Features
- Movies and Web Series tabs (original language = Hindi)
- Latest, Popular, Top Rated, Upcoming
- Search (Hindi titles only)
- Detail view: overview, cast, trailer, and where to watch in India (Netflix, Prime, JioHotstar, etc.)

## Run
1. Get a free API key: create an account at themoviedb.org → Settings → API.
2. Serve the folder:
   ```bash
   python3 -m http.server 8080
   ```
3. Open http://localhost:8080 and click **🔑 API key** to paste your key. It is stored only in your browser's localStorage, never in the code.

Accepts the v3 API key or the v4 Read Access Token.

## Note
TMDB provides metadata only (no video streams). Attribution to TMDB is shown in the footer as required by their terms.
