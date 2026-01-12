// ================= MAP SETUP =================
const map = L.map("map").setView([28.5244, 77.1855], 12);

L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
  attribution: "© OpenStreetMap"
}).addTo(map);

let placeDetails = {};
let roadmapMarkers = [];
let routeLine = null;

// ================= LOAD PLACE DETAILS =================
fetch("placeDetails.json")
  .then(res => res.json())
  .then(data => placeDetails = data);

// ================= GEOCODING =================
async function geocode(place) {
  // Handle common spelling mistakes
  if (place.toLowerCase().includes("qutab")) {
    place = "Qutub Minar";
  }

  const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(place)}`;
  const res = await fetch(url);
  const data = await res.json();

  if (!data.length) return null;

  return {
    lat: parseFloat(data[0].lat),
    lon: parseFloat(data[0].lon)
  };
}

// ================= FETCH TOURIST SPOTS =================
async function fetchTouristSpots() {
  const query = `
  [out:json];
  (
    node["tourism"="museum"](28.45,77.15,28.60,77.30);
    node["tourism"="attraction"](28.45,77.15,28.60,77.30);
    node["historic"](28.45,77.15,28.60,77.30);
    node["leisure"="park"](28.45,77.15,28.60,77.30);
    node["natural"="water"](28.45,77.15,28.60,77.30);
    node["shop"="marketplace"](28.45,77.15,28.60,77.30);
  );
  out body;
  `;

  const res = await fetch("https://overpass-api.de/api/interpreter", {
    method: "POST",
    body: query
  });

  const data = await res.json();

  return data.elements
    .filter(p => p.lat && p.lon && p.tags?.name)
    .map(p => ({
      name: p.tags.name,
      lat: p.lat,
      lon: p.lon,
      type: p.tags.tourism || p.tags.historic || p.tags.leisure || p.tags.shop || "other"
    }));
}

// ================= DISTANCE =================
function distance(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * Math.PI / 180) *
    Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// ================= VISIT TIME LOGIC =================
function getVisitTime(type) {
  if (type === "museum") return 90;
  if (type === "monument" || type === "historic") return 60;
  if (type === "attraction") return 60;
  if (type === "park") return 45;
  if (type === "marketplace") return 40;
  return 30;
}

// ================= CLEAR MAP =================
function clearMap() {
  roadmapMarkers.forEach(m => map.removeLayer(m));
  roadmapMarkers = [];
  if (routeLine) map.removeControl(routeLine);
}

// ================= DRAW VISUAL ROUTE =================
function drawVisualRoute(start, places) {
  routeLine = L.Routing.control({
    waypoints: [
      L.latLng(start.lat, start.lon),
      ...places.map(p => L.latLng(p.lat, p.lon))
    ],
    lineOptions: {
      styles: [{ color: "#6a1b9a", weight: 4, dashArray: "8,6" }]
    },
    addWaypoints: false,
    draggableWaypoints: false,
    routeWhileDragging: false,
    show: false,
    createMarker: () => null
  }).addTo(map);
}

// ================= PLACE DETAILS MODAL =================
function showPlaceDetails(name) {
  const info = placeDetails[name];

  document.getElementById("placeName").innerText = name;

  if (!info) {
    document.getElementById("placeFee").innerText = "Entry fee: Info coming soon";
    document.getElementById("placeTime").innerText = "Timings: Info coming soon";
    document.getElementById("placeImage").style.display = "none";
  } else {
    document.getElementById("placeFee").innerText = "Entry fee: " + info.fee;
    document.getElementById("placeTime").innerText = "Timings: " + info.timing;
    document.getElementById("placeImage").src = info.images[0];
    document.getElementById("placeImage").style.display = "block";
  }

  document.getElementById("placeModal").style.display = "block";
}

function closeModal() {
  document.getElementById("placeModal").style.display = "none";
}

// ================= GENERATE ROADMAP =================
async function generateRoadmap() {
  clearMap();

  const startText = document.getElementById("startInput").value;
  const hours = parseInt(document.getElementById("timeInput").value);

  if (!startText || !hours) {
    alert("Please enter starting place and time");
    return;
  }

  const start = await geocode(startText);
  if (!start) {
    alert("Starting place not found");
    return;
  }

  map.setView([start.lat, start.lon], 13);

  let places = await fetchTouristSpots();

  // Remove place exactly at start point
  places = places.filter(p =>
    distance(start.lat, start.lon, p.lat, p.lon) > 0.05
  );

  places.sort((a, b) =>
    distance(start.lat, start.lon, a.lat, a.lon) -
    distance(start.lat, start.lon, b.lat, b.lon)
  );

  const totalMinutes = hours * 60;
  let timeUsed = 0;
  const selected = [];

  for (const p of places) {
    const visit = getVisitTime(p.type);
    if (timeUsed + visit <= totalMinutes) {
      selected.push({ ...p, visit });
      timeUsed += visit;
    }
  }

  if (selected.length === 0 && places.length) {
    selected.push({ ...places[0], visit: getVisitTime(places[0].type) });
  }

  // Start marker
  roadmapMarkers.push(
    L.marker([start.lat, start.lon])
      .addTo(map)
      .bindPopup("Starting Point")
  );

  // Roadmap pins
  selected.forEach((p, i) => {
    const icon = L.divIcon({
      html: `<div class="roadmap-pin">${i + 1}</div>`,
    });

    const marker = L.marker([p.lat, p.lon], { icon })
      .addTo(map)
      .on("click", () => showPlaceDetails(p.name));

    roadmapMarkers.push(marker);
  });

  drawVisualRoute(start, selected);
  buildItinerary(selected);
}

// ================= ITINERARY =================
function buildItinerary(places) {
  const div = document.getElementById("itinerary");
  div.innerHTML = "";

  places.forEach((p, i) => {
    div.innerHTML += `
      <div class="place-card">
        <br><b>${i + 1}. ${p.name}</b><br>
        Estimated visit: ${p.visit} mins<br>
      </div>
    `;
  });
}

