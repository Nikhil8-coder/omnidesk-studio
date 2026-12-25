/**
 * Synthesizes a genuine playable WebM/MP4 sample video clip in-browser
 * using Canvas captureStream + MediaRecorder so the Video Studio works
 * 100% offline with zero external CDN dependencies.
 */
export async function generateSampleVideoBlob(durationMs = 3600): Promise<{ blob: Blob; mimeType: string } | null> {
  if (typeof document === 'undefined' || typeof MediaRecorder === 'undefined') {
    return null;
  }

  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 360;
  if (typeof canvas.captureStream !== 'function') {
    return null;
  }

  const mimeCandidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
    'video/mp4',
  ];
  const chosenMime = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m));
  if (!chosenMime) return null;

  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const stream = canvas.captureStream(24);
  const chunks: BlobPart[] = [];

  return new Promise((resolve) => {
    let settled = false;
    const finish = (result: { blob: Blob; mimeType: string } | null) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };

    try {
      const recorder = new MediaRecorder(stream, {
        mimeType: chosenMime,
        videoBitsPerSecond: 600_000,
      });

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        if (chunks.length === 0) {
          finish(null);
          return;
        }
        const cleanMime = chosenMime.split(';')[0];
        finish({ blob: new Blob(chunks, { type: cleanMime }), mimeType: cleanMime });
      };
      recorder.onerror = () => finish(null);

      const start = performance.now();
      recorder.start(100);

      const drawFrame = () => {
        const elapsed = performance.now() - start;
        const progress = Math.min(1, elapsed / durationMs);

        // Background gradient
        const grad = ctx.createLinearGradient(0, 0, 640, 360);
        grad.addColorStop(0, '#090d1a');
        grad.addColorStop(0.5, '#172554');
        grad.addColorStop(1, '#0f172a');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 640, 360);

        // Grid
        ctx.strokeStyle = 'rgba(99, 102, 241, 0.16)';
        ctx.lineWidth = 1;
        for (let x = 0; x < 640; x += 40) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, 360);
          ctx.stroke();
        }
        for (let y = 0; y < 360; y += 40) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(640, y);
          ctx.stroke();
        }

        // Animated sine waves
        for (let w = 0; w < 3; w++) {
          ctx.beginPath();
          ctx.strokeStyle = w === 0 ? '#6366f1' : w === 1 ? '#06b6d4' : '#ec4899';
          ctx.lineWidth = 3 - w * 0.5;
          for (let x = 0; x <= 640; x += 8) {
            const phase = progress * Math.PI * 6 + w * 1.1;
            const y = 180 + Math.sin(x * 0.02 + phase) * (36 - w * 6) * Math.sin(progress * Math.PI + 0.3);
            if (x === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }

        // Moving highlight orb
        const orbX = 110 + progress * 420;
        const orbY = 180 + Math.cos(progress * Math.PI * 4) * 55;
        const rad = ctx.createRadialGradient(orbX, orbY, 4, orbX, orbY, 38);
        rad.addColorStop(0, 'rgba(56, 189, 248, 0.95)');
        rad.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = rad;
        ctx.beginPath();
        ctx.arc(orbX, orbY, 38, 0, Math.PI * 2);
        ctx.fill();

        // Title & Timecode HUD
        ctx.fillStyle = '#f8fafc';
        ctx.font = '700 22px system-ui, sans-serif';
        ctx.fillText('OmniDesk Studio — Product Motion Reel', 36, 54);

        ctx.fillStyle = '#94a3b8';
        ctx.font = '500 13px system-ui, sans-serif';
        ctx.fillText('4K Canvas Render • Frame Snapshot & Speed Control Ready', 36, 80);

        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.fillRect(36, 296, 168, 32);
        ctx.strokeStyle = '#38bdf8';
        ctx.strokeRect(36, 296, 168, 32);
        ctx.fillStyle = '#e0f2fe';
        ctx.font = '600 13px monospace';
        ctx.fillText(`TC ${(elapsed / 1000).toFixed(2)}s / ${(durationMs / 1000).toFixed(2)}s`, 48, 317);

        if (elapsed < durationMs) {
          requestAnimationFrame(drawFrame);
        } else if (recorder.state === 'recording') {
          recorder.stop();
        }
      };

      requestAnimationFrame(drawFrame);
      setTimeout(() => {
        if (!settled && recorder.state === 'recording') {
          recorder.stop();
        }
      }, durationMs + 400);
    } catch {
      finish(null);
    }
  });
}
