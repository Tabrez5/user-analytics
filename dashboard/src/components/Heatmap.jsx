import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getPages, getHeatmap } from '../api.js';
import { pathOf, hostOf } from '../format.js';

const HEAT_RADIUS = 28;
let cachedPalette = null;

function getColorPalette() {
  if (cachedPalette) return cachedPalette;
  const paletteCanvas = document.createElement('canvas');
  paletteCanvas.width = 1;
  paletteCanvas.height = 256;
  const ctx = paletteCanvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, 'rgba(37, 99, 235, 0)');
  grad.addColorStop(0.25, 'rgba(37, 99, 235, 0.55)');
  grad.addColorStop(0.45, 'rgba(6, 182, 212, 0.75)');
  grad.addColorStop(0.65, 'rgba(34, 197, 94, 0.85)');
  grad.addColorStop(0.85, 'rgba(234, 179, 8, 0.9)');
  grad.addColorStop(1.0, 'rgba(220, 38, 38, 0.95)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1, 256);
  cachedPalette = ctx.getImageData(0, 0, 1, 256).data;
  return cachedPalette;
}

// Pick the most common recorded page width so the iframe renders at the same width users clicked on
function pickReferenceLayout(clicks) {
  if (!clicks.length) return { width: 1280, height: 800 };
  const counts = new Map();
  for (const c of clicks) {
    const w = c.page?.w || c.viewport?.w || 1280;
    counts.set(w, (counts.get(w) || 0) + 1);
  }
  let bestWidth = 1280;
  let bestCount = -1;
  for (const [w, count] of counts.entries()) {
    if (count > bestCount) {
      bestWidth = w;
      bestCount = count;
    }
  }
  const match = clicks.find((c) => (c.page?.w || c.viewport?.w || 1280) === bestWidth);
  const height = match?.page?.h || match?.viewport?.h || 800;
  return { width: bestWidth, height };
}

function mapPoints(clicks, refWidth) {
  return clicks.map((click) => {
    const pw = click.page?.w || click.viewport?.w || refWidth;
    const x = pw === refWidth ? click.x : click.x * (refWidth / pw);
    return { x, y: click.y };
  });
}

