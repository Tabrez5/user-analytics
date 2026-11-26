# User Analytics

A simple full-stack user analytics application that tracks `page_view` and `click` events on web pages and visualizes sessions, user journeys, and click heatmaps in a dashboard.

## Tech Stack

- **Tracking Script:** Vanilla JavaScript (`server/public/tracker.js`)
- **Backend:** Node.js, Express, Mongoose
- **Database:** MongoDB
- **Frontend:** React, Vite, HTML5 Canvas

## Setup Steps

### Prerequisites

- Node.js 18+
- MongoDB (local instance or MongoDB Atlas)

### 1. Start the Backend

```bash
cd server
npm install
cp .env.example .env
npm run dev
```

The backend runs on `http://localhost:4000` and also serves the tracking script (`/tracker.js`) and demo pages (`/demo.html` and `/demo2.html`).

Optional: seed sample session data for testing:

```bash
cd server
npm run seed
```

### 2. Start the Dashboard

```bash
cd dashboard
npm install
cp .env.example .env
npm run dev
```

Open `http://localhost:5173` in your browser.

### 3. Test Tracking

1. Open `http://localhost:4000/demo.html` and click around on buttons, cards, and links.
2. Open the dashboard at `http://localhost:5173`.
3. Under **Sessions**, click any session ID to inspect its chronological user journey.
4. Under **Heatmap**, pick a page URL to view click positions in **Dots** or **Heat** mode.

## Embedding the Tracker

Add the script tag to any webpage:

```html
<script src="http://localhost:4000/tracker.js" defer></script>
```

To point the tracker to a different API URL, pass `data-api`:

```html
<script src="https://your-api.example.com/tracker.js" data-api="https://your-api.example.com/api/events" defer></script>
```

Each tracked event stores `session_id` (saved in `localStorage` with cookie fallback), `type` (`page_view` or `click`), `page_url`, `timestamp`, and `x`/`y` document coordinates for clicks.

## API Endpoints

- `POST /api/events` - Store an event (or array of events).
- `GET /api/sessions` - List sessions with total events, page views, clicks, and timestamps.
- `GET /api/sessions/:id/events` - Fetch ordered events for a given session.
- `GET /api/pages` - List tracked pages with view and click counts.
- `GET /api/heatmap?url=<page_url>` - Fetch click coordinates for a page.

## Assumptions and Trade-offs

- **Single `events` collection:** Storing all events in one flat MongoDB collection and aggregating sessions on read keeps writes fast and the schema simple. At higher scale, maintaining a separate `sessions` summary collection updated on write would avoid aggregation overhead.
- **No authentication:** The ingestion and dashboard APIs are open so any demo page can send events without API key setup. Production usage would require per-project write keys and dashboard authentication.
- **Client-side session ID & timestamps:** Session IDs expire after 30 minutes of inactivity in `localStorage`/cookie. Timestamps come from the browser clock (rejecting dates far in the future) so event ordering reflects actual user interaction times.
- **Heatmap scaling:** Click coordinates are recorded relative to the full document (`pageX`/`pageY`) along with the visitor's page width, then scaled horizontally to fit the dashboard viewer. Pages with major responsive layout changes between mobile and desktop may have slight coordinate drift.
- **Page preview iframe:** The heatmap's page preview embeds the target URL in an `<iframe>`, which works for the included demo pages and same-origin/embeddable sites; external sites with `X-Frame-Options` or strict CSP headers will only display on the grid background when preview is toggled off.
