/* Pure ASCII Real-Time Image & Video Renderer (Client-Side) */

const PALETTES = {
  detailed: " .'`^\",:;Il!i><~+_-?][}{1)(|\\/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$",
  classic: " .:-=+*#%@",
  contrast: " .,:;i1tfLCG08@",
  minimal: " .-+*#",
};

const CHAR_ASPECT = 0.52;
const CELL_W = 6;
const CELL_H = 11;

const dropzone = document.getElementById("dropzone");
const fileInput = document.getElementById("fileInput");
const statusPill = document.getElementById("statusPill");
const themeSelect = document.getElementById("themeSelect");
const detailSelect = document.getElementById("detailSelect");
const bgSelect = document.getElementById("bgSelect");
const modeSelect = document.getElementById("modeSelect");
const paletteSelect = document.getElementById("paletteSelect");
const contrastRange = document.getElementById("contrastRange");
const contrastVal = document.getElementById("contrastVal");
const gammaRange = document.getElementById("gammaRange");
const gammaVal = document.getElementById("gammaVal");
const invertCheck = document.getElementById("invertCheck");
const previewCheck = document.getElementById("previewCheck");

const videoBar = document.getElementById("videoBar");
const playPauseBtn = document.getElementById("playPauseBtn");
const restartBtn = document.getElementById("restartBtn");
const muteBtn = document.getElementById("muteBtn");
const seekBar = document.getElementById("seekBar");
const timeLabel = document.getElementById("timeLabel");

const copyBtn = document.getElementById("copyBtn");
const downloadTxtBtn = document.getElementById("downloadTxtBtn");
const downloadHtmlBtn = document.getElementById("downloadHtmlBtn");
const downloadPngBtn = document.getElementById("downloadPngBtn");
const recordVideoBtn = document.getElementById("recordVideoBtn");
const metaInfo = document.getElementById("metaInfo");

const displayGrid = document.getElementById("displayGrid");
const originalBox = document.getElementById("originalBox");
const previewImg = document.getElementById("previewImg");
const sourceVideo = document.getElementById("sourceVideo");
const asciiCanvas = document.getElementById("asciiCanvas");
const sampleCanvas = document.getElementById("sampleCanvas");
const emptyState = document.getElementById("emptyState");

const asciiCtx = asciiCanvas.getContext("2d");
const sampleCtx = sampleCanvas.getContext("2d", { willReadFrequently: true });

let mediaType = null; // "image" | "video"
let currentFileName = "ascii-art";
let activeObjectUrl = null;
let animFrameId = null;
let lastPlainText = "";
let mediaRecorder = null;
let recordedChunks = [];
let isRecording = false;

function formatTime(sec) {
  if (!Number.isFinite(sec)) return "0:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function stopVideoLoop() {
  if (animFrameId !== null) {
    cancelAnimationFrame(animFrameId);
    animFrameId = null;
  }
}

function stopRecordingIfActive() {
  if (mediaRecorder && isRecording) {
    isRecording = false;
    mediaRecorder.stop();
    recordVideoBtn.textContent = "Record Video";
    recordVideoBtn.classList.remove("recording");
  }
}

function cleanupMedia() {
  stopRecordingIfActive();
  stopVideoLoop();
  sourceVideo.pause();
  sourceVideo.removeAttribute("src");
  sourceVideo.load();
  previewImg.removeAttribute("src");
  if (activeObjectUrl) {
    URL.revokeObjectURL(activeObjectUrl);
    activeObjectUrl = null;
  }
}

function applyTheme() {
  const isLight = themeSelect.value === "light";
  document.body.classList.toggle("light-theme", isLight);
  refreshStaticOrPaused();
}

function updateOriginalVisibility() {
  const show = previewCheck.checked && mediaType !== null;
  originalBox.classList.toggle("hidden", !show);
  displayGrid.classList.toggle("with-original", show);
}

/**
 * Estimate background RGB from border pixels and compute foreground alpha (0..1)
 * with a gentle center-subject spatial prior for fast client-side Auto Cutout.
 */
