import {Map, TileLayer, Marker, LayerGroup} from 'leaflet';

const map = new Map('map').setView([52.5384167, 13.4131944], 15);

new TileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
}).addTo(map);

new Marker([52.5384167, 13.4131944]).addTo(map)
    .bindPopup('NYU Berlin<br>Main Campus.')
    .openPopup();

const STORAGE_KEY = "submitted_locations"

let locations = JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];

function addMarker(place) {
    new Marker([place.lat, place.lng]).addTo(map).bindPopup(place.name);
  }

locations.forEach(addMarker);

map.on('click', (e) => {
    const name = prompt('Name this location:');
    if (!name) return;

    const place = { name, lat: e.latlng.lat, lng: e.latlng.lng };
    locations.push(place);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(locations));
    addMarker(place);
});