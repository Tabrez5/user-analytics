import 'dotenv/config';
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import Event from '../src/models/Event.js';
import { normalizePageKey } from '../src/lib/validate.js';

const BASE_URL = (process.env.SEED_BASE_URL || 'http://localhost:4000').replace(/\/$/, '');
const DEMO_PAGES = [`${BASE_URL}/demo.html`, `${BASE_URL}/demo2.html`];

// Approximate click positions on the 1280px demo layout
const CLICK_SPOTS = [
  { x: 560, y: 310, spread: 35, weight: 4 }, // primary CTA
  { x: 710, y: 310, spread: 35, weight: 2 }, // secondary CTA
  { x: 1120, y: 32, spread: 25, weight: 3 }, // nav links
  { x: 300, y: 690, spread: 40, weight: 3 }, // product 1
  { x: 640, y: 690, spread: 40, weight: 2 }, // product 2
  { x: 960, y: 690, spread: 40, weight: 2 }, // product 3
  { x: 520, y: 1020, spread: 90, weight: 1 }, // FAQ area
];

function randomBetween(min, max) {
  return min + Math.random() * (max - min);
}

function pickSpot() {
  const totalWeight = CLICK_SPOTS.reduce((sum, s) => sum + s.weight, 0);
  let r = Math.random() * totalWeight;
  for (const spot of CLICK_SPOTS) {
    r -= spot.weight;
    if (r <= 0) return spot;
  }
  return CLICK_SPOTS[0];
}

await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/user_analytics');

const events = [];
const SESSION_COUNT = 25;

for (let i = 0; i < SESSION_COUNT; i++) {
  const session_id = crypto.randomUUID();
  let timestamp = Date.now() - randomBetween(0, 2 * 24 * 3600 * 1000);
  const pageCount = Math.random() < 0.45 ? 2 : 1;

  for (let p = 0; p < pageCount; p++) {
    const page_url = DEMO_PAGES[p % DEMO_PAGES.length];
    const base = {
      session_id,
      page_url,
      page_key: normalizePageKey(page_url),
      viewport: { w: 1280, h: 720 },
      page: { w: 1280, h: 1350 },
    };

    timestamp += randomBetween(500, 3000);
    events.push({ ...base, type: 'page_view', timestamp: new Date(timestamp) });

    const clickCount = Math.floor(randomBetween(2, 7));
    for (let c = 0; c < clickCount; c++) {
      const spot = pickSpot();
      timestamp += randomBetween(800, 8000);
      events.push({
        ...base,
        type: 'click',
        timestamp: new Date(timestamp),
        x: Math.max(0, Math.round(spot.x + randomBetween(-spot.spread, spot.spread))),
        y: Math.max(0, Math.round(spot.y + randomBetween(-spot.spread, spot.spread))),
      });
    }
  }
}

await Event.insertMany(events);
console.log(`Seeded ${events.length} events across ${SESSION_COUNT} sessions.`);
await mongoose.disconnect();
