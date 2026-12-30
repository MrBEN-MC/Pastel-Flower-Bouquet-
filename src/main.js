import { createBouquetScene } from "./geometry.js?v=13";
import { BouquetRenderer } from "./renderer.js?v=13";
import { THEMES } from "./themes.js?v=13";

function readConfigFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const theme = params.get("theme");
  return {
    recipientName: "for you SUDU BOOOLEEE ❤️",
    openingText: "Real flowers die. These don't.",
    closingText: "Yours, forever.",
    theme: theme && THEMES[theme] ? theme : "pastelPink",
  };
}

function buildShareUrl(config) {
  const url = new URL(window.location.href);
  url.searchParams.delete("to");
  url.searchParams.delete("open");
  url.searchParams.delete("close");
  url.searchParams.set("theme", config.theme);
  return url.toString();
}

const config = readConfigFromUrl();
const canvas = document.getElementById("stage");
const scene = createBouquetScene();
const renderer = new BouquetRenderer(canvas, scene);
renderer.setTheme(config.theme);
renderer.resize();

window.addEventListener("resize", () => renderer.resize());

// Camera orbit & zoom state (higher default viewing angle looking into the roses)
const DEFAULT_PITCH = -0.34;
const cameraState = {
  yaw: 0,
  pitch: DEFAULT_PITCH,
  targetYaw: 0,
  targetPitch: DEFAULT_PITCH,
  zoom: 1,
  targetZoom: 1,
};

let dragging = false;
let lastX = 0;
let lastY = 0;

const hint = document.getElementById("hint");
setTimeout(() => hint?.classList.add("hidden"), 5500);

canvas.addEventListener("pointerdown", (e) => {
  dragging = true;
  lastX = e.clientX;
  lastY = e.clientY;
  canvas.setPointerCapture(e.pointerId);
  hint?.classList.add("hidden");
});

canvas.addEventListener("pointermove", (e) => {
  if (!dragging) return;
  const dx = e.clientX - lastX;
  const dy = e.clientY - lastY;
  lastX = e.clientX;
  lastY = e.clientY;

  // Full 360-degree horizontal rotation + generous vertical tilt
  cameraState.targetYaw += dx * 0.0055;
  cameraState.targetPitch = Math.max(-0.85, Math.min(0.65, cameraState.targetPitch + dy * 0.0045));
});

const stopDrag = () => {
  dragging = false;
};
canvas.addEventListener("pointerup", stopDrag);
canvas.addEventListener("pointercancel", stopDrag);

canvas.addEventListener(
  "wheel",
  (e) => {
    e.preventDefault();
    const delta = -e.deltaY * 0.0012;
    cameraState.targetZoom = Math.max(0.55, Math.min(2.4, cameraState.targetZoom + delta));
    hint?.classList.add("hidden");
  },
  { passive: false }
);

// Timeline state
let startTime = performance.now();

function replay() {
  startTime = performance.now();
  cameraState.targetYaw = 0;
  cameraState.targetPitch = DEFAULT_PITCH;
  cameraState.targetZoom = 1;
}

// UI wiring
const drawer = document.getElementById("drawer");
const btnReplay = document.getElementById("btn-replay");
const btnCustomize = document.getElementById("btn-customize");
const btnClose = document.getElementById("btn-close");
const btnShare = document.getElementById("btn-share");

const themeChips = Array.from(document.querySelectorAll(".theme-chip"));

function syncThemeChips() {
  themeChips.forEach((chip) => {
    chip.classList.toggle("active", chip.dataset.theme === config.theme);
  });
  const activeTheme = THEMES[config.theme];
  if (activeTheme?.accentCss) {
    btnShare.style.background = activeTheme.accentCss;
  }
}
syncThemeChips();

btnReplay.addEventListener("click", replay);
btnCustomize.addEventListener("click", () => {
  const isOpen = drawer.classList.toggle("open");
  drawer.setAttribute("aria-hidden", String(!isOpen));
});
btnClose.addEventListener("click", () => {
  drawer.classList.remove("open");
  drawer.setAttribute("aria-hidden", "true");
});

themeChips.forEach((chip) => {
  chip.addEventListener("click", () => {
    const t = chip.dataset.theme;
    if (!t || !THEMES[t]) return;
    config.theme = t;
    renderer.setTheme(t);
    syncThemeChips();
  });
});

btnShare.addEventListener("click", async () => {
  const shareUrl = buildShareUrl(config);
  window.history.replaceState(null, "", shareUrl);
  try {
    await navigator.clipboard.writeText(shareUrl);
    btnShare.textContent = "Link Copied!";
  } catch {
    btnShare.textContent = "URL Updated";
  }
  setTimeout(() => {
    btnShare.textContent = "Copy Share Link";
  }, 2000);
});

// Animation loop
function tick(now) {
  const tSec = (now - startTime) / 1000;

  // Smooth camera damping
  cameraState.yaw += (cameraState.targetYaw - cameraState.yaw) * 0.1;
  cameraState.pitch += (cameraState.targetPitch - cameraState.pitch) * 0.1;
  cameraState.zoom += (cameraState.targetZoom - cameraState.zoom) * 0.1;

  renderer.render(tSec, cameraState, config);
  requestAnimationFrame(tick);
}

requestAnimationFrame(tick);
