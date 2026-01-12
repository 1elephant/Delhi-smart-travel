let foodMap;
let foodMarkers = [];

function estimatedCost(amenity) {
  if (amenity === "fast_food") return 120;
  if (amenity === "cafe") return 220;
  return 350; // restaurant
}

// Convert place name to lat/lon
async function geocodePlace(place) {
  const res = await fetch(
    `https://nominatim.openstreetmap.org/search?format=json&q=${place}`,
    { headers: { "User-Agent": "DelhiTravelPlanner/1.0" } }
  );
  const data = await res.json();
  if (!data.length) return null;
  return {
    lat: parseFloat(data[0].lat),
    lon: parseFloat(data[0].lon)
  };
}

// Initialize or update map
function initFoodMap(lat, lon) {
  if (!foodMap) {
    foodMap = L.map("foodMap").setView([lat, lon], 15);

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "© OpenStreetMap"
    }).addTo(foodMap);
  } else {
    foodMap.setView([lat, lon], 15);
  }

  setTimeout(() => foodMap.invalidateSize(), 100);

  foodMarkers.forEach(m => foodMap.removeLayer(m));
  foodMarkers = [];

  // User location marker
  foodMarkers.push(
    L.circleMarker([lat, lon], {
      radius: 8,
      color: "green",
      fillOpacity: 1
    }).addTo(foodMap).bindPopup("You are here")
  );
}

// Fetch nearby food places
async function fetchFoodPlaces(lat, lon) {
  const query = `
  [out:json][timeout:8];
  (
    node["amenity"="restaurant"](around:1000,${lat},${lon});
    node["amenity"="fast_food"](around:1000,${lat},${lon});
    node["amenity"="cafe"](around:1000,${lat},${lon});
  );
  out body;
  `;

  const controller = new AbortController();
  setTimeout(() => controller.abort(), 10000);

  try {
    const res = await fetch("https://overpass-api.de/api/interpreter", {
      method: "POST",
      body: query,
      signal: controller.signal
    });
    const data = await res.json();
    return data.elements.filter(p => p.tags?.name);
  } catch {
    return [];
  }
}

async function findFood() {
  const location = document.getElementById("foodLocation").value;
  const budget = parseInt(document.getElementById("foodBudget").value);
  const people = parseInt(document.getElementById("foodPeople").value);
  const meal = document.getElementById("mealType").value;
  const result = document.getElementById("foodResults");

  if (!location || !budget || !people) {
    alert("Please fill all fields");
    return;
  }

  result.innerHTML = "AI analyzing budget & nearby food... 🤖";

  const geo = await geocodePlace(location);
  if (!geo) {
    result.innerHTML = "Location not found ❌";
    return;
  }

  initFoodMap(geo.lat, geo.lon);

  result.innerHTML = "Finding best food spots near you... 🍴";

  const foodPlaces = await fetchFoodPlaces(geo.lat, geo.lon);

  if (!foodPlaces.length) {
    result.innerHTML = "No food places found nearby.";
    return;
  }

  const perPerson = Math.floor(budget / people);

  const affordablePlaces = foodPlaces
  .map(p => ({
    ...p,
    estCost: estimatedCost(p.tags.amenity)
  }))
  .filter(p => p.estCost <= perPerson)
  .sort((a, b) => a.estCost - b.estCost);


  let html = `
    <h3><b>AI Food Plan</b><br>
    Area: ${location} ,
    Meal: ${meal} ,
    Budget/person: ₹${perPerson}<br><br><h3>
  `;

  affordablePlaces.slice(0, 6).forEach((p, i) => {
    const marker = L.marker([p.lat, p.lon]).addTo(foodMap);
    marker.bindPopup(`<b>${p.tags.name}</b>`);
    foodMarkers.push(marker);

    html += `
      <h4><b>${i + 1}. ${p.tags.name}</b><br>
      Type: ${p.tags.amenity.replace("_", " ")}<br><br><h4>
    `;
  });

  result.innerHTML = html;
}