function computeCutoutMask(pixels, cols, rows) {
  let br = 0, bg = 0, bb = 0, count = 0;
  for (let x = 0; x < cols; x++) {
    const topIdx = x * 4;
    br += pixels[topIdx]; bg += pixels[topIdx + 1]; bb += pixels[topIdx + 2];
    count++;
  }
  for (let y = 1; y < rows; y++) {
    const lIdx = (y * cols) * 4;
    const rIdx = (y * cols + (cols - 1)) * 4;
    br += pixels[lIdx] + pixels[rIdx];
    bg += pixels[lIdx + 1] + pixels[rIdx + 1];
    bb += pixels[lIdx + 2] + pixels[rIdx + 2];
    count += 2;
  }
  br /= count; bg /= count; bb /= count;

  const mask = new Float32Array(cols * rows);
  const cx = cols * 0.5;
  const cy = rows * 0.48;

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const idx = y * cols + x;
      const p = idx * 4;
      const dr = pixels[p] - br;
      const dg = pixels[p + 1] - bg;
      const db = pixels[p + 2] - bb;
      const colorDist = Math.sqrt(dr * dr + dg * dg + db * db);

      // Normalized elliptical distance from center (subject is usually near center)
      const nx = (x - cx) / (cols * 0.48);
      const ny = (y - cy) / (rows * 0.52);
      const radial = Math.sqrt(nx * nx + ny * ny);

      // Require higher color difference near the outer edges, softer threshold near center
      const threshold = 32 + Math.max(0, radial - 0.55) * 48;
      const alpha = Math.min(1, Math.max(0, (colorDist - threshold) / 28));
      mask[idx] = alpha;
    }
  }
  return mask;
}

function renderFrameToAscii(sourceEl, srcW, srcH) {
  if (!srcW || !srcH) return;

  const detailPx = parseInt(detailSelect.value, 10) || 1000;
  const cols = Math.max(48, Math.round(detailPx / CELL_W));
  const rows = Math.max(12, Math.round(cols * (srcH / srcW) * CHAR_ASPECT));
  const contrast = parseFloat(contrastRange.value);
  const gamma = parseFloat(gammaRange.value);
  const isLight = themeSelect.value === "light";
  const invert = invertCheck.checked;
  const useCutout = bgSelect.value === "cutout";
  const mode = modeSelect.value;
  const ramp = PALETTES[paletteSelect.value] || PALETTES.detailed;
  const rampLen = ramp.length;

  sampleCanvas.width = cols;
  sampleCanvas.height = rows;
  sampleCtx.drawImage(sourceEl, 0, 0, cols, rows);
  const pixels = sampleCtx.getImageData(0, 0, cols, rows).data;
  const cutoutMask = useCutout ? computeCutoutMask(pixels, cols, rows) : null;

  const outW = cols * CELL_W;
  const outH = rows * CELL_H;
  if (asciiCanvas.width !== outW || asciiCanvas.height !== outH) {
    asciiCanvas.width = outW;
    asciiCanvas.height = outH;
  }

  asciiCtx.fillStyle = isLight ? "#ffffff" : "#000000";
  asciiCtx.fillRect(0, 0, outW, outH);
  asciiCtx.font = `${CELL_H - 1}px "Cascadia Mono", "Consolas", "Courier New", monospace`;
  asciiCtx.textBaseline = "top";

  const textLines = [];
  for (let y = 0; y < rows; y++) {
    let line = "";
    const py = y * CELL_H;
    for (let x = 0; x < cols; x++) {
      const idx = y * cols + x;
      const i = idx * 4;
      const alpha = cutoutMask ? cutoutMask[idx] : 1.0;

      if (alpha < 0.12) {
        line += " ";
        continue;
      }

      const r = pixels[i];
      const g = pixels[i + 1];
      const b = pixels[i + 2];

      let lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255.0;
      lum = Math.min(1, Math.max(0, (lum - 0.5) * contrast + 0.5));
      lum = Math.pow(lum, gamma);
      if (invert) lum = 1.0 - lum;

      // On light theme, darker regions should use denser characters (ink-on-paper)
      const densityVal = isLight ? 1.0 - lum : lum;
      const effectiveDensity = densityVal * alpha;
      const ch = ramp[Math.min(rampLen - 1, Math.floor(effectiveDensity * (rampLen - 1)))];
      line += ch;
      if (ch === " ") continue;

      if (mode === "color") {
        asciiCtx.fillStyle = `rgb(${r},${g},${b})`;
      } else if (mode === "matrix") {
        const mg = Math.min(255, Math.round(50 + lum * 205));
        const mr = Math.min(255, Math.round(Math.pow(lum, 2.2) * 140));
        asciiCtx.fillStyle = `rgb(${mr},${mg},${Math.round(mr * 0.7)})`;
      } else if (mode === "monochrome") {
        asciiCtx.fillStyle = isLight ? "#0f172a" : "#e6edf7";
      } else {
        // Cinematic B&W adapts naturally to dark or light theme
        const v = isLight
          ? Math.max(10, Math.round((1.0 - lum) * 200))
          : Math.min(255, Math.round(45 + lum * 210));
        asciiCtx.fillStyle = isLight ? `rgb(${255 - v},${255 - v},${255 - v})` : `rgb(${v},${v},${v})`;
      }
      asciiCtx.fillText(ch, x * CELL_W, py);
    }
    textLines.push(line);
  }

  lastPlainText = textLines.join("\n");
  metaInfo.textContent = `${srcW}x${srcH} -> ${cols}x${rows} ASCII (${detailPx}px)`;
}

