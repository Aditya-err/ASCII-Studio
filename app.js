/* Minimalist Pure ASCII Real-Time Image & Video Renderer */

const PALETTES = {
  detailed: " .'`^\",:;Il!i><~+_-?][}{1)(|\\/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$",
  classic: " .:-=+*#%@",
  contrast: " .,:;i1tfLCG08@",
};

const CHAR_ASPECT = 0.52;
const CELL_W = 8;
const CELL_H = 14;

const state = {
  theme: "dark",
  detail: 180,
  bg: "keep",
  mode: "cinematic",
  palette: "detailed",
};

const workspace = document.getElementById("workspace");
const dropzone = document.getElementById("dropzone");
const fileInput = document.getElementById("fileInput");
const statusPill = document.getElementById("statusPill");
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

const presetsGrid = document.getElementById("presetsGrid");
const galleryGrid = document.getElementById("galleryGrid");
const backGalleryBtn = document.getElementById("backGalleryBtn");
const displayGrid = document.getElementById("displayGrid");
const originalBox = document.getElementById("originalBox");
const previewImg = document.getElementById("previewImg");
const sourceVideo = document.getElementById("sourceVideo");
const asciiStage = document.getElementById("asciiStage");
const asciiCanvas = document.getElementById("asciiCanvas");
const sampleCanvas = document.getElementById("sampleCanvas");

const asciiCtx = asciiCanvas.getContext("2d");
const sampleCtx = sampleCanvas.getContext("2d", { willReadFrequently: true });

let mediaType = null; // "image" | "video" | "preset" | null
let activePresetId = null;
const presetEngine = window.createPresetEngine();
const thumbEngines = [];
let galleryAnimId = null;
let currentFileName = "ascii-art";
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

function bindSegGroup(groupId, stateKey, onChange) {
  const group = document.getElementById(groupId);
  group.addEventListener("click", (e) => {
    const btn = e.target.closest(".seg-btn");
    if (!btn) return;
    group.querySelectorAll(".seg-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    state[stateKey] = btn.dataset.val;
    onChange();
  });
}

function stopRecordingIfActive() {
  if (mediaRecorder && isRecording) {
    isRecording = false;
    mediaRecorder.stop();
    recordVideoBtn.textContent = "Record Video";
    recordVideoBtn.classList.remove("recording");
  }
}

function stopVideoLoop() {
  if (animFrameId !== null) {
    cancelAnimationFrame(animFrameId);
    animFrameId = null;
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

function updateOriginalVisibility() {
  const show = previewCheck.checked && mediaType !== null;
  originalBox.classList.toggle("hidden", !show);
  displayGrid.classList.toggle("with-original", show);
}

function computeCutoutMask(pixels, cols, rows) {
  let br = 0, bg = 0, bb = 0, count = 0;
  for (let x = 0; x < cols; x++) {
    const t = x * 4;
    br += pixels[t]; bg += pixels[t + 1]; bb += pixels[t + 2];
    count++;
  }
  for (let y = 1; y < rows; y++) {
    const l = (y * cols) * 4;
    const r = (y * cols + (cols - 1)) * 4;
    br += pixels[l] + pixels[r];
    bg += pixels[l + 1] + pixels[r + 1];
    bb += pixels[l + 2] + pixels[r + 2];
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
      const dist = Math.sqrt(dr * dr + dg * dg + db * db);

      const nx = (x - cx) / (cols * 0.48);
      const ny = (y - cy) / (rows * 0.52);
      const radial = Math.sqrt(nx * nx + ny * ny);
      const thresh = 32 + Math.max(0, radial - 0.55) * 48;
      mask[idx] = Math.min(1, Math.max(0, (dist - thresh) / 28));
    }
  }
  return mask;
}

function renderFrameToAscii(sourceEl, srcW, srcH) {
  if (!srcW || !srcH) return;

  const cols = parseInt(state.detail, 10) || 180;
  const rows = Math.max(12, Math.round(cols * (srcH / srcW) * CHAR_ASPECT));
  const contrast = parseFloat(contrastRange.value);
  const gamma = parseFloat(gammaRange.value);
  const isLight = state.theme === "light";
  const invert = invertCheck.checked;
  const useCutout = state.bg === "cutout";
  const mode = state.mode;
  const ramp = PALETTES[state.palette] || PALETTES.detailed;
  const rampLen = ramp.length;

  sampleCanvas.width = cols;
  sampleCanvas.height = rows;
  sampleCtx.imageSmoothingEnabled = true;
  sampleCtx.imageSmoothingQuality = "high";
  sampleCtx.drawImage(sourceEl, 0, 0, cols, rows);
  const pixels = sampleCtx.getImageData(0, 0, cols, rows).data;
  const cutoutMask = useCutout ? computeCutoutMask(pixels, cols, rows) : null;

  // Compute raw luminance grid first so we can apply a fast 3x3 edge-sharpening pass
  const lumGrid = new Float32Array(cols * rows);
  for (let idx = 0; idx < cols * rows; idx++) {
    const i = idx * 4;
    let l = (0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2]) / 255.0;
    l = Math.min(1, Math.max(0, (l - 0.5) * contrast + 0.5));
    lumGrid[idx] = Math.pow(l, gamma);
  }

  // Subtle 3x3 unsharp mask to make eyes, eyebrows, lips, and edges crisp in DETAILED mode
  const sharpAmount = state.palette === "detailed" ? 0.45 : 0.22;
  const sharpGrid = new Float32Array(cols * rows);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const idx = y * cols + x;
      const center = lumGrid[idx];
      if (x === 0 || x === cols - 1 || y === 0 || y === rows - 1) {
        sharpGrid[idx] = center;
        continue;
      }
      const avg = (
        lumGrid[idx - 1] + lumGrid[idx + 1] +
        lumGrid[idx - cols] + lumGrid[idx + cols]
      ) * 0.25;
      sharpGrid[idx] = Math.min(1, Math.max(0, center + sharpAmount * (center - avg)));
    }
  }

  const outW = cols * CELL_W;
  const outH = rows * CELL_H;
  if (asciiCanvas.width !== outW || asciiCanvas.height !== outH) {
    asciiCanvas.width = outW;
    asciiCanvas.height = outH;
  }

  asciiCtx.fillStyle = isLight ? "#ffffff" : "#080808";
  asciiCtx.fillRect(0, 0, outW, outH);
  asciiCtx.font = `${CELL_H - 1}px "Cascadia Mono", "Consolas", monospace`;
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

      let lum = sharpGrid[idx];
      if (invert) lum = 1.0 - lum;

      const densityVal = isLight ? 1.0 - lum : lum;
      const ch = ramp[Math.min(rampLen - 1, Math.floor(densityVal * alpha * (rampLen - 1)))];
      line += ch;
      if (ch === " ") continue;

      if (mode === "color") {
        asciiCtx.fillStyle = `rgb(${r},${g},${b})`;
      } else if (mode === "matrix") {
        const mg = Math.min(255, Math.round(50 + lum * 205));
        const mr = Math.min(255, Math.round(Math.pow(lum, 2.2) * 140));
        asciiCtx.fillStyle = `rgb(${mr},${mg},${Math.round(mr * 0.7)})`;
      } else {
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
  metaInfo.textContent = `${srcW}x${srcH} -> ${cols}x${rows} ascii`;
}