export default function Heatmap() {
  const [pages, setPages] = useState(null);
  const [selectedUrl, setSelectedUrl] = useState('');
  const [heatmapData, setHeatmapData] = useState(null);
  const [error, setError] = useState('');
  const [mode, setMode] = useState('dots');
  const [showPreview, setShowPreview] = useState(true);
  const [viewerWidth, setViewerWidth] = useState(0);
  const [refreshTick, setRefreshTick] = useState(0);

  const viewerRef = useRef(null);
  const canvasRef = useRef(null);

  const loadPages = useCallback(() => {
    getPages()
      .then((list) => {
        setPages(list);
        setSelectedUrl((prev) => prev || (list.length ? list[0].page_key : ''));
      })
      .catch((err) => setError(err.message));
  }, []);

  useEffect(() => {
    loadPages();
  }, [loadPages]);

  useEffect(() => {
    if (!selectedUrl) return;
    let cancelled = false;
    setHeatmapData(null);
    setError('');

    getHeatmap(selectedUrl)
      .then((res) => {
        if (!cancelled) setHeatmapData(res);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedUrl, refreshTick]);

  useEffect(() => {
    const el = viewerRef.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      setViewerWidth(Math.floor(entry.contentRect.width));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [pages]);

  const refLayout = useMemo(() => {
    if (!heatmapData?.clicks?.length) {
      return { width: viewerWidth || 1280, height: 600 };
    }
    return pickReferenceLayout(heatmapData.clicks);
  }, [heatmapData, viewerWidth]);

  const points = useMemo(() => {
    if (!heatmapData?.clicks) return [];
    return mapPoints(heatmapData.clicks, refLayout.width);
  }, [heatmapData, refLayout.width]);

  const stageWidth = refLayout.width;
  const stageHeight = useMemo(() => {
    const maxY = points.length ? Math.max(...points.map((p) => p.y)) + HEAT_RADIUS : 0;
    return Math.min(8000, Math.ceil(Math.max(refLayout.height, maxY, 480)));
  }, [points, refLayout.height]);

  const fitScale = viewerWidth && stageWidth ? Math.min(1, viewerWidth / stageWidth) : 1;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !stageWidth || !stageHeight) return;

    canvas.width = stageWidth;
    canvas.height = stageHeight;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, stageWidth, stageHeight);

    if (mode === 'dots') {
      ctx.fillStyle = 'rgba(220, 38, 38, 0.65)';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
      ctx.lineWidth = 1.5;
      for (const pt of points) {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      return;
    }

    for (const pt of points) {
      const grad = ctx.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, HEAT_RADIUS);
      grad.addColorStop(0, 'rgba(0, 0, 0, 0.25)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(pt.x - HEAT_RADIUS, pt.y - HEAT_RADIUS, HEAT_RADIUS * 2, HEAT_RADIUS * 2);
    }

    const imgData = ctx.getImageData(0, 0, stageWidth, stageHeight);
    const pixels = imgData.data;
    const palette = getColorPalette();

    for (let i = 0; i < pixels.length; i += 4) {
      const alpha = pixels[i + 3];
      if (!alpha) continue;
      const offset = alpha * 4;
      pixels[i] = palette[offset];
      pixels[i + 1] = palette[offset + 1];
      pixels[i + 2] = palette[offset + 2];
      pixels[i + 3] = palette[offset + 3];
    }

    ctx.putImageData(imgData, 0, 0);
  }, [points, stageWidth, stageHeight, mode]);

  const sessionCount = heatmapData
    ? new Set(heatmapData.clicks.map((c) => c.session_id)).size
    : 0;

  function handleRefresh() {
    loadPages();
    setRefreshTick((n) => n + 1);
  }

  return (
    <section className="panel heatmap-panel">
      <div className="panel-head wrap">
        <h2>Click Heatmap</h2>
        <div className="controls">
          <label className="field">
            <span>Page URL</span>
            <select
              value={selectedUrl}
              onChange={(e) => setSelectedUrl(e.target.value)}
              disabled={!pages?.length}
            >
              {pages?.map((p) => (
                <option key={p.page_key} value={p.page_key}>
                  {hostOf(p.page_key)}
                  {pathOf(p.page_key)} ({p.clicks} clicks)
                </option>
              ))}
            </select>
          </label>

          <div className="segmented">
            <button className={mode === 'dots' ? 'on' : ''} onClick={() => setMode('dots')}>
              Dots
            </button>
            <button className={mode === 'heat' ? 'on' : ''} onClick={() => setMode('heat')}>
              Heat
            </button>
          </div>

          <label className="check">
            <input
              type="checkbox"
              checked={showPreview}
              onChange={(e) => setShowPreview(e.target.checked)}
            />
            Show page preview
          </label>

          <button className="btn-quiet" onClick={handleRefresh}>
            Refresh
          </button>
        </div>
      </div>

      {error && <p className="notice error">{error}</p>}
      {pages?.length === 0 && (
        <p className="notice">
          No tracked pages yet. Visit <code>/demo.html</code>, click around, and refresh.
        </p>
      )}
      {heatmapData && (
        <p className="summary">
          <strong>{heatmapData.total}</strong> clicks across <strong>{sessionCount}</strong> sessions on{' '}
          <span className="mono">{pathOf(heatmapData.page_key)}</span>
          {heatmapData.total === 0 && ' (no clicks recorded yet)'}
        </p>
      )}

      <div className="viewer" ref={viewerRef}>
        {viewerWidth > 0 && selectedUrl && (
          <div
            style={{
              width: Math.floor(stageWidth * fitScale),
              height: Math.floor(stageHeight * fitScale),
              position: 'relative',
              overflow: 'hidden',
            }}
          >
            <div
              className="stage"
              style={{
                width: stageWidth,
                height: stageHeight,
                transform: `scale(${fitScale})`,
                transformOrigin: 'top left',
              }}
            >
              {showPreview && (
                <iframe
                  className="page-frame"
                  name="ua-heatmap-preview"
                  src={selectedUrl}
                  title="Page preview"
                  scrolling="no"
                  tabIndex={-1}
                  style={{ width: stageWidth, height: stageHeight }}
                />
              )}
              <canvas ref={canvasRef} className="overlay" />
            </div>
          </div>
        )}
      </div>

      {showPreview && selectedUrl && (
        <p className="hint">
          Note: External sites that block iframe embedding will appear blank; uncheck "Show page preview" to view clicks on the grid alone.
        </p>
      )}
    </section>
  );
}