function enableExports(enabled) {
  copyBtn.disabled = !enabled;
  downloadTxtBtn.disabled = !enabled;
  downloadHtmlBtn.disabled = !enabled;
  downloadPngBtn.disabled = !enabled;
  recordVideoBtn.disabled = !enabled || mediaType !== "video";
}

function loadSelectedFile(file) {
  if (!file) return;
  cleanupMedia();

  currentFileName = file.name.replace(/\.[^.]+$/, "") || "ascii-art";
  activeObjectUrl = URL.createObjectURL(file);
  emptyState.classList.add("hidden");
  asciiCanvas.classList.remove("hidden");

  if (file.type.startsWith("image/")) {
    mediaType = "image";
    videoBar.classList.add("hidden");
    recordVideoBtn.classList.add("hidden");
    sourceVideo.classList.add("hidden");
    previewImg.classList.remove("hidden");

    previewImg.onload = () => {
      renderFrameToAscii(previewImg, previewImg.naturalWidth, previewImg.naturalHeight);
      enableExports(true);
      updateOriginalVisibility();
      statusPill.textContent = `Loaded Image: ${file.name}`;
    };
    previewImg.src = activeObjectUrl;
  } else if (file.type.startsWith("video/")) {
    mediaType = "video";
    videoBar.classList.remove("hidden");
    recordVideoBtn.classList.remove("hidden");
    previewImg.classList.add("hidden");
    sourceVideo.classList.remove("hidden");
    sourceVideo.muted = true;
    muteBtn.textContent = "Unmute";

    sourceVideo.onloadedmetadata = () => {
      seekBar.max = sourceVideo.duration || 100;
      timeLabel.textContent = `0:00 / ${formatTime(sourceVideo.duration)}`;
      enableExports(true);
      updateOriginalVisibility();
      statusPill.textContent = `Playing Video: ${file.name}`;
      sourceVideo.play().catch(() => {});
      playPauseBtn.textContent = "Pause";

      const tick = () => {
        if (mediaType !== "video") return;
        if (!sourceVideo.paused && !sourceVideo.ended) {
          renderFrameToAscii(sourceVideo, sourceVideo.videoWidth, sourceVideo.videoHeight);
          seekBar.value = sourceVideo.currentTime;
          timeLabel.textContent = `${formatTime(sourceVideo.currentTime)} / ${formatTime(sourceVideo.duration)}`;
        }
        animFrameId = requestAnimationFrame(tick);
      };
      tick();
    };
    sourceVideo.src = activeObjectUrl;
  } else {
    statusPill.textContent = `Unsupported file type: ${file.type || file.name}`;
  }
}

// Event Listeners
dropzone.addEventListener("click", () => fileInput.click());
dropzone.addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") fileInput.click();
});
dropzone.addEventListener("dragover", (e) => {
  e.preventDefault();
  dropzone.classList.add("dragover");
});
dropzone.addEventListener("dragleave", () => dropzone.classList.remove("dragover"));
dropzone.addEventListener("drop", (e) => {
  e.preventDefault();
  dropzone.classList.remove("dragover");
  if (e.dataTransfer.files.length > 0) loadSelectedFile(e.dataTransfer.files[0]);
});
fileInput.addEventListener("change", (e) => {
  if (e.target.files.length > 0) loadSelectedFile(e.target.files[0]);
});

function refreshStaticOrPaused() {
  if (mediaType === "image") {
    renderFrameToAscii(previewImg, previewImg.naturalWidth, previewImg.naturalHeight);
  } else if (mediaType === "video" && sourceVideo.paused) {
    renderFrameToAscii(sourceVideo, sourceVideo.videoWidth, sourceVideo.videoHeight);
  }
}