function enableExports(enabled) {
  copyBtn.disabled = !enabled;
  downloadTxtBtn.disabled = !enabled;
  downloadHtmlBtn.disabled = !enabled;
  downloadPngBtn.disabled = !enabled;
  recordVideoBtn.disabled = !enabled || (mediaType !== "video" && mediaType !== "preset");
}

function stopGalleryLoop() {
  if (galleryAnimId !== null) {
    cancelAnimationFrame(galleryAnimId);
    galleryAnimId = null;
  }
}

function showGallery() {
  cleanupMedia();
  mediaType = null;
  activePresetId = null;
  workspace.classList.add("is-empty");
  galleryGrid.classList.remove("hidden");
  asciiCanvas.classList.add("hidden");
  backGalleryBtn.classList.add("hidden");
  videoBar.classList.add("hidden");
  recordVideoBtn.classList.add("hidden");
  originalBox.classList.add("hidden");
  displayGrid.classList.remove("with-original");
  presetsGrid.querySelectorAll(".preset-btn").forEach((b) => b.classList.remove("active"));
  enableExports(false);
  statusPill.textContent = "ready";
  metaInfo.textContent = "";
  startGalleryLoop();
}

function startGalleryLoop() {
  stopGalleryLoop();
  const startMs = performance.now();
  let lastDraw = 0;
  const tick = (now) => {
    if (mediaType !== null) return;
    // Render thumbnails at ~18 FPS to keep CPU super light
    if (now - lastDraw >= 55) {
      lastDraw = now;
      const tSec = (now - startMs) / 1000;
      const isLight = state.theme === "light";
      for (const item of thumbEngines) {
        item.engine.render(item.id, item.ctx, 44, 22, 5, 9, tSec, isLight);
      }
    }
    galleryAnimId = requestAnimationFrame(tick);
  };
  galleryAnimId = requestAnimationFrame(tick);
}

function startPreset(presetId) {
  stopGalleryLoop();
  cleanupMedia();
  mediaType = "preset";
  activePresetId = presetId;
  currentFileName = `preset_${presetId}`;
  workspace.classList.remove("is-empty");
  galleryGrid.classList.add("hidden");
  asciiCanvas.classList.remove("hidden");
  backGalleryBtn.classList.remove("hidden");
  videoBar.classList.add("hidden");
  recordVideoBtn.classList.remove("hidden");
  previewImg.classList.add("hidden");
  sourceVideo.classList.add("hidden");
  updateOriginalVisibility();
  enableExports(true);

  presetsGrid.querySelectorAll(".preset-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.preset === presetId);
  });
  const label = (window.ASCII_PRESETS.find((p) => p.id === presetId) || {}).label || presetId;
  statusPill.textContent = label;

  const startMs = performance.now();
  const loop = (now) => {
    if (mediaType !== "preset" || activePresetId !== presetId) return;
    const cols = parseInt(state.detail, 10) || 140;
    const rows = Math.max(24, Math.round(cols * 0.52 * 0.58));
    const outW = cols * CELL_W;
    const outH = rows * CELL_H;
    if (asciiCanvas.width !== outW || asciiCanvas.height !== outH) {
      asciiCanvas.width = outW;
      asciiCanvas.height = outH;
    }
    lastPlainText = presetEngine.render(
      presetId,
      asciiCtx,
      cols,
      rows,
      CELL_W,
      CELL_H,
      (now - startMs) / 1000,
      state.theme === "light"
    );
    metaInfo.textContent = `${cols}x${rows} live ascii`;
    animFrameId = requestAnimationFrame(loop);
  };
  animFrameId = requestAnimationFrame(loop);
}

