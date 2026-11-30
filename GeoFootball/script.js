const ANKARA = [39.9334, 32.8597];
const $ = (id) => document.getElementById(id);

const MODES = {
  osimhen: {
    team: "GALATASARAY", title: "THE FINISHER", player: "VICTOR OSIMHEN",
    role: "Forvet · Şut görevi", avatar: "⚽", mission: "Golünü at!",
    description: "Haritadaki hedefe doğru şut çek. Hedefe yeterince yaklaşırsan gol!",
    instruction: "Kırmızı hedef işaretine mümkün olduğunca yakın bir noktaya tıkla. 65 metre içinde kalırsan gol!",
    progress: 1, type: "shot"
  },
  salah: {
    team: "TRABZONSPOR", title: "THE DRIBBLER", player: "MOHAMED SALAH",
    role: "Kanat · Top sürme görevi", avatar: "🏃", mission: "Kontrol noktalarını geç!",
    description: "Haritadaki üç kontrol noktasına sırayla ulaş. Her noktaya yaklaştığında topu ilerletirsin.",
    instruction: "Mavi kontrol noktalarına sırayla tıkla. Her noktaya 75 metre yaklaştığında başarılı sayılacak.",
    progress: 3, type: "dribble"
  },
  ederson: {
    team: "FENERBAHÇE", title: "THE GOALKEEPER", player: "EDERSON",
    role: "Kaleci · Kurtarış görevi", avatar: "🧤", mission: "Kaleyi gole kapat!",
    description: "Rakibin şut hedefini gör. Kaleciyi şut noktasına yönlendirerek kurtarış yap.",
    instruction: "Kırmızı şut hedefinin 55 metre yakınına tıkla. Yeterince yaklaşırsan kurtarış!",
    progress: 1, type: "save"
  },
  orkun: {
    team: "BEŞİKTAŞ", title: "THE PLAYMAKER", player: "ORKUN KÖKÇÜ",
    role: "Orta saha · Pas görevi", avatar: "🎯", mission: "Takım arkadaşını bul!",
    description: "Haritadaki takım arkadaşına isabetli pas ver. Üç başarılı pas yapmalısın.",
    instruction: "Mavi takım arkadaşı hedefine 65 metre yakınına tıkla. Üç başarılı pas yap!",
    progress: 3, type: "pass"
  }
};

let map = null;
let activeMode = null;
let playerMarker = null;
let targetMarker = null;
let checkpointMarkers = [];
let routeLine = null;
let score = 0;
let completed = 0;
let currentTarget = null;
let currentPlayer = null;
let checkpoints = [];
let toastTimeout = null;

function offsetPoint(origin, northMeters, eastMeters) {
  const lat = origin[0] + northMeters / 111320;
  const lon = origin[1] + eastMeters / (111320 * Math.cos(origin[0] * Math.PI / 180));
  return [lat, lon];
}
function randomPoint(origin, min = 180, max = 430) {
  const angle = Math.random() * Math.PI * 2;
  const distance = min + Math.random() * (max - min);
  return offsetPoint(origin, Math.sin(angle) * distance, Math.cos(angle) * distance);
}
function distanceMeters(a, b) {
  const R = 6371000;
  const rad = (v) => v * Math.PI / 180;
  const dLat = rad(b[0] - a[0]), dLon = rad(b[1] - a[1]);
  const x = Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}