themeSelect.addEventListener("change", applyTheme);
[detailSelect, bgSelect, modeSelect, paletteSelect, invertCheck].forEach((el) =>
  el.addEventListener("change", refreshStaticOrPaused)
);
contrastRange.addEventListener("input", () => {
  contrastVal.textContent = parseFloat(contrastRange.value).toFixed(2);
  refreshStaticOrPaused();
});
gammaRange.addEventListener("input", () => {
  gammaVal.textContent = parseFloat(gammaRange.value).toFixed(2);
  refreshStaticOrPaused();
});
previewCheck.addEventListener("change", updateOriginalVisibility);

playPauseBtn.addEventListener("click", () => {
  if (sourceVideo.paused) {
    sourceVideo.play();
    playPauseBtn.textContent = "Pause";
  } else {
    sourceVideo.pause();
    playPauseBtn.textContent = "Play";
  }
});

restartBtn.addEventListener("click", () => {
  sourceVideo.currentTime = 0;
  sourceVideo.play();
  playPauseBtn.textContent = "Pause";
});

muteBtn.addEventListener("click", () => {
  sourceVideo.muted = !sourceVideo.muted;
  muteBtn.textContent = sourceVideo.muted ? "Unmute" : "Mute";
});

seekBar.addEventListener("input", () => {
  sourceVideo.currentTime = parseFloat(seekBar.value);
  timeLabel.textContent = `${formatTime(sourceVideo.currentTime)} / ${formatTime(sourceVideo.duration)}`;
  if (sourceVideo.paused) {
    renderFrameToAscii(sourceVideo, sourceVideo.videoWidth, sourceVideo.videoHeight);
  }
});

copyBtn.addEventListener("click", async () => {
  if (!lastPlainText) return;
  await navigator.clipboard.writeText(lastPlainText);
  statusPill.textContent = "Copied ASCII text to clipboard!";
});

downloadTxtBtn.addEventListener("click", () => {
  const blob = new Blob([lastPlainText], { type: "text/plain;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${currentFileName}_ascii.txt`;
  a.click();
});

downloadHtmlBtn.addEventListener("click", () => {
  const isLight = themeSelect.value === "light";
  const bg = isLight ? "#ffffff" : "#000000";
  const fg = isLight ? "#0f172a" : "#e6edf7";
  const escaped = lastPlainText.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${currentFileName} ASCII</title>` +
    `<style>body{background:${bg};color:${fg};margin:0;padding:20px;display:flex;justify-content:center}` +
    `pre{font-family:'Cascadia Mono','Consolas',monospace;font-size:8px;line-height:1.05}</style></head>` +
    `<body><pre>${escaped}</pre></body></html>`;
  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${currentFileName}_ascii.html`;
  a.click();
});

downloadPngBtn.addEventListener("click", () => {
  const a = document.createElement("a");
  a.href = asciiCanvas.toDataURL("image/png");
  a.download = `${currentFileName}_ascii.png`;
  a.click();
});

recordVideoBtn.addEventListener("click", () => {
  if (mediaType !== "video") return;
  if (isRecording) {
    stopRecordingIfActive();
    statusPill.textContent = "Saved ASCII video!";
    return;
  }

  const stream = asciiCanvas.captureStream(30);
  const mimeType = MediaRecorder.isTypeSupported("video/mp4")
    ? "video/mp4"
    : MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
      ? "video/webm;codecs=vp9"
      : "video/webm";
  const ext = mimeType.includes("mp4") ? "mp4" : "webm";

  recordedChunks = [];
  mediaRecorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 4_000_000 });
  mediaRecorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) recordedChunks.push(e.data);
  };
  mediaRecorder.onstop = () => {
    const blob = new Blob(recordedChunks, { type: mimeType });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${currentFileName}_ascii.${ext}`;
    a.click();
  };

  if (sourceVideo.paused) {
    sourceVideo.play();
    playPauseBtn.textContent = "Pause";
  }
  mediaRecorder.start(200);
  isRecording = true;
  recordVideoBtn.textContent = "Stop & Save Video";
  recordVideoBtn.classList.add("recording");
  statusPill.textContent = `Recording ASCII video (.${ext})... click Stop & Save when done`;
});