// Populate left sidebar 10 preset buttons + right 3x4 live thumbnail gallery
window.ASCII_PRESETS.forEach((p) => {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "preset-btn";
  btn.dataset.preset = p.id;
  btn.textContent = p.label;
  btn.addEventListener("click", () => startPreset(p.id));
  presetsGrid.appendChild(btn);

  const card = document.createElement("button");
  card.type = "button";
  card.className = "gallery-card";
  const c = document.createElement("canvas");
  c.width = 44 * 5;
  c.height = 22 * 9;
  const title = document.createElement("div");
  title.className = "gallery-card-title";
  title.textContent = p.label;
  card.appendChild(c);
  card.appendChild(title);
  card.addEventListener("click", () => startPreset(p.id));
  galleryGrid.appendChild(card);

  thumbEngines.push({ id: p.id, ctx: c.getContext("2d"), engine: window.createPresetEngine() });
});

backGalleryBtn.addEventListener("click", showGallery);
startGalleryLoop();

function loadSelectedFile(file) {
  if (!file) return;
  stopGalleryLoop();
  cleanupMedia();
  activePresetId = null;
  presetsGrid.querySelectorAll(".preset-btn").forEach((b) => b.classList.remove("active"));

  currentFileName = file.name.replace(/\.[^.]+$/, "") || "ascii-art";
  activeObjectUrl = URL.createObjectURL(file);
  workspace.classList.remove("is-empty");
  galleryGrid.classList.add("hidden");
  asciiCanvas.classList.remove("hidden");
  backGalleryBtn.classList.remove("hidden");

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
      statusPill.textContent = file.name;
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
      statusPill.textContent = file.name;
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
    statusPill.textContent = `unsupported: ${file.name}`;
  }
}

function refreshStaticOrPaused() {
  if (mediaType === "image") {
    renderFrameToAscii(previewImg, previewImg.naturalWidth, previewImg.naturalHeight);
  } else if (mediaType === "video" && sourceVideo.paused) {
    renderFrameToAscii(sourceVideo, sourceVideo.videoWidth, sourceVideo.videoHeight);
  }
}

bindSegGroup("themeGroup", "theme", () => {
  asciiStage.classList.toggle("output-light", state.theme === "light");
  refreshStaticOrPaused();
});
bindSegGroup("detailGroup", "detail", refreshStaticOrPaused);
bindSegGroup("bgGroup", "bg", refreshStaticOrPaused);
bindSegGroup("modeGroup", "mode", refreshStaticOrPaused);
bindSegGroup("paletteGroup", "palette", refreshStaticOrPaused);

dropzone.addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    fileInput.click();
  }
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

contrastRange.addEventListener("input", () => {
  contrastVal.textContent = parseFloat(contrastRange.value).toFixed(2);
  refreshStaticOrPaused();
});
gammaRange.addEventListener("input", () => {
  gammaVal.textContent = parseFloat(gammaRange.value).toFixed(2);
  refreshStaticOrPaused();
});
invertCheck.addEventListener("change", refreshStaticOrPaused);
previewCheck.addEventListener("change", updateOriginalVisibility);

playPauseBtn.addEventListener("click", () => {
  if (mediaType === "video" && sourceVideo.paused) {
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
  statusPill.textContent = "copied ascii";
});

downloadTxtBtn.addEventListener("click", () => {
  const blob = new Blob([lastPlainText], { type: "text/plain;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${currentFileName}_ascii.txt`;
  a.click();
});

downloadHtmlBtn.addEventListener("click", () => {
  const isLight = state.theme === "light";
  const bg = isLight ? "#ffffff" : "#080808";
  const fg = isLight ? "#171717" : "#ededed";
  const escaped = lastPlainText.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${currentFileName}</title>` +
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
  if (mediaType !== "video" && mediaType !== "preset") return;
  if (isRecording) {
    stopRecordingIfActive();
    statusPill.textContent = "saved ascii video";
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

  if (mediaType === "video" && sourceVideo.paused) {
    sourceVideo.play();
    playPauseBtn.textContent = "Pause";
  }
  mediaRecorder.start(200);
  isRecording = true;
  recordVideoBtn.textContent = "Stop & Save";
  recordVideoBtn.classList.add("recording");
  statusPill.textContent = `recording .${ext}...`;
});
