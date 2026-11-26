import { Router } from 'express';
import Event from '../models/Event.js';
import { normalizePageKey, validateEvent } from '../lib/validate.js';

const router = Router();

function parseLimit(value, fallback, max) {
  const n = parseInt(value, 10);
  if (Number.isNaN(n) || n < 1) return fallback;
  return Math.min(n, max);
}

// Store one or more incoming tracking events
router.post('/events', async (req, res, next) => {
  try {
    const body = req.body;
    const incoming = Array.isArray(body)
      ? body
      : Array.isArray(body?.events)
        ? body.events
        : body
          ? [body]
          : [];

    if (!incoming.length) {
      return res.status(400).json({ error: 'No events provided' });
    }
    if (incoming.length > 100) {
      return res.status(413).json({ error: 'Too many events in one request (max 100)' });
    }

    const validDocs = [];
    const errors = [];

    incoming.forEach((item, index) => {
      const { doc, error } = validateEvent(item);
      if (doc) validDocs.push(doc);
      else errors.push({ index, error });
    });

    if (!validDocs.length) {
      return res.status(400).json({ error: errors[0]?.error || 'Invalid event payload', errors });
    }

    await Event.insertMany(validDocs, { ordered: false });
    res.status(201).json({ stored: validDocs.length, errors });
  } catch (err) {
    next(err);
  }
});

// List sessions with event counts, sorted by latest activity
router.get('/sessions', async (req, res, next) => {
  try {
    const limit = parseLimit(req.query.limit, 50, 200);
    const skip = Math.max(0, parseInt(req.query.skip, 10) || 0);

    const sessions = await Event.aggregate([
      {
        $group: {
          _id: '$session_id',
          total_events: { $sum: 1 },
          page_views: { $sum: { $cond: [{ $eq: ['$type', 'page_view'] }, 1, 0] } },
          clicks: { $sum: { $cond: [{ $eq: ['$type', 'click'] }, 1, 0] } },
          first_seen: { $min: '$timestamp' },
          last_seen: { $max: '$timestamp' },
          pages: { $addToSet: '$page_key' },
        },
      },
      { $sort: { last_seen: -1 } },
      { $skip: skip },
      { $limit: limit },
      {
        $project: {
          _id: 0,
          session_id: '$_id',
          total_events: 1,
          page_views: 1,
          clicks: 1,
          first_seen: 1,
          last_seen: 1,
          pages_visited: { $size: '$pages' },
        },
      },
    ]);

    res.json({ sessions, limit, skip });
  } catch (err) {
    next(err);
  }
});

// Fetch all events for a specific session in chronological order
router.get('/sessions/:id/events', async (req, res, next) => {
  try {
    const events = await Event.find({ session_id: req.params.id })
      .sort({ timestamp: 1, _id: 1 })
      .limit(5000)
      .select('-__v')
      .lean();

    res.json({ session_id: req.params.id, count: events.length, events });
  } catch (err) {
    next(err);
  }
});

// List tracked pages for the heatmap page selector
router.get('/pages', async (_req, res, next) => {
  try {
    const pages = await Event.aggregate([
      {
        $group: {
          _id: '$page_key',
          views: { $sum: { $cond: [{ $eq: ['$type', 'page_view'] }, 1, 0] } },
          clicks: { $sum: { $cond: [{ $eq: ['$type', 'click'] }, 1, 0] } },
        },
      },
      { $sort: { clicks: -1, views: -1 } },
      { $project: { _id: 0, page_key: '$_id', views: 1, clicks: 1 } },
    ]);

    res.json({ pages });
  } catch (err) {
    next(err);
  }
});

// Fetch click coordinates for a page URL
router.get('/heatmap', async (req, res, next) => {
  try {
    const pageKey = normalizePageKey(String(req.query.url || ''));
    if (!pageKey) {
      return res.status(400).json({ error: 'Valid "url" query param is required' });
    }

    const limit = parseLimit(req.query.limit, 10000, 20000);
    const clicks = await Event.find({ type: 'click', page_key: pageKey })
      .sort({ timestamp: -1 })
      .limit(limit)
      .select('session_id x y viewport page timestamp -_id')
      .lean();

    res.json({ page_key: pageKey, total: clicks.length, clicks });
  } catch (err) {
    next(err);
  }
});

export default router;
