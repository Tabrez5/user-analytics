import { useCallback, useEffect, useState } from 'react';
import { getSessions, getSessionEvents } from '../api.js';
import { shortId, timeAgo, clock, fullDate, pathOf, gap, duration } from '../format.js';

export default function Sessions() {
  const [sessions, setSessions] = useState(null);
  const [error, setError] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const loadSessions = useCallback(async () => {
    try {
      setError('');
      const list = await getSessions();
      setSessions(list);
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    loadSessions();
  }, [loadSessions]);

  function handleRefresh() {
    loadSessions();
    setRefreshTick((n) => n + 1);
  }

  const selectedSession = sessions?.find((s) => s.session_id === selectedId);

  return (
    <div className="split">
      <section className="panel list-panel">
        <div className="panel-head">
          <h2>
            Sessions {sessions && <span className="count">{sessions.length}</span>}
          </h2>
          <button className="btn-quiet" onClick={handleRefresh}>
            Refresh
          </button>
        </div>

        {error && <p className="notice error">{error}</p>}
        {!error && !sessions && <p className="notice">Loading sessions...</p>}
        {sessions?.length === 0 && (
          <p className="notice">
            No sessions yet. Open <code>/demo.html</code>, interact with the page, then refresh.
          </p>
        )}

        <ul className="session-list">
          {sessions?.map((session) => (
            <li key={session.session_id}>
              <button
                className={session.session_id === selectedId ? 'session active' : 'session'}
                onClick={() => setSelectedId(session.session_id)}
              >
                <span className="session-top">
                  <span className="mono">{shortId(session.session_id)}</span>
                  <span className="muted">{timeAgo(session.last_seen)}</span>
                </span>
                <span className="session-bottom">
                  <strong>{session.total_events}</strong> events
                  <span className="muted">
                    {session.page_views} views, {session.clicks} clicks
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="panel detail-panel">
        {selectedId ? (
          <Journey id={selectedId} summary={selectedSession} refreshTick={refreshTick} />
        ) : (
          <p className="notice">Select a session to view its user journey.</p>
        )}
      </section>
    </div>
  );
}

function Journey({ id, summary, refreshTick }) {
  const [events, setEvents] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setEvents(null);
    setError('');

    getSessionEvents(id)
      .then((data) => {
        if (!cancelled) setEvents(data);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      });

    return () => {
      cancelled = true;
    };
  }, [id, refreshTick]);

  return (
    <>
      <div className="panel-head">
        <div>
          <h2>User Journey</h2>
          <p className="mono muted small">{id}</p>
        </div>
        {summary && (
          <dl className="facts">
            <div>
              <dt>Started</dt>
              <dd>{fullDate(summary.first_seen)}</dd>
            </div>
            <div>
              <dt>Duration</dt>
              <dd>{duration(new Date(summary.last_seen) - new Date(summary.first_seen))}</dd>
            </div>
            <div>
              <dt>Pages</dt>
              <dd>{summary.pages_visited}</dd>
            </div>
          </dl>
        )}
      </div>

      {error && <p className="notice error">{error}</p>}
      {!error && !events && <p className="notice">Loading events...</p>}

      <ol className="timeline">
        {events?.map((ev, index) => (
          <li key={ev._id} className={`step ${ev.type}`}>
            <span className="marker" />
            <div className="step-body">
              <div className="step-main">
                {ev.type === 'page_view' ? (
                  <span>
                    Viewed <span className="mono">{pathOf(ev.page_url)}</span>
                  </span>
                ) : (
                  <span>
                    Clicked at <span className="mono">({ev.x}, {ev.y})</span> on{' '}
                    <span className="mono">{pathOf(ev.page_url)}</span>
                  </span>
                )}
              </div>
              <div className="step-meta">
                <span className="mono">{clock(ev.timestamp)}</span>
                {index > 0 && <span>{gap(events[index - 1].timestamp, ev.timestamp)}</span>}
              </div>
            </div>
          </li>
        ))}
      </ol>
    </>
  );
}