function markerIcon(symbol, kind) {
  return L.divIcon({
    className: "custom-marker",
    html: `<div class="marker-pin marker-${kind}">${symbol}</div>`,
    iconSize: [28, 28], iconAnchor: [14, 14]
  });
}
function showToast(message, success = true) {
  const toast = $("resultToast");
  toast.textContent = message;
  toast.classList.toggle("fail", !success);
  toast.classList.remove("hidden");
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => toast.classList.add("hidden"), 2600);
}
function initMap() {
  if (map) { map.invalidateSize(); return; }
  map = L.map("map", { zoomControl: true }).setView(ANKARA, 15);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'
  }).addTo(map);
  map.on("click", onMapClick);
}
function clearGameLayers() {
  [playerMarker, targetMarker, routeLine, ...checkpointMarkers].forEach(layer => {
    if (layer && map && map.hasLayer(layer)) map.removeLayer(layer);
  });
  playerMarker = targetMarker = routeLine = null;
  checkpointMarkers = [];
}
function startGame(modeKey) {
  activeMode = MODES[modeKey];
  score = 0; completed = 0;
  $("homeScreen").classList.add("hidden");
  $("gameScreen").classList.remove("hidden");
  $("gameTeamLabel").textContent = activeMode.team;
  $("gameTitle").textContent = activeMode.title;
  $("playerName").textContent = activeMode.player;
  $("playerRole").textContent = activeMode.role;
  $("playerAvatar").textContent = activeMode.avatar;
  $("missionTitle").textContent = activeMode.mission;
  $("missionText").textContent = activeMode.description;
  $("instructionText").textContent = activeMode.instruction;
  $("progressText").textContent = `0 / ${activeMode.progress} TAMAMLANDI`;
  $("progressBar").style.width = "0%";
  $("scoreValue").textContent = "0";
  $("timerText").textContent = "HAZIR";
  $("coordinateText").textContent = "Koordinat: Haritaya tıkla";
  initMap();
  resetMission();
  setTimeout(() => map.invalidateSize(), 100);
}
function resetMission() {
  clearGameLayers();
  completed = 0; score = 0;
  $("scoreValue").textContent = "0";
  $("progressText").textContent = `0 / ${activeMode.progress} TAMAMLANDI`;
  $("progressBar").style.width = "0%";
  $("timerText").textContent = "HAZIR";
  currentPlayer = ANKARA;
  playerMarker = L.marker(currentPlayer, { icon: markerIcon(activeMode.avatar, "player") })
    .addTo(map).bindPopup(`<b>${activeMode.player}</b><br>Başlangıç noktası`);
  if (activeMode.type === "dribble") {
    checkpoints = [randomPoint(ANKARA, 160, 250), randomPoint(ANKARA, 250, 360), randomPoint(ANKARA, 350, 480)];
    drawCheckpoint();
  } else if (activeMode.type === "pass") {
    currentTarget = randomPoint(ANKARA, 220, 350);
    targetMarker = L.marker(currentTarget, { icon: markerIcon("T", "target") })
      .addTo(map).bindPopup("Takım arkadaşın");
  } else {
    currentTarget = randomPoint(ANKARA, 220, 350);
    targetMarker = L.marker(currentTarget, { icon: markerIcon(activeMode.type === "save" ? "⚽" : "🥅", "target") })
      .addTo(map).bindPopup(activeMode.type === "save" ? "Şutun gideceği nokta" : "Şut hedefi");
  }
  map.setView(ANKARA, 15);
}
function drawCheckpoint() {
  const point = checkpoints[completed];
  if (!point) return;
  checkpointMarkers.forEach(m => map.removeLayer(m));
  checkpointMarkers = [L.marker(point, { icon: markerIcon(String(completed + 1), "checkpoint") })
    .addTo(map).bindPopup(`Kontrol noktası ${completed + 1}`)];
  currentTarget = point;
}
function onMapClick(event) {
  if (!activeMode || completed >= activeMode.progress) return;
  const clicked = [event.latlng.lat, event.latlng.lng];
  $("coordinateText").textContent = `Koordinat: ${clicked[0].toFixed(5)}, ${clicked[1].toFixed(5)}`;
  const distance = distanceMeters(clicked, currentTarget);
  if (activeMode.type === "shot") handleShot(clicked, distance);
  if (activeMode.type === "save") handleSave(clicked, distance);
  if (activeMode.type === "pass") handlePass(clicked, distance);
  if (activeMode.type === "dribble") handleDribble(clicked, distance);
}
function updateProgress() {
  $("scoreValue").textContent = score;
  $("progressText").textContent = `${completed} / ${activeMode.progress} TAMAMLANDI`;
  $("progressBar").style.width = `${(completed / activeMode.progress) * 100}%`;
}
function handleShot(clicked, distance) {
  if (distance <= 65) {
    score += 100; completed = 1; updateProgress();
    showToast(`GOOOL! Hedeften ${Math.round(distance)} metre uzaktasın. +100 PUAN`);
    $("timerText").textContent = "GOL!";
  } else {
    showToast(`KAÇTI! Hedeften ${Math.round(distance)} metre uzaktasın. 65 metre içinde kalmalısın.`, false);
    $("timerText").textContent = "KAÇAN ŞUT";
  }
}
function handleSave(clicked, distance) {
  if (distance <= 55) {
    score += 100; completed = 1; updateProgress();
    showToast(`İNANILMAZ KURTARIŞ! Şut noktasına ${Math.round(distance)} metre. +100 PUAN`);
    $("timerText").textContent = "KURTARIŞ!";
  } else {
    showToast(`GOL! Şut noktasına ${Math.round(distance)} metre uzaktasın.`, false);
    $("timerText").textContent = "GOL YEDİN";
  }
}
function handlePass(clicked, distance) {
  if (distance <= 65) {
    score += 50; completed++;
    if (routeLine) map.removeLayer(routeLine);
    routeLine = L.polyline([currentPlayer, currentTarget], { color: "#5da7ef", weight: 4, dashArray: "7 7" }).addTo(map);
    currentPlayer = currentTarget;
    playerMarker.setLatLng(currentPlayer);
    updateProgress();
    if (completed >= activeMode.progress) {
      showToast("ÜÇTE ÜÇ! Mükemmel pas trafiği. GÖREV TAMAMLANDI!");
      $("timerText").textContent = "TAMAMLANDI";
    } else {
      showToast(`İSABETLİ PAS! +50 PUAN · ${completed}/3`);
      currentTarget = randomPoint(currentPlayer, 180, 300);
      targetMarker.setLatLng(currentTarget);
    }
  } else {
    showToast(`PAS HATALI! Hedeften ${Math.round(distance)} metre uzaktasın.`, false);
  }
}
function handleDribble(clicked, distance) {
  if (distance <= 75) {
    if (routeLine) map.removeLayer(routeLine);
    routeLine = L.polyline([currentPlayer, currentTarget], { color: "#a9e94a", weight: 5 }).addTo(map);
    currentPlayer = currentTarget;
    playerMarker.setLatLng(currentPlayer);
    score += 50; completed++;
    updateProgress();
    if (completed >= activeMode.progress) {
      checkpointMarkers.forEach(m => map.removeLayer(m));
      showToast("HARİKA! ÜÇ KONTROL NOKTASINI DA GEÇTİN. +150 PUAN");
      $("timerText").textContent = "TAMAMLANDI";
    } else {
      showToast(`GÜZEL HAREKET! ${completed}/3 kontrol noktası tamamlandı.`);
      drawCheckpoint();
    }
  } else {
    showToast(`TOPU KAYBETTİN! Kontrol noktasına ${Math.round(distance)} metre uzaktasın.`, false);
  }
}
function useMyLocation() {
  if (!navigator.geolocation) {
    showToast("Tarayıcın konum özelliğini desteklemiyor.", false); return;
  }
  $("timerText").textContent = "KONUM ALINIYOR";
  navigator.geolocation.getCurrentPosition(position => {
    const pos = [position.coords.latitude, position.coords.longitude];
    map.setView(pos, 16);
    $("coordinateText").textContent = `Konumun: ${pos[0].toFixed(5)}, ${pos[1].toFixed(5)}`;
    showToast("Konumun haritada gösterildi.");
    $("timerText").textContent = "HAZIR";
  }, () => {
    showToast("Konum izni alınamadı. Ankara haritasıyla devam edebilirsin.", false);
    $("timerText").textContent = "HAZIR";
  }, { enableHighAccuracy: true, timeout: 10000 });
}
function goHome() {
  activeMode = null;
  $("gameScreen").classList.add("hidden");
  $("homeScreen").classList.remove("hidden");
  $("resultToast").classList.add("hidden");
}
document.querySelectorAll(".team-card").forEach(card => card.addEventListener("click", () => startGame(card.dataset.team)));
$("backButton").addEventListener("click", goHome);
$("homeBrand").addEventListener("click", event => { event.preventDefault(); goHome(); });
$("restartButton").addEventListener("click", resetMission);
$("locationButton").addEventListener("click", useMyLocation);
