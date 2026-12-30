/* ============================================================
   MVD Cargas — MapLibre GL JS Native 3D Navigation Prototype
   Unidad de Logística — Intendencia de Montevideo (19/03/2026)
   ============================================================ */

(function () {
  'use strict';

  // Marcador 3D local del vehículo (60x60 px, orientado hacia arriba)
  const CUSTOM_TRUCK_IMAGE = 'camion-3d.svg';
  let customTruckImageReady = true;

  // OpenFreeMap free vector styles (zero API key, native 3D buildings)
  const STYLE_POSITRON = 'https://tiles.openfreemap.org/styles/positron';
  const STYLE_LIBERTY = 'https://tiles.openfreemap.org/styles/liberty';

  // Default Montevideo center [lng, lat] for MapLibre
  const DEFAULT_CENTER_LNG_LAT = [-56.1645, -34.8941];
  const DEFAULT_ZOOM = 12;
  const TRES_CRUCES_ORIGIN = { lat: -34.89577, lng: -56.164858, label: 'Bv. Artigas y Av. Italia (Tres Cruces)', isLiveGps: false };

  const NAV_PADDING_3D = { top: 80, bottom: 210, left: 0, right: 0 };
  const NAV_PADDING_2D = { top: 60, bottom: 90, left: 0, right: 0 };

  // Official vehicle classification (IM 19/03/2026 + DNT/MTOP)
  const VEHICLES = [
    {
      id: 'UTIL9',
      code: 'Utilitario',
      category: 'Utilitario simple',
      weightLabel: '9 t',
      maxLength: '13,20 m',
      tier: 'utilitario',
      heavy: false,
      example: 'Furgón / camión liviano (PBMA 9 t)',
      diagram: 'util-9'
    },
    {
      id: 'C11',
      code: 'C11',
      category: 'Camión simple',
      weightLabel: '16,5 t',
      maxLength: '13,20 m',
      tier: 'c11',
      heavy: false,
      example: 'Reparto urbano 2 ejes',
      diagram: 'simple-2'
    },
    {
      id: 'C12',
      code: 'C12',
      category: 'Camión simple',
      weightLabel: '24 t',
      maxLength: '13,20 m',
      tier: 'c12',
      heavy: false,
      example: 'Volcadora / rígido 3 ejes',
      diagram: 'simple-3'
    },
    {
      id: 'C11-R11',
      code: 'C11-R11',
      category: 'Camión con remolque',
      weightLabel: '37,5 t',
      maxLength: '20,00 m',
      tier: 'pesado',
      heavy: true,
      example: 'Camión con zorra 2 ejes',
      diagram: 'remolque-11'
    },
    {
      id: 'C12-R12',
      code: 'C12-R12',
      category: 'Camión con remolque',
      weightLabel: '45 t',
      maxLength: '20,00 m',
      tier: 'pesado',
      heavy: true,
      example: 'Equipo forestal / granelero',
      diagram: 'remolque-12'
    },
    {
      id: 'T11-S2',
      code: 'T11-S2',
      category: 'Tractor con semirremolque',
      weightLabel: '34,5 t',
      maxLength: '18,60 m',
      tier: 'pesado',
      heavy: true,
      example: 'Tractor 4x2 con semi 2 ejes',
      diagram: 'semi-2'
    },
    {
      id: 'T12-S3',
      code: 'T12-S3',
      category: 'Tractor con semirremolque',
      weightLabel: '45 t',
      maxLength: '18,60 m',
      tier: 'pesado',
      heavy: true,
      example: "Tractor 6x2 con contenedor 40'",
      diagram: 'semi-3'
    }
  ];

  // Real Montevideo destinations (lat/lng)
  const DESTINATIONS = [
    { id: 'pocitos', name: 'Pocitos', address: 'Av. Brasil y Rivera, Pocitos', zone: 'zona-a', zoneLabel: 'Zona A', lat: -34.9073, lng: -56.1538 },
    { id: 'maronas', name: 'Maroñas', address: 'Av. 8 de Octubre y Veracierto', zone: 'zona-b', zoneLabel: 'Zona B', lat: -34.8725, lng: -56.1355 },
    { id: 'sayago', name: 'Sayago', address: 'Av. Millán y Garzón, Sayago', zone: 'zona-b', zoneLabel: 'Zona B', lat: -34.8358, lng: -56.2144 },
    { id: 'ciudad-vieja', name: 'Ciudad Vieja', address: 'Zabala y 25 de Mayo', zone: 'exclusion', zoneLabel: 'Exclusión Céntrica', lat: -34.9068, lng: -56.2083 },
    { id: 'dieciocho', name: '18 de Julio', address: 'Av. 18 de Julio y Ejido', zone: 'prohibido', zoneLabel: 'Prohibida', lat: -34.9056, lng: -56.1865 },
    { id: 'rambla', name: 'Rambla Pocitos', address: 'Rbla. Naciones Unidas', zone: 'prohibido', zoneLabel: 'Prohibida', lat: -34.9125, lng: -56.1486 },
    { id: 'puerto', name: 'Puerto · Ruta 1', address: 'Acceso Puerto de Montevideo', zone: 'corredor', zoneLabel: 'Corredor', lat: -34.9012, lng: -56.2125 },
    { id: 'uam', name: 'UAM · Ruta 5', address: 'Unidad Agroalimentaria (Ruta 5)', zone: 'corredor', zoneLabel: 'Corredor', lat: -34.8195, lng: -56.2455 },
    { id: 'melilla', name: 'Melilla · Zona C', address: 'Cno. Melilla y Cno. Fauquet', zone: 'zona-c', zoneLabel: 'Zona C', lat: -34.7985, lng: -56.2880 }
  ];

  // Official IM zoning backdrop polygons (synced from window.MVD_ZONAS_POLYGONS in zonas-data.js)
  let ZONE_POLYGONS = [];

  function syncZonePolygonsFromData() {
    if (!window.MVD_ZONAS_POLYGONS || !Array.isArray(window.MVD_ZONAS_POLYGONS.features)) {
      ZONE_POLYGONS = [];
      return;
    }
    ZONE_POLYGONS = window.MVD_ZONAS_POLYGONS.features.map((f) => {
      const p = f.properties || {};
      const ringLngLat = (f.geometry && f.geometry.coordinates && f.geometry.coordinates[0]) || [];
      return {
        zone: p.zone,
        zoneLabel: p.zoneLabel,
        name: p.name,
        coords: ringLngLat.map((c) => [c[1], c[0]]) // [lat, lng] for pointInPolygon
      };
    });
  }

  // 3 pre-populated trámites (Aprobada, En revisión, Rechazada)
  const INITIAL_TRAMITES = [
    {
      id: 'TOL-2026-0841',
      status: 'aprobada',
      statusLabel: 'Aprobada',
      address: 'Av. Brasil 2650, Pocitos',
      vehicleCode: 'T12-S3',
      plate: 'STP 4821',
      schedule: '07:30 – 10:30 h',
      note: 'Ingreso habilitado por Bvar. Artigas. Prohibido usar la Rambla.'
    },
    {
      id: 'TOL-2026-0859',
      status: 'revision',
      statusLabel: 'En revisión',
      address: 'Zabala 1420, Ciudad Vieja',
      vehicleCode: 'C12-R12',
      plate: 'STP 4821',
      schedule: '13:00 – 15:00 h',
      note: 'En evaluación por horario de exclusión céntrica (11 a 20 h).'
    },
    {
      id: 'TOL-2026-0812',
      status: 'rechazada',
      statusLabel: 'Rechazada',
      address: 'Av. 18 de Julio 1280, Centro',
      vehicleCode: 'C12-R12',
      plate: 'STP 4821',
      schedule: '15:00 – 17:00 h',
      note: '18 de Julio tiene prohibición total de carga. Pedir calle paralela.'
    }
  ];

  const ROAD_LAYERS = ['roads-zona-c', 'roads-zona-b', 'roads-zona-a', 'roads-corredores', 'roads-prohibidas'];
  const POLY_LAYERS = ['zones-exclusion-fill', 'zones-a-fill', 'zones-b-fill', 'zones-c-fill'];
  const ZONING_TOGGLE_LAYERS = [
    'zones-c-fill',
    'zones-b-fill',
    'zones-a-fill',
    'zones-exclusion-fill', 'zones-exclusion-line',
    'roads-zona-c', 'roads-zona-b', 'roads-zona-a', 'roads-corredores'
  ];

  const state = {
    vehicleId: 'T12-S3',
    plate: 'STP 4821',
    origin: { ...TRES_CRUCES_ORIGIN },
    pickingOrigin: false,
    navigating: false,
    nav3D: true,
    navMarkerStyle: 'truck',
    navHeadingDeg: 0,
    simRunning: false,
    simMultiplier: 1,
    simDistM: 0,
    simSpeedKmh: 0,
    simTotalDistM: 0,
    simCumDists: [],
    simStepDists: [],
    selectedDestId: 'pocitos',
    customSelection: null,
    timeSlot: 'peak',
    basemap: 'gray',
    routeLoading: false,
    routeError: null,
    routeOptions: [],
    selectedRouteKey: 'preferred',
    routeAnalysis: null,
    routeReqId: 0,
    tramites: INITIAL_TRAMITES.slice(),
    filter: 'all'
  };

  let map = null;
  let mapReady = false;
  let isFollowingTruck = true;
  let isCameraAnimating = false;
  let camAnimTimer = null;
  let activePopup = null;
  let originMarker = null;
  let entryWarnMarker = null;
  let destMarkersById = {};
  let customDestMarker = null;
  let watchId = null;
  let simRafId = null;
  let simLastTs = null;
  let toastTimer = null;
  let routeAbortCtrl = null;
  let corridorIndex = [];
  let prohibitedIndex = [];
  let zonaCRoadsIndex = [];
  let zonaBRoadsIndex = [];
  let zonaARoadsIndex = [];

  const $ = (id) => document.getElementById(id);

  function getVehicle() {
    return VEHICLES.find((v) => v.id === state.vehicleId) || VEHICLES[0];
  }

  function getDestination() {
    if (state.customSelection) return state.customSelection;
    return DESTINATIONS.find((d) => d.id === state.selectedDestId) || null;
  }

  function norm(s) {
    return (s || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  }

  function setFollowingTruck(follow) {
    isFollowingTruck = Boolean(follow);
    const btn = $('recenterNavBtn');
    if (btn) {
      btn.classList.toggle('needs-recenter', !isFollowingTruck);
      btn.title = isFollowingTruck ? 'Siguiendo al camión' : 'Centrar en el camión (seguimiento pausado)';
    }
  }

  // Prevents simTick jumpTo from canceling smooth flyTo/easeTo animations
  function beginCameraAnimation(durationMs) {
    isCameraAnimating = true;
    if (camAnimTimer) clearTimeout(camAnimTimer);
    if (map) {
      map.once('moveend', () => {
        isCameraAnimating = false;
        if (camAnimTimer) {
          clearTimeout(camAnimTimer);
          camAnimTimer = null;
        }
      });
    }
    camAnimTimer = setTimeout(() => {
      isCameraAnimating = false;
      camAnimTimer = null;
    }, durationMs + 160);
  }

  function getVisualTruckAngle(headingDeg) {
    if (state.nav3D && isFollowingTruck) return 0;
    const mapBearing = map ? map.getBearing() : 0;
    return headingDeg - mapBearing;
  }

  function forceMapResize() {
    if (map) map.resize();
  }

  function showToast(msg, ms = 3000) {
    const el = $('mapToast');
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('hidden');
    if (toastTimer) clearTimeout(toastTimer);
    if (ms > 0) {
      toastTimer = setTimeout(() => el.classList.add('hidden'), ms);
    }
  }

  // ===== GeoJSON categorization & geometry helpers =====
  function zoneColor(zone) {
    if (zone === 'corredor') return '#1E40AF';
    if (zone === 'zona-c') return '#A855F7';
    if (zone === 'zona-b') return '#0284C7';
    if (zone === 'zona-a') return '#F59E0B';
    return '#DC2626';
  }

  function featureCategory(feature) {
    const p = feature.properties || {};
    const label = `${p.name || ''} ${p.DESCRIP || ''}`.toLowerCase();
    if (label.includes('18 de julio') || label.includes('rambla') || label.includes('exclusi')) {
      return 'prohibida';
    }
    if (label.includes('jurisdiccion') || label.includes('anillo')) {
      return 'corredor';
    }
    if (label.includes('zona c')) return 'zona-c';
    if (label.includes('zona b')) return 'zona-b';
    if (label.includes('zona a')) return 'zona-a';
    return 'zona-b';
  }

  function categoryToRuleZone(cat) {
    if (cat === 'corredor') return { zone: 'corredor', zoneLabel: 'Corredor / Ruta Nacional' };
    if (cat === 'zona-c') return { zone: 'zona-c', zoneLabel: 'Zona C' };
    if (cat === 'zona-b') return { zone: 'zona-b', zoneLabel: 'Zona B' };
    if (cat === 'zona-a') return { zone: 'zona-a', zoneLabel: 'Zona A' };
    if (cat === 'prohibida') return { zone: 'prohibido', zoneLabel: 'Vía Prohibida' };
    return { zone: 'zona-b', zoneLabel: 'Zona B' };
  }

  function buildSpatialIndex() {
    corridorIndex = [];
    prohibitedIndex = [];
    zonaCRoadsIndex = [];
    zonaBRoadsIndex = [];
    zonaARoadsIndex = [];
    if (!window.MVD_ZONAS_GEOJSON || !Array.isArray(window.MVD_ZONAS_GEOJSON.features)) return;

    window.MVD_ZONAS_GEOJSON.features.forEach((f) => {
      const cat = featureCategory(f);
      const g = f.geometry;
      if (!g || !g.coordinates) return;
      const lines = g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : [];
      const name = (f.properties && (f.properties.name || f.properties.DESCRIP)) || categoryToRuleZone(cat).zoneLabel;

      lines.forEach((coords) => {
        let minLat = Infinity, maxLat = -Infinity, minLng = Infinity, maxLng = -Infinity;
        const pts = coords.map((c) => {
          const lng = c[0], lat = c[1];
          if (lat < minLat) minLat = lat;
          if (lat > maxLat) maxLat = lat;
          if (lng < minLng) minLng = lng;
          if (lng > maxLng) maxLng = lng;
          return [lat, lng];
        });
        const entry = { name, pts, minLat, maxLat, minLng, maxLng };
        if (cat === 'corredor') corridorIndex.push(entry);
        else if (cat === 'prohibida') prohibitedIndex.push(entry);
        else if (cat === 'zona-c') zonaCRoadsIndex.push(entry);
        else if (cat === 'zona-b') zonaBRoadsIndex.push(entry);
        else if (cat === 'zona-a') zonaARoadsIndex.push(entry);
      });
    });
  }

  function pointToSegMeters(lat, lng, a, b) {
    const cosLat = Math.cos((lat * Math.PI) / 180);
    const kx = 111320 * cosLat;
    const ky = 110540;
    const px = (lng - a[1]) * kx;
    const py = (lat - a[0]) * ky;
    const dx = (b[1] - a[1]) * kx;
    const dy = (b[0] - a[0]) * ky;
    const lenSq = dx * dx + dy * dy;
    let t = lenSq > 0 ? (px * dx + py * dy) / lenSq : 0;
    t = Math.max(0, Math.min(1, t));
    const cx = dx * t - px;
    const cy = dy * t - py;
    return Math.sqrt(cx * cx + cy * cy);
  }

  function segDistanceMeters(a, b) {
    return pointToSegMeters(b[0], b[1], a, a);
  }

  function haversineMeters(lat1, lng1, lat2, lng2) {
    return segDistanceMeters([lat1, lng1], [lat2, lng2]);
  }

  function isNearLineSet(lat, lng, index, maxMeters) {
    const padLat = maxMeters / 110540 + 0.0002;
    const padLng = maxMeters / (111320 * Math.cos((lat * Math.PI) / 180)) + 0.0002;
    for (let i = 0; i < index.length; i++) {
      const item = index[i];
      if (lat < item.minLat - padLat || lat > item.maxLat + padLat || lng < item.minLng - padLng || lng > item.maxLng + padLng) {
        continue;
      }
      const pts = item.pts;
      for (let j = 0; j < pts.length - 1; j++) {
        if (pointToSegMeters(lat, lng, pts[j], pts[j + 1]) <= maxMeters) {
          return item.name;
        }
      }
    }
    return null;
  }

  function findNearLineWithBearing(lat, lng, index, maxMeters) {
    const padLat = maxMeters / 110540 + 0.0002;
    const padLng = maxMeters / (111320 * Math.cos((lat * Math.PI) / 180)) + 0.0002;
    let best = null;
    for (let i = 0; i < index.length; i++) {
      const item = index[i];
      if (lat < item.minLat - padLat || lat > item.maxLat + padLat || lng < item.minLng - padLng || lng > item.maxLng + padLng) {
        continue;
      }
      const pts = item.pts;
      for (let j = 0; j < pts.length - 1; j++) {
        const d = pointToSegMeters(lat, lng, pts[j], pts[j + 1]);
        if (d <= maxMeters && (!best || d < best.dist)) {
          best = {
            name: item.name,
            dist: d,
            segBearing: computeBearingDeg(pts[j], pts[j + 1])
          };
        }
      }
    }
    return best;
  }

  function isNearPreferredRoad(lat, lng, zone, maxMeters = 55) {
    if (isNearLineSet(lat, lng, corridorIndex, maxMeters)) return true;
    if (zone === 'zona-c' && isNearLineSet(lat, lng, zonaCRoadsIndex, maxMeters)) return true;
    if ((zone === 'exclusion' || zone === 'zona-a') && isNearLineSet(lat, lng, zonaARoadsIndex, maxMeters)) return true;
    if (zone === 'zona-b' && isNearLineSet(lat, lng, zonaBRoadsIndex, maxMeters)) return true;
    return false;
  }

  function pointInPolygon(lat, lng, ring) {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const yi = ring[i][0], xi = ring[i][1];
      const yj = ring[j][0], xj = ring[j][1];
      const intersect = (yi > lat) !== (yj > lat) && lng < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-12) + xi;
      if (intersect) inside = !inside;
    }
    return inside;
  }

  function detectZoneAt(lat, lng) {
    const order = ['exclusion', 'zona-a', 'zona-b', 'zona-c'];
    for (const zKey of order) {
      const zp = ZONE_POLYGONS.find((z) => z.zone === zKey);
      if (zp && pointInPolygon(lat, lng, zp.coords)) {
        return { zone: zp.zone, zoneLabel: zp.zoneLabel };
      }
    }
    return { zone: 'zona-c', zoneLabel: 'Zona C' };
  }

  function computeBearingDeg(a, b) {
    const dLng = ((b[1] - a[1]) * Math.PI) / 180;
    const lat1 = (a[0] * Math.PI) / 180;
    const lat2 = (b[0] * Math.PI) / 180;
    const y = Math.sin(dLng) * Math.cos(lat2);
    const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
    return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
  }

  function shortestAngleDelta(fromDeg, toDeg) {
    return ((toDeg - fromDeg + 540) % 360) - 180;
  }

  function formatEta(durationSec) {
    const mins = Math.max(1, Math.round(durationSec / 60));
    const eta = new Date(Date.now() + mins * 60000);
    return {
      mins,
      etaText: `${String(eta.getHours()).padStart(2, '0')}:${String(eta.getMinutes()).padStart(2, '0')}`
    };
  }

  function formatKm(meters) {
    return `${(meters / 1000).toFixed(1).replace('.', ',')} km`;
  }

  function formatShortDist(meters) {
    if (meters >= 1000) return `${(meters / 1000).toFixed(1).replace('.', ',')} km`;
    return `${Math.max(10, Math.round(meters / 10) * 10)} m`;
  }

  function segmentColor(status, wazeMode) {
    if (wazeMode) {
      if (status === 'prohibited') return '#EF4444';
      if (status === 'tolerance') return '#F97316';
      return '#6366F1';
    }
    if (status === 'corridor') return '#1E40AF';
    if (status === 'allowed') return '#16A34A';
    if (status === 'tolerance') return '#EA580C';
    return '#DC2626';
  }

  function arrowSvgByDir(dir) {
    if (dir === 'right') {
      return `<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 19V11a4 4 0 0 1 4-4h10"/><polyline points="14 2 19 7 14 12"/></svg>`;
    }
    if (dir === 'left') {
      return `<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M19 19V11a4 4 0 0 0-4-4H5"/><polyline points="10 2 5 7 10 12"/></svg>`;
    }
    return `<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="19" x2="12" y2="5"/><polyline points="5 12 12 5 19 12"/></svg>`;
  }

  // Minimalist Waze-style top-down truck SVG (clean #0EA5E9 + thick white border)
  function buildMinimalTruckSvg(isArticulated) {
    if (customTruckImageReady) {
      return `<img src="${CUSTOM_TRUCK_IMAGE}" class="nav-custom-truck-img" alt="Camión" />`;
    }
    if (isArticulated) {
      return `<svg viewBox="0 0 38 56" width="32" height="47" aria-hidden="true">
        <rect x="8" y="4" width="22" height="14" rx="5.5" fill="#0EA5E9" stroke="#FFFFFF" stroke-width="2.6"/>
        <path d="M12 8.5 Q19 6 26 8.5 L25 12 Q19 10.2 13 12 Z" fill="#0B1220"/>
        <rect x="6.5" y="19" width="25" height="32" rx="4.5" fill="#0EA5E9" stroke="#FFFFFF" stroke-width="2.6"/>
        <rect x="10.5" y="23.5" width="17" height="23" rx="2.5" fill="#38BDF8" opacity="0.55"/>
        <rect x="11" y="49" width="5" height="2" rx="0.8" fill="#EF4444"/>
        <rect x="22" y="49" width="5" height="2" rx="0.8" fill="#EF4444"/>
      </svg>`;
    }
    return `<svg viewBox="0 0 38 48" width="32" height="40" aria-hidden="true">
      <rect x="8" y="4" width="22" height="13.5" rx="5.5" fill="#0EA5E9" stroke="#FFFFFF" stroke-width="2.6"/>
      <path d="M12 8.2 Q19 6 26 8.2 L25 11.5 Q19 10 13 11.5 Z" fill="#0B1220"/>
      <rect x="7" y="17.5" width="24" height="25.5" rx="4.5" fill="#0EA5E9" stroke="#FFFFFF" stroke-width="2.6"/>
      <rect x="11" y="21.5" width="16" height="17" rx="2.2" fill="#38BDF8" opacity="0.55"/>
      <rect x="11.5" y="41" width="4.5" height="2" rx="0.8" fill="#EF4444"/>
      <rect x="22" y="41" width="4.5" height="2" rx="0.8" fill="#EF4444"/>
    </svg>`;
  }

  function buildClassicArrowSvg() {
    return `<svg viewBox="0 0 40 40" width="36" height="36" aria-hidden="true">
      <path d="M20 4 L33 34 L20 27.5 L7 34 Z" fill="#0EA5E9" stroke="#FFFFFF" stroke-width="2.8" stroke-linejoin="round"/>
    </svg>`;
  }

  function buildTruckTopSvg(isArticulated) {
    return buildMinimalTruckSvg(isArticulated);
  }

  // Minimal monochrome side silhouettes for Mi Camión tab
  function axleSvg(kind) {
    const w = (cx) => `<circle cx="${cx}" cy="17" r="3" fill="#004B87"/>`;
    if (kind === 'util-9') {
      return `<svg class="v-svg" viewBox="0 0 84 22" width="76" height="20" aria-hidden="true">
        <path d="M8 6h22l6 4v5H8z" fill="#94A3B8"/>
        <path d="M30 8h5l4 3v4h-9z" fill="#004B87"/>
        ${w(15)}${w(33)}
      </svg>`;
    }
    if (kind === 'simple-2') {
      return `<svg class="v-svg" viewBox="0 0 84 22" width="76" height="20" aria-hidden="true">
        <rect x="4" y="4" width="30" height="11" rx="1.5" fill="#94A3B8"/>
        <path d="M36 7h7l4 4v4H36z" fill="#004B87"/>
        ${w(13)}${w(41)}
      </svg>`;
    }
    if (kind === 'simple-3') {
      return `<svg class="v-svg" viewBox="0 0 84 22" width="76" height="20" aria-hidden="true">
        <rect x="4" y="4" width="34" height="11" rx="1.5" fill="#94A3B8"/>
        <path d="M40 7h7l4 4v4H40z" fill="#004B87"/>
        ${w(11)}${w(18)}${w(45)}
      </svg>`;
    }
    if (kind === 'remolque-11') {
      return `<svg class="v-svg" viewBox="0 0 96 22" width="84" height="20" aria-hidden="true">
        <rect x="3" y="4" width="30" height="11" rx="1.5" fill="#94A3B8"/>
        <line x1="33" y1="13" x2="39" y2="13" stroke="#004B87" stroke-width="2"/>
        <rect x="39" y="4" width="28" height="11" rx="1.5" fill="#64748B"/>
        <path d="M69 7h7l4 4v4H69z" fill="#004B87"/>
        ${w(9)}${w(27)}${w(46)}${w(74)}
      </svg>`;
    }
    if (kind === 'remolque-12') {
      return `<svg class="v-svg" viewBox="0 0 100 22" width="88" height="20" aria-hidden="true">
        <rect x="2" y="4" width="34" height="11" rx="1.5" fill="#94A3B8"/>
        <line x1="36" y1="13" x2="42" y2="13" stroke="#004B87" stroke-width="2"/>
        <rect x="42" y="4" width="30" height="11" rx="1.5" fill="#64748B"/>
        <path d="M74 7h7l4 4v4H74z" fill="#004B87"/>
        ${w(8)}${w(15)}${w(30)}${w(49)}${w(56)}${w(79)}
      </svg>`;
    }
    if (kind === 'semi-2') {
      return `<svg class="v-svg" viewBox="0 0 94 22" width="84" height="20" aria-hidden="true">
        <rect x="4" y="4" width="56" height="10" rx="1.5" fill="#64748B"/>
        <line x1="50" y1="14" x2="66" y2="14" stroke="#004B87" stroke-width="2.2"/>
        <path d="M62 7h7l4 4v4H62z" fill="#004B87"/>
        ${w(11)}${w(18)}${w(54)}${w(67)}
      </svg>`;
    }
    return `<svg class="v-svg" viewBox="0 0 98 22" width="88" height="20" aria-hidden="true">
      <rect x="3" y="4" width="60" height="10" rx="1.5" fill="#64748B"/>
      <line x1="52" y1="14" x2="70" y2="14" stroke="#004B87" stroke-width="2.2"/>
      <path d="M66 7h7l4 4v4H66z" fill="#004B87"/>
      ${w(9)}${w(16)}${w(23)}${w(54)}${w(61)}${w(71)}
    </svg>`;
  }

  // ===== Official IM Rules Matrix (actualización 19/03/2026) =====
  function evaluateAccess(v, d, timeSlot) {
    if (!d) return null;
    const isPeak = timeSlot === 'peak';
    const ramblaNote = 'Rambla Naciones Unidas y Av. 18 de Julio prohibidas para carga.';

    if (d.zone === 'prohibido') {
      return { level: 'danger', title: 'Circulación prohibida para carga', sub: `${d.address}. ${ramblaNote} Pedí acceso por calle alternativa.`, cta: true, ctaText: 'Solicitar Tolerancia' };
    }
    if (d.zone === 'corredor') {
      return { level: 'success', title: 'Habilitado por vía preferente', sub: `${v.code} (${v.weightLabel}) sin restricción horaria. ${ramblaNote}`, cta: false };
    }
    if (v.tier === 'utilitario') {
      return { level: 'success', title: 'Sin restricción horaria', sub: `Utilitario (9 t) habilitado en toda la malla vial de ${d.zoneLabel}. ${ramblaNote}`, cta: false };
    }
    if (v.tier === 'c11') {
      if (d.zone === 'exclusion' && isPeak) {
        return { level: 'warning', title: 'Solo vías preferentes (11:00 a 20:00 h)', sub: `C11 (16,5 t) en Subzona requiere Tolerancia fuera de vías preferentes. ${ramblaNote}`, cta: true, ctaText: 'Solicitar Tolerancia' };
      }
      if (d.zone === 'exclusion' && !isPeak) {
        return { level: 'success', title: 'Habilitado (20:00 a 11:00 h)', sub: `C11 (16,5 t) en toda la malla vial de Subzona. ${ramblaNote}`, cta: false };
      }
      return { level: 'success', title: 'Sin restricción horaria', sub: `C11 (16,5 t) en toda la malla vial de ${d.zoneLabel}. ${ramblaNote}`, cta: false };
    }
    if (v.tier === 'c12') {
      if (d.zone === 'zona-b' || d.zone === 'zona-c') {
        return { level: 'success', title: 'Sin restricción horaria', sub: `C12 (24 t) en toda la malla vial de ${d.zoneLabel}. ${ramblaNote}`, cta: false };
      }
      if (!isPeak) {
        return { level: 'success', title: 'Habilitado (20:00 a 11:00 h)', sub: `C12 (24 t) en toda la malla vial de ${d.zoneLabel}. ${ramblaNote}`, cta: false };
      }
      return { level: 'danger', title: 'Se requiere Solicitud de Tolerancia para ingresar', sub: `C12 (24 t) prohibido de 11:00 a 20:00 h (hábil) en ${d.zoneLabel}. ${ramblaNote}`, cta: true, ctaText: 'Solicitar Tolerancia' };
    }
    if (d.zone === 'zona-c') {
      return { level: 'warning', title: 'Solo vías preferentes (sin restricción horaria)', sub: `${v.code} (${v.weightLabel}) en Zona C: fuera de vías preferentes requiere Tolerancia. ${ramblaNote}`, cta: true, ctaText: 'Solicitar Tolerancia' };
    }
    return { level: 'danger', title: 'Se requiere Solicitud de Tolerancia para ingresar', sub: `${v.code} (${v.weightLabel}) restringido las 24 h en ${d.zoneLabel}. ${ramblaNote}`, cta: true, ctaText: 'Solicitar Tolerancia' };
  }

  // Classify a point using corridors and zone preferred roads (without flagging prohibited avenues)
  function classifyBaseStatus(lat, lng, vehicle, timeSlot) {
    const corrName = isNearLineSet(lat, lng, corridorIndex, 55);
    if (corrName) return { status: 'corridor', zone: 'corredor', zoneLabel: 'Vía preferente' };
    const z = detectZoneAt(lat, lng);
    if (vehicle.tier === 'pesado' && z.zone === 'zona-c' && isNearLineSet(lat, lng, zonaCRoadsIndex, 45)) {
      return { status: 'corridor', zone: 'corredor', zoneLabel: 'Vía preferente Zona C' };
    }
    if (vehicle.tier === 'c11' && z.zone === 'exclusion' && timeSlot === 'peak' && isNearLineSet(lat, lng, zonaARoadsIndex, 45)) {
      return { status: 'corridor', zone: 'corredor', zoneLabel: 'Vía preferente' };
    }
    const rule = evaluateAccess(vehicle, { zone: z.zone, zoneLabel: z.zoneLabel, address: '' }, timeSlot);
    if (rule.level === 'success') return { status: 'allowed', zone: z.zone, zoneLabel: z.zoneLabel };
    return { status: 'tolerance', zone: z.zone, zoneLabel: z.zoneLabel };
  }

  function nearestStepStreet(lat, lng, steps) {
    if (!steps || !steps.length) return '';
    let bestName = '';
    let bestDist = Infinity;
    steps.forEach((s) => {
      if (!s.maneuver || !s.maneuver.location) return;
      const d = segDistanceMeters([lat, lng], [s.maneuver.location[1], s.maneuver.location[0]]);
      if (d < bestDist && s.name) {
        bestDist = d;
        bestName = s.name;
      }
    });
    return bestName;
  }

  // ===== MapLibre Native Sources, Layers & 3D Buildings =====
  function buildZonePolygonsGeoJson() {
    if (window.MVD_ZONAS_POLYGONS && Array.isArray(window.MVD_ZONAS_POLYGONS.features)) {
      return window.MVD_ZONAS_POLYGONS;
    }
    return { type: 'FeatureCollection', features: [] };
  }

  function buildRoadsGeoJson() {
    if (!window.MVD_ZONAS_GEOJSON || !Array.isArray(window.MVD_ZONAS_GEOJSON.features)) {
      return { type: 'FeatureCollection', features: [] };
    }
    return {
      type: 'FeatureCollection',
      features: window.MVD_ZONAS_GEOJSON.features.map((f) => {
        const cat = featureCategory(f);
        const p = f.properties || {};
        return {
          type: 'Feature',
          properties: {
            _cat: cat,
            name: p.name || p.DESCRIP || categoryToRuleZone(cat).zoneLabel
          },
          geometry: f.geometry
        };
      })
    };
  }

  function emptyFc() {
    return { type: 'FeatureCollection', features: [] };
  }

  function add3DBuildingsLayer() {
    try {
      if (map.getLayer('mvd-3d-buildings')) return;
      const style = map.getStyle();
      if (!style || !style.sources) return;
      const vectorSource = Object.keys(style.sources).find((k) => style.sources[k].type === 'vector');
      if (!vectorSource) return;

      const labelLayer = (style.layers || []).find((l) => l.type === 'symbol' && l.layout && l.layout['text-field']);
      map.addLayer(
        {
          id: 'mvd-3d-buildings',
          source: vectorSource,
          'source-layer': 'building',
          type: 'fill-extrusion',
          minzoom: 14,
          paint: {
            'fill-extrusion-color': '#CBD5E1',
            'fill-extrusion-height': ['coalesce', ['get', 'render_height'], ['get', 'height'], 12],
            'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
            'fill-extrusion-opacity': 0.58
          }
        },
        labelLayer ? labelLayer.id : undefined
      );
    } catch (_) {
      // Optional visual enhancement; skip gracefully if source lacks building layer
    }
  }

  let layerHoverBound = false;
  let pendingStyleLoadHandler = null;

  function ensureSource(id, spec) {
    if (!map.getSource(id)) {
      map.addSource(id, spec);
    }
  }

  function ensureLayer(def) {
    if (!map.getLayer(def.id)) {
      map.addLayer(def);
    }
  }

  function addCustomLayers() {
    if (!map) return;

    // 1. Translucent IM Zone Polygons — strictly OUTSIDE-IN (C -> B -> A -> Exclusión)
    // fill-antialias + matching fill-outline-color prevents white cracks between shared borders
    ensureSource('mvd-zone-polys', { type: 'geojson', data: buildZonePolygonsGeoJson() });
    ensureLayer({
      id: 'zones-c-fill',
      type: 'fill',
      source: 'mvd-zone-polys',
      filter: ['==', ['get', 'zone'], 'zona-c'],
      paint: { 'fill-color': '#A855F7', 'fill-opacity': 0.25, 'fill-antialias': true, 'fill-outline-color': '#A855F7' }
    });
    ensureLayer({
      id: 'zones-b-fill',
      type: 'fill',
      source: 'mvd-zone-polys',
      filter: ['==', ['get', 'zone'], 'zona-b'],
      paint: { 'fill-color': '#38BDF8', 'fill-opacity': 0.25, 'fill-antialias': true, 'fill-outline-color': '#38BDF8' }
    });
    ensureLayer({
      id: 'zones-a-fill',
      type: 'fill',
      source: 'mvd-zone-polys',
      filter: ['==', ['get', 'zone'], 'zona-a'],
      paint: { 'fill-color': '#F59E0B', 'fill-opacity': 0.35, 'fill-antialias': true, 'fill-outline-color': '#F59E0B' }
    });
    ensureLayer({
      id: 'zones-exclusion-fill',
      type: 'fill',
      source: 'mvd-zone-polys',
      filter: ['==', ['get', 'zone'], 'exclusion'],
      paint: { 'fill-color': '#DC2626', 'fill-opacity': 0.20, 'fill-antialias': true, 'fill-outline-color': '#DC2626' }
    });
    ensureLayer({
      id: 'zones-exclusion-line',
      type: 'line',
      source: 'mvd-zone-polys',
      filter: ['==', ['get', 'zone'], 'exclusion'],
      paint: { 'line-color': '#DC2626', 'line-width': 1.8, 'line-dasharray': [4, 3] }
    });

    // 3. Real GeoJSON roads from zonas-data.js
    ensureSource('mvd-zonas-roads', { type: 'geojson', data: buildRoadsGeoJson() });
    ensureLayer({ id: 'roads-zona-c', type: 'line', source: 'mvd-zonas-roads', filter: ['==', ['get', '_cat'], 'zona-c'], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#DB2777', 'line-width': 2.2, 'line-opacity': 0.85 } });
    ensureLayer({ id: 'roads-zona-b', type: 'line', source: 'mvd-zonas-roads', filter: ['==', ['get', '_cat'], 'zona-b'], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#475569', 'line-width': 2, 'line-opacity': 0.82 } });
    ensureLayer({ id: 'roads-zona-a', type: 'line', source: 'mvd-zonas-roads', filter: ['==', ['get', '_cat'], 'zona-a'], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#EA580C', 'line-width': 2.2, 'line-opacity': 0.88 } });
    ensureLayer({ id: 'roads-corredores', type: 'line', source: 'mvd-zonas-roads', filter: ['==', ['get', '_cat'], 'corredor'], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#1E40AF', 'line-width': 4, 'line-opacity': 0.95 } });
    ensureLayer({ id: 'roads-prohibidas', type: 'line', source: 'mvd-zonas-roads', filter: ['==', ['get', '_cat'], 'prohibida'], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#DC2626', 'line-width': 3, 'line-opacity': 0.95 } });

    // 4. Route sources & layers (alt dashed + active casing + active colored segments)
    ensureSource('mvd-route-alt', { type: 'geojson', data: emptyFc() });
    ensureLayer({
      id: 'route-alt-line',
      type: 'line',
      source: 'mvd-route-alt',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': ['get', 'color'], 'line-width': 4.5, 'line-opacity': 0.44, 'line-dasharray': [2, 2] }
    });

    ensureSource('mvd-route-active', { type: 'geojson', data: emptyFc() });
    ensureLayer({
      id: 'route-active-casing',
      type: 'line',
      source: 'mvd-route-active',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#FFFFFF', 'line-width': 9, 'line-opacity': 0.94 }
    });
    ensureLayer({
      id: 'route-active-line',
      type: 'line',
      source: 'mvd-route-active',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': ['get', 'color'], 'line-width': 5.5, 'line-opacity': 0.98 }
    });

    // Place native 3D extruded buildings ABOVE road/route layers (below labels) like Waze / Google Maps
    add3DBuildingsLayer();

    // Cursor pointer over clickable layers (bind once across style switches)
    if (!layerHoverBound) {
      [...ROAD_LAYERS, ...POLY_LAYERS, 'route-alt-line'].forEach((id) => {
        map.on('mouseenter', id, () => { map.getCanvas().style.cursor = 'pointer'; });
        map.on('mouseleave', id, () => { map.getCanvas().style.cursor = ''; });
      });
      layerHoverBound = true;
    }

    mapReady = true;
    setZoningLayersVisibility(!state.navigating);
    drawRouteOptionsOnMap();
    renderOriginMarker();
    renderDestinationMarkers();
  }

  // Hide colorful zoning overlays while navigating so the map stays clean & Waze-like
  function setZoningLayersVisibility(visible) {
    if (!map) return;
    const vis = visible ? 'visible' : 'none';
    ZONING_TOGGLE_LAYERS.forEach((id) => {
      if (map.getLayer(id)) {
        map.setLayoutProperty(id, 'visibility', vis);
      }
    });
    if (map.getLayer('roads-prohibidas')) {
      map.setPaintProperty('roads-prohibidas', 'line-opacity', visible ? 0.95 : 0.35);
    }
  }

  function initMapLibre() {
    const container = $('mvdMap');
    if (typeof window.maplibregl === 'undefined') {
      console.error('MapLibre GL JS no se cargó (window.maplibregl es undefined).', {
        onLine: navigator.onLine,
        protocol: location.protocol
      });
      container.innerHTML = `<div class="mvd-offline-msg">No se pudo cargar MapLibre GL JS (revisá la consola con F12 para ver el error). Las pestañas y alertas siguen funcionando normalmente.</div>`;
      return;
    }

    try {
      map = new maplibregl.Map({
        container: 'mvdMap',
        style: STYLE_POSITRON,
        center: DEFAULT_CENTER_LNG_LAT,
        zoom: DEFAULT_ZOOM,
        pitch: 0,
        bearing: 0,
        attributionControl: true
      });
    } catch (err) {
      console.error('Error al inicializar MapLibre GL JS:', err);
      container.innerHTML = `<div class="mvd-offline-msg">Error al inicializar el mapa 3D (revisá la consola con F12).</div>`;
      return;
    }

    map.on('error', (ev) => {
      console.error('Error de MapLibre GL JS:', ev && ev.error ? ev.error : ev);
    });

    // Free pan/zoom during navigation: pause camera follow whenever the user interacts
    const releaseFollowOnUserInput = (e) => {
      if (state.navigating && e && e.originalEvent) {
        isCameraAnimating = false;
        if (camAnimTimer) {
          clearTimeout(camAnimTimer);
          camAnimTimer = null;
        }
        setFollowingTruck(false);
        updateMarkerTransformFast(state.origin.lat, state.origin.lng, state.navHeadingDeg);
      }
    };
    map.on('dragstart', releaseFollowOnUserInput);
    map.on('zoomstart', releaseFollowOnUserInput);
    map.on('rotatestart', releaseFollowOnUserInput);

    map.on('load', () => {
      addCustomLayers();
      forceMapResize();
    });

    // Interactive clicks on routes, roads, zones, or empty map
    map.on('click', (e) => {
      if (!mapReady || state.navigating) return;
      const latlng = { lat: e.lngLat.lat, lng: e.lngLat.lng };

      if (state.pickingOrigin) {
        state.origin = { lat: latlng.lat, lng: latlng.lng, label: 'Origen manual', isLiveGps: false };
        state.pickingOrigin = false;
        $('originModeBtn').classList.remove('active');
        $('originModeBtn').setAttribute('aria-pressed', 'false');
        syncOriginInput();
        renderOriginMarker();
        showToast('Origen fijado manualmente');
        if (getDestination()) computeAndDrawRoute(true);
        return;
      }

      // 1. Check unselected alternative route
      const altHits = map.queryRenderedFeatures(e.point, { layers: ['route-alt-line'].filter((l) => map.getLayer(l)) });
      if (altHits.length) {
        const key = altHits[0].properties && altHits[0].properties.routeKey;
        const opt = state.routeOptions.find((r) => r.key === key);
        if (opt) {
          state.selectedRouteKey = opt.key;
          state.routeAnalysis = opt;
          drawRouteOptionsOnMap();
          renderAlert();
          return;
        }
      }

      // 2. Check real GeoJSON road lines
      const roadHits = map.queryRenderedFeatures(e.point, { layers: ROAD_LAYERS.filter((l) => map.getLayer(l)) });
      if (roadHits.length) {
        const p = roadHits[0].properties || {};
        const info = categoryToRuleZone(p._cat);
        handleZoneOrRoadClick({ name: p.name || info.zoneLabel, zone: info.zone, zoneLabel: info.zoneLabel }, latlng);
        return;
      }

      // 3. Check zone polygons
      const polyHits = map.queryRenderedFeatures(e.point, { layers: POLY_LAYERS.filter((l) => map.getLayer(l)) });
      if (polyHits.length) {
        const p = polyHits[0].properties || {};
        handleZoneOrRoadClick({ name: p.name || p.zoneLabel, zone: p.zone, zoneLabel: p.zoneLabel }, latlng);
      }
    });
  }

  function setBasemap(mode) {
    if (!map) return;
    if (state.basemap === mode && mapReady) return;
    state.basemap = mode;
    mapReady = false;
    document.querySelectorAll('.bm-btn').forEach((b) => {
      const on = b.dataset.basemap === mode;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', String(on));
    });
    if (pendingStyleLoadHandler) {
      map.off('style.load', pendingStyleLoadHandler);
    }
    pendingStyleLoadHandler = () => {
      pendingStyleLoadHandler = null;
      addCustomLayers();
      forceMapResize();
    };
    map.once('style.load', pendingStyleLoadHandler);
    // diff: false forces a full style reload so style.load always fires and custom layers are restored cleanly
    map.setStyle(mode === 'gray' ? STYLE_POSITRON : STYLE_LIBERTY, { diff: false });
  }

  // ===== Markers (Origin / 3D Truck / Destinations / Entry Warning) =====
  function syncMarkerStyleUi() {
    const toggleBtn = $('toggleMarkerBtn');
    if (toggleBtn) toggleBtn.textContent = state.navMarkerStyle === 'truck' ? '🚛' : '➤';
    document.querySelectorAll('.mt-btn').forEach((b) => {
      const on = b.dataset.marker === state.navMarkerStyle;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', String(on));
    });
    if (state.navigating) renderOriginMarker();
  }

  function renderOriginMarker() {
    if (!map) return;
    const el = document.createElement('div');
    if (state.navigating) {
      const inner = state.navMarkerStyle === 'truck' ? buildTruckTopSvg(getVehicle().heavy) : buildClassicArrowSvg();
      const visualAngle = getVisualTruckAngle(state.navHeadingDeg);
      el.className = 'nav-vehicle-wrap';
      el.innerHTML = `<span class="waze-cursor-halo" aria-hidden="true"></span><div class="nav-rotator" style="transform:rotate(${visualAngle.toFixed(1)}deg)">${inner}</div>`;
    } else {
      el.className = 'gps-marker';
      el.title = state.origin.label;
      el.innerHTML = `<span class="gps-halo"></span><span class="gps-core"></span>`;
    }

    if (originMarker) originMarker.remove();
    originMarker = new maplibregl.Marker({
      element: el,
      anchor: 'center',
      pitchAlignment: 'viewport',
      rotationAlignment: 'viewport'
    })
      .setLngLat([state.origin.lng, state.origin.lat])
      .addTo(map);
  }

  function updateMarkerTransformFast(lat, lng, headingDeg) {
    if (!originMarker) return;
    originMarker.setLngLat([lng, lat]);
    const rot = originMarker.getElement().querySelector('.nav-rotator');
    if (rot) {
      const visualAngle = getVisualTruckAngle(headingDeg);
      rot.style.transform = `rotate(${visualAngle.toFixed(1)}deg)`;
    }
  }

  function renderDestinationMarkers() {
    if (!map) return;
    const sel = getDestination();
    DESTINATIONS.forEach((d) => {
      if (destMarkersById[d.id]) {
        destMarkersById[d.id].remove();
        delete destMarkersById[d.id];
      }
      const isSel = sel && sel.id === d.id && !state.customSelection;
      const color = zoneColor(d.zone);
      const el = document.createElement('div');
      el.style.cursor = 'pointer';
      if (isSel) {
        el.innerHTML = `<div style="position:relative">
          <div class="mvd-pin-label">${d.name}</div>
          <div class="mvd-pin-active" style="background:${color}"></div>
        </div>`;
      } else {
        el.className = 'mvd-pin-dot';
        el.style.background = color;
      }
      el.title = d.name;
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (state.pickingOrigin) {
          state.origin = { lat: d.lat, lng: d.lng, label: d.name, isLiveGps: false };
          state.pickingOrigin = false;
          $('originModeBtn').classList.remove('active');
          $('originModeBtn').setAttribute('aria-pressed', 'false');
          syncOriginInput();
          renderOriginMarker();
          showToast(`Origen fijado: ${d.name}`);
          if (getDestination()) computeAndDrawRoute(true);
          return;
        }
        selectDestination(d.id);
      });
      destMarkersById[d.id] = new maplibregl.Marker({
        element: el,
        anchor: isSel ? 'bottom' : 'center'
      })
        .setLngLat([d.lng, d.lat])
        .addTo(map);
    });

    if (customDestMarker) {
      customDestMarker.remove();
      customDestMarker = null;
    }
    if (state.customSelection) {
      const cd = state.customSelection;
      const color = zoneColor(cd.zone);
      const el = document.createElement('div');
      el.title = cd.name;
      el.innerHTML = `<div style="position:relative">
        <div class="mvd-pin-label">${escapeHtml(cd.name)}</div>
        <div class="mvd-pin-active" style="background:${color}"></div>
      </div>`;
      customDestMarker = new maplibregl.Marker({
        element: el,
        anchor: 'bottom'
      })
        .setLngLat([cd.lng, cd.lat])
        .addTo(map);
    }
  }

  // ===== Popups & Zone Clicks =====
  function closeActivePopup() {
    if (activePopup) {
      activePopup.remove();
      activePopup = null;
    }
  }

  function statusBadgeForPopup(res) {
    if (res.level === 'success') return { cls: 'mpb-success', text: 'Puede circular' };
    if (res.level === 'warning') return { cls: 'mpb-warning', text: 'Condicional / Tolerancia' };
    return { cls: 'mpb-danger', text: res.title.includes('prohibida') ? 'Prohibido' : 'Requiere Tolerancia' };
  }

  function openValidationPopup(dest, latlng) {
    if (!map || !latlng) return;
    closeActivePopup();
    const v = getVehicle();
    const res = evaluateAccess(v, dest, state.timeSlot);
    const badge = statusBadgeForPopup(res);
    const slotLabel = state.timeSlot === 'peak' ? '11:00–20:00 h (hábil)' : '20:00–11:00 h';

    activePopup = new maplibregl.Popup({ maxWidth: '260px', closeButton: true })
      .setLngLat([latlng.lng, latlng.lat])
      .setHTML(`
        <div class="mvd-pop-title">${dest.name}</div>
        <div class="mvd-pop-meta">${v.code} (${v.weightLabel}) · ${slotLabel}</div>
        <span class="mvd-pop-badge ${badge.cls}">${badge.text}</span>
      `)
      .addTo(map);
  }

  function handleZoneOrRoadClick(info, latlng) {
    state.selectedDestId = null;
    state.customSelection = {
      id: 'custom',
      name: info.name,
      address: info.name,
      zone: info.zone,
      zoneLabel: info.zoneLabel,
      lat: latlng.lat,
      lng: latlng.lng
    };
    $('destinationSearch').value = info.name;
    $('clearSearchBtn').classList.remove('hidden');
    $('tolAddress').value = info.name;
    $('searchResults').classList.add('hidden');
    renderDestinationMarkers();
    openValidationPopup(state.customSelection, latlng);
    computeAndDrawRoute(false);
  }

  // Minimum contiguous meters along Rambla / 18 de Julio to count as circulating (vs transversal crossing)
  const PROHIBITED_RUN_MIN_M = 90;

  // ===== OSRM Routing & Honest Route Comparison (100% real [lng, lat] geometry, IM 19/03/2026) =====
  function analyzeOsrmRoute(osrmRoute, vehicle, timeSlot) {
    // Keep exact native GeoJSON [lng, lat] order from OSRM overview=full
    const coordsLngLat = osrmRoute.geometry.coordinates.map((c) => [c[0], c[1]]);
    const steps = osrmRoute.legs && osrmRoute.legs[0] ? osrmRoute.legs[0].steps : [];

    // Pass 1: flag vertices aligned with prohibited lines (<= 22 m and |Δángulo| < 35° or > 145°) + base zone/corridor info
    const nPts = coordsLngLat.length;
    const rawPts = coordsLngLat.map(([lng, lat], idx) => {
      const prevIdx = Math.max(0, idx - 1);
      const nextIdx = Math.min(nPts - 1, idx + 1);
      const routeBearing = computeBearingDeg(
        [coordsLngLat[prevIdx][1], coordsLngLat[prevIdx][0]],
        [coordsLngLat[nextIdx][1], coordsLngLat[nextIdx][0]]
      );
      const hit = findNearLineWithBearing(lat, lng, prohibitedIndex, 22);
      let isAligned = false;
      if (hit) {
        const angleDiff = Math.abs(shortestAngleDelta(routeBearing, hit.segBearing));
        isAligned = angleDiff < 35 || angleDiff > 145;
      }
      const baseInfo = classifyBaseStatus(lat, lng, vehicle, timeSlot);
      return {
        lng,
        lat,
        nearProhibited: isAligned,
        prohibName: isAligned ? hit.name : null,
        info: baseInfo
      };
    });

    // Pass 2: only mark as 'prohibited' when circulating along the road (>= PROHIBITED_RUN_MIN_M)
    let rStart = 0;
    while (rStart < rawPts.length) {
      if (!rawPts[rStart].nearProhibited) {
        rStart++;
        continue;
      }
      let rEnd = rStart;
      let runMeters = 0;
      while (rEnd + 1 < rawPts.length && rawPts[rEnd + 1].nearProhibited) {
        runMeters += segDistanceMeters(
          [rawPts[rEnd].lat, rawPts[rEnd].lng],
          [rawPts[rEnd + 1].lat, rawPts[rEnd + 1].lng]
        );
        rEnd++;
      }
      if (runMeters >= PROHIBITED_RUN_MIN_M) {
        for (let k = rStart; k <= rEnd; k++) {
          rawPts[k].info = {
            status: 'prohibited',
            zone: 'prohibido',
            zoneLabel: rawPts[k].prohibName || 'Vía prohibida'
          };
        }
      }
      rStart = rEnd + 1;
    }

    // Pass 3: aggregate metrics and contiguous colored segments
    const segments = [];
    let corridorM = 0;
    let prohibitedM = 0;
    let toleranceM = 0;
    let firstRestriction = null;
    let current = null;

    for (let i = 0; i < rawPts.length; i++) {
      const { lng, lat, info } = rawPts[i];
      if (i > 0) {
        const prev = rawPts[i - 1];
        const d = segDistanceMeters([prev.lat, prev.lng], [lat, lng]);
        if (info.status === 'corridor') corridorM += d;
        if (info.status === 'prohibited') prohibitedM += d;
        if (info.status === 'tolerance') toleranceM += d;
      }
      if (!firstRestriction && (info.status === 'prohibited' || info.status === 'tolerance')) {
        const street = nearestStepStreet(lat, lng, steps) || info.zoneLabel;
        firstRestriction = { lat, lng, status: info.status, zoneLabel: info.zoneLabel, street };
      }
      if (!current || current.status !== info.status) {
        if (current) {
          current.coords.push([lng, lat]);
          segments.push(current);
        }
        current = { status: info.status, coords: [[lng, lat]] };
      } else {
        current.coords.push([lng, lat]);
      }
    }
    if (current && current.coords.length > 0) segments.push(current);

    return {
      distance: osrmRoute.distance,
      duration: osrmRoute.duration,
      coordsLngLat,
      segments,
      steps,
      corridorM,
      prohibitedM,
      toleranceM,
      firstRestriction,
      score: prohibitedM * 10 + toleranceM * 2 + osrmRoute.distance * 0.001
    };
  }

  function buildRouteOption(analyzed, key, label, vehicle, dest, timeSlot) {
    const destRule = evaluateAccess(vehicle, dest, timeSlot);
    const hasProhibited = analyzed.prohibitedM > 0 || (dest && dest.zone === 'prohibido');

    const endPt = analyzed.coordsLngLat.length
      ? analyzed.coordsLngLat[analyzed.coordsLngLat.length - 1]
      : (dest ? [dest.lng, dest.lat] : null);
    const destOnPreferred = dest && endPt && isNearPreferredRoad(endPt[1], endPt[0], dest.zone, 55);
    const preferredOnlyZone = Boolean(
      dest && (
        (dest.zone === 'zona-c' && vehicle.tier === 'pesado') ||
        (dest.zone === 'exclusion' && vehicle.tier === 'c11' && timeSlot === 'peak')
      )
    );
    const destCtaRequired = Boolean(destRule && destRule.cta) && !(preferredOnlyZone && analyzed.toleranceM === 0 && analyzed.prohibitedM === 0 && destOnPreferred);
    const hasTolerance = analyzed.toleranceM > 0 || destCtaRequired;
    const requiresTolerance = hasProhibited || hasTolerance;

    let firstRestriction = analyzed.firstRestriction;
    if (requiresTolerance && !firstRestriction && dest) {
      firstRestriction = {
        lat: dest.lat,
        lng: dest.lng,
        status: hasProhibited ? 'prohibited' : 'tolerance',
        zoneLabel: dest.zoneLabel,
        street: dest.address || dest.name
      };
    }

    const eta = formatEta(analyzed.duration);
    const badgeText = hasProhibited
      ? 'Vía Prohibida'
      : requiresTolerance
      ? 'Requiere Tolerancia'
      : 'Habilitada';
    const noteText = hasProhibited
      ? 'Prohibido circular por Rambla / 18 de Julio · Usar calle paralela'
      : requiresTolerance
      ? `Requiere Solicitud de Tolerancia (${dest ? dest.zoneLabel : 'zona restringida'})`
      : '';

    return {
      key,
      label,
      badgeText,
      noteText,
      requiresTolerance,
      hasProhibited,
      corridorM: analyzed.corridorM || 0,
      distance: analyzed.distance,
      duration: analyzed.duration,
      mins: eta.mins,
      etaText: eta.etaText,
      kmText: formatKm(analyzed.distance),
      coordsLngLat: analyzed.coordsLngLat,
      segments: analyzed.segments,
      steps: analyzed.steps || [],
      firstRestriction
    };
  }

  // Parallel-street bypass candidates to route AROUND Av. 18 de Julio and Rambla Naciones Unidas
  const BYPASS_18_NORTH = [
    [-56.1885, -34.9028], // Av. Uruguay / Colonia
    [-56.1785, -34.9012], // Mercedes / Av. Uruguay
    [-56.1975, -34.9038]  // Colonia oeste
  ];
  const BYPASS_18_SOUTH = [
    [-56.1865, -34.9082], // Canelones / Constituyente
    [-56.1750, -34.9050]  // Constituyente / Av. Rivera
  ];
  const BYPASS_RAMBLA = [
    [-56.1535, -34.9070], // Av. Rivera (Pocitos)
    [-56.1355, -34.8955], // Av. Italia (Buceo / Malvín)
    [-56.1650, -34.8955], // Bvar. Artigas
    [-56.1460, -34.8780]  // Av. 8 de Octubre
  ];

  function bestWaypointFrom(origin, dest, list, maxBudget) {
    let best = null;
    let bestTotal = Infinity;
    list.forEach((wp) => {
      const d1 = haversineMeters(origin.lat, origin.lng, wp[1], wp[0]);
      const d2 = haversineMeters(wp[1], wp[0], dest.lat, dest.lng);
      if (d1 < 220 || d2 < 220) return;
      const total = d1 + d2;
      if (total <= maxBudget && total < bestTotal) {
        bestTotal = total;
        best = wp;
      }
    });
    return best;
  }

  function pickBypassWaypoints(origin, dest, vehicle, directDist, firstRestriction) {
    const maxBudget = directDist * 2.0 + 1400;
    const picks = [];

    if (vehicle.tier === 'pesado') {
      const corrPts = [];
      corridorIndex.forEach((c) => {
        if (!c.pts || !c.pts.length) return;
        const mid = c.pts[Math.floor(c.pts.length / 2)];
        corrPts.push([mid[1], mid[0]]);
      });
      const wpCorr = bestWaypointFrom(origin, dest, corrPts, maxBudget);
      if (wpCorr) picks.push(wpCorr);
      return picks;
    }

    const rText = `${(firstRestriction && firstRestriction.zoneLabel) || ''} ${(firstRestriction && firstRestriction.street) || ''}`.toLowerCase();
    const hitsRambla = rText.includes('rambla');
    const northPick = bestWaypointFrom(origin, dest, BYPASS_18_NORTH, maxBudget);
    const southPick = bestWaypointFrom(origin, dest, BYPASS_18_SOUTH, maxBudget);
    const ramblaPick = bestWaypointFrom(origin, dest, BYPASS_RAMBLA, maxBudget);

    if (hitsRambla) {
      if (ramblaPick) picks.push(ramblaPick);
      if (northPick) picks.push(northPick);
    } else {
      if (northPick) picks.push(northPick);
      if (southPick) picks.push(southPick);
      if (!picks.length && ramblaPick) picks.push(ramblaPick);
    }
    return picks.slice(0, 2);
  }

  function buildRealRouteOptions(analyzedList, vehicle, dest, timeSlot) {
    if (!analyzedList.length) return [];

    // Evaluate ALL real OSRM routes (main alternatives + any parallel bypass)
    const allOpts = analyzedList.map((a, i) => buildRouteOption(a, `opt-${i}`, 'Ruta', vehicle, dest, timeSlot));
    // Sort tolerance-free options by FASTEST duration first
    const freeOpts = allOpts.filter((o) => !o.requiresTolerance).sort((a, b) => a.duration - b.duration);
    // Sort restricted options by shortest distance
    const restrictedOpts = allOpts.filter((o) => o.requiresTolerance).sort((a, b) => a.distance - b.distance);

    // Case A: At least one tolerance-free route exists!
    if (freeOpts.length > 0) {
      const bestFree = {
        ...freeOpts[0],
        key: 'preferred',
        label: freeOpts[0].corridorM > 150 ? 'Vías preferentes' : 'Sin tolerancia'
      };

      // Card 1 (Verde - Habilitada) + Card 2 (Naranja/Roja - Directa con vía prohibida / tolerancia)
      if (restrictedOpts.length > 0) {
        return [
          bestFree,
          { ...restrictedOpts[0], key: 'direct', label: 'Directa' }
        ];
      }

      if (freeOpts.length > 1) {
        return [
          bestFree,
          { ...freeOpts[1], key: 'alt-free', label: 'Alternativa' }
        ];
      }

      return [bestFree];
    }

    // Case B: No tolerance-free route exists — show real restricted route(s) honestly
    const real = restrictedOpts.slice(0, 2);
    if (real.length === 1) {
      return [{ ...real[0], key: 'direct', label: 'Ruta directa' }];
    }
    return [
      { ...real[0], key: 'direct', label: 'Directa' },
      { ...real[1], key: 'preferred', label: 'Vías preferentes' }
    ];
  }

  function getSelectedRouteOption() {
    if (!state.routeOptions.length) return null;
    return state.routeOptions.find((r) => r.key === state.selectedRouteKey) || state.routeOptions[0];
  }

  function clearRouteLayer() {
    if (entryWarnMarker) {
      entryWarnMarker.remove();
      entryWarnMarker = null;
    }
    if (!map || !mapReady) return;
    const altSrc = map.getSource('mvd-route-alt');
    const actSrc = map.getSource('mvd-route-active');
    if (altSrc) altSrc.setData(emptyFc());
    if (actSrc) actSrc.setData(emptyFc());
  }

  function drawRouteOptionsOnMap() {
    if (!map || !mapReady) return;
    if (entryWarnMarker) {
      entryWarnMarker.remove();
      entryWarnMarker = null;
    }
    const altSrc = map.getSource('mvd-route-alt');
    const actSrc = map.getSource('mvd-route-active');
    if (!altSrc || !actSrc) return;

    if (!state.routeOptions.length) {
      altSrc.setData(emptyFc());
      actSrc.setData(emptyFc());
      return;
    }

    const unselected = state.routeOptions.find((r) => r.key !== state.selectedRouteKey);
    const selected = getSelectedRouteOption();

    // Hide alternative route during active navigation for a clean Waze look
    if (!state.navigating && unselected && unselected.coordsLngLat.length > 1) {
      altSrc.setData({
        type: 'FeatureCollection',
        features: [{
          type: 'Feature',
          properties: { routeKey: unselected.key, color: unselected.requiresTolerance ? '#EA580C' : '#16A34A' },
          geometry: { type: 'LineString', coordinates: unselected.coordsLngLat }
        }]
      });
    } else {
      altSrc.setData(emptyFc());
    }

    if (!selected) {
      actSrc.setData(emptyFc());
      return;
    }

    if (map.getLayer('route-active-casing') && map.getLayer('route-active-line')) {
      if (state.navigating) {
        map.setPaintProperty('route-active-casing', 'line-color', '#1E1B4B');
        map.setPaintProperty('route-active-casing', 'line-width', 15);
        map.setPaintProperty('route-active-line', 'line-width', 10);
      } else {
        map.setPaintProperty('route-active-casing', 'line-color', '#FFFFFF');
        map.setPaintProperty('route-active-casing', 'line-width', 9);
        map.setPaintProperty('route-active-line', 'line-width', 5.5);
      }
    }

    actSrc.setData({
      type: 'FeatureCollection',
      features: selected.segments
        .filter((s) => s.coords.length >= 2)
        .map((s) => ({
          type: 'Feature',
          properties: { color: segmentColor(s.status, state.navigating) },
          geometry: { type: 'LineString', coordinates: s.coords }
        }))
    });

    if (selected.requiresTolerance && selected.firstRestriction) {
      const fr = selected.firstRestriction;
      const el = document.createElement('div');
      el.className = 'entry-warn-dot';
      el.title = `Tolerancia desde ${fr.street} (${fr.zoneLabel})`;
      el.textContent = '!';
      entryWarnMarker = new maplibregl.Marker({ element: el, anchor: 'center' })
        .setLngLat([fr.lng, fr.lat])
        .addTo(map);
    }
  }

  function fitRouteBounds(coordsLngLat) {
    if (!map || !coordsLngLat || coordsLngLat.length < 2) return;
    const bounds = new maplibregl.LngLatBounds(coordsLngLat[0], coordsLngLat[0]);
    coordsLngLat.forEach((p) => bounds.extend(p));
    map.fitBounds(bounds, { padding: 54, pitch: 0, bearing: 0, duration: 500 });
  }

  async function computeAndDrawRoute(fitBounds) {
    const dest = getDestination();
    if (!map || !dest) {
      state.routeOptions = [];
      state.routeAnalysis = null;
      state.routeLoading = false;
      state.routeError = null;
      clearRouteLayer();
      renderAlert();
      return;
    }

    const reqId = ++state.routeReqId;
    if (routeAbortCtrl) routeAbortCtrl.abort();
    routeAbortCtrl = new AbortController();

    state.routeLoading = true;
    state.routeError = null;
    renderAlert();

    const o = state.origin;
    const url =
      `https://router.project-osrm.org/route/v1/driving/${o.lng},${o.lat};${dest.lng},${dest.lat}` +
      `?overview=full&geometries=geojson&steps=true&alternatives=3`;

    try {
      const resp = await fetch(url, { signal: routeAbortCtrl.signal });
      if (!resp.ok) throw new Error(`OSRM HTTP ${resp.status}`);
      const data = await resp.json();
      if (reqId !== state.routeReqId) return;
      if (!data.routes || !data.routes.length || !data.routes[0].geometry || !data.routes[0].geometry.coordinates.length) {
        throw new Error('OSRM no devolvió geometría de ruta válida');
      }

      const v = getVehicle();
      const analyzed = data.routes.map((r, idx) => ({ idx, ...analyzeOsrmRoute(r, v, state.timeSlot) }));

      // If destination itself is legal without tolerance and ALL 3 alternatives hit 18 de Julio / Rambla / restrictions,
      // automatically request parallel-street bypass routes from OSRM
      const destRule = evaluateAccess(v, dest, state.timeSlot);
      const destLegalWithoutTol = dest.zone !== 'prohibido' && !(destRule && destRule.cta);
      const hasFreeAlready = analyzed.some((a) => a.prohibitedM === 0 && a.toleranceM === 0);

      if (destLegalWithoutTol && !hasFreeAlready) {
        const directDist = Math.min(...analyzed.map((a) => a.distance));
        const firstRest = analyzed[0].firstRestriction;
        const waypoints = pickBypassWaypoints(o, dest, v, directDist, firstRest);
        if (waypoints.length) {
          const bypassResults = await Promise.all(
            waypoints.map(async (wp) => {
              try {
                const altUrl =
                  `https://router.project-osrm.org/route/v1/driving/${o.lng},${o.lat};${wp[0]},${wp[1]};${dest.lng},${dest.lat}` +
                  `?overview=full&geometries=geojson&steps=true`;
                const altResp = await fetch(altUrl, { signal: routeAbortCtrl.signal });
                if (!altResp.ok) return null;
                const altData = await altResp.json();
                if (!altData.routes || !altData.routes.length || !altData.routes[0].geometry) return null;
                const candidate = analyzeOsrmRoute(altData.routes[0], v, state.timeSlot);
                if (candidate.prohibitedM === 0 && candidate.toleranceM === 0 && candidate.distance <= directDist * 2.3) {
                  return candidate;
                }
              } catch (altErr) {
                if (altErr && altErr.name === 'AbortError') return null;
                console.error('Error buscando rodeo paralelo en OSRM:', altErr);
              }
              return null;
            })
          );
          if (reqId !== state.routeReqId) return;
          bypassResults.forEach((cand) => {
            if (cand) analyzed.push({ idx: analyzed.length, ...cand });
          });
        }
      }

      state.routeOptions = buildRealRouteOptions(analyzed, v, dest, state.timeSlot);
      // Select a tolerance-free route by default whenever one exists
      const allowedOpt = state.routeOptions.find((opt) => !opt.requiresTolerance);
      state.selectedRouteKey = allowedOpt ? allowedOpt.key : state.routeOptions[0].key;
      state.routeAnalysis = getSelectedRouteOption();
      drawRouteOptionsOnMap();
      state.routeLoading = false;
      state.routeError = null;
      renderAlert();

      if (fitBounds && !state.navigating && state.routeAnalysis) {
        fitRouteBounds(state.routeAnalysis.coordsLngLat);
      }
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      if (reqId !== state.routeReqId) return;
      console.error('Error al calcular la ruta real en OSRM:', err, { url });
      state.routeOptions = [];
      state.routeAnalysis = null;
      state.routeLoading = false;
      state.routeError = 'No se pudo trazar la ruta real por calles (error de OSRM). Revisá la consola (F12).';
      clearRouteLayer();
      showToast('Error OSRM: revisá la consola (F12)', 3500);
      renderAlert();
    }
  }

  // ===== Live Navigation (Native MapLibre 3D Pitch + Camera Rotation in [lng, lat]) =====
  function prepareSimGeometry(opt) {
    const pts = opt.coordsLngLat || [];
    const cum = [0];
    let total = 0;
    for (let i = 1; i < pts.length; i++) {
      // pts are [lng, lat]; segDistanceMeters takes [lat, lng]
      total += segDistanceMeters([pts[i - 1][1], pts[i - 1][0]], [pts[i][1], pts[i][0]]);
      cum.push(total);
    }
    state.simCumDists = cum;
    state.simTotalDistM = Math.max(1, total);

    const stepDists = [];
    let running = 0;
    (opt.steps || []).forEach((s) => {
      running += s.distance || 0;
      stepDists.push({ dist: running, step: s });
    });
    state.simStepDists = stepDists;
  }

  function sampleRouteAtDistance(opt, distM) {
    const pts = opt.coordsLngLat;
    const cum = state.simCumDists;
    if (!pts.length) return { lng: state.origin.lng, lat: state.origin.lat, bearing: 0, turnAhead: false };
    if (pts.length === 1 || distM <= 0) {
      const brg = pts.length > 1 ? computeBearingDeg([pts[0][1], pts[0][0]], [pts[1][1], pts[1][0]]) : 0;
      return { lng: pts[0][0], lat: pts[0][1], bearing: brg, turnAhead: false };
    }
    if (distM >= state.simTotalDistM) {
      const last = pts.length - 1;
      const brg = computeBearingDeg([pts[last - 1][1], pts[last - 1][0]], [pts[last][1], pts[last][0]]);
      return { lng: pts[last][0], lat: pts[last][1], bearing: brg, turnAhead: false };
    }
    let idx = 0;
    while (idx < cum.length - 2 && cum[idx + 1] < distM) idx++;
    const segStart = cum[idx];
    const segEnd = cum[idx + 1];
    const t = Math.max(0, Math.min(1, (distM - segStart) / Math.max(0.01, segEnd - segStart)));
    const a = pts[idx];     // [lng, lat]
    const b = pts[idx + 1]; // [lng, lat]
    const lng = a[0] + (b[0] - a[0]) * t;
    const lat = a[1] + (b[1] - a[1]) * t;
    const bearing = computeBearingDeg([a[1], a[0]], [b[1], b[0]]);
    let turnAhead = false;
    if (idx + 2 < pts.length) {
      const c = pts[idx + 2];
      const nextBearing = computeBearingDeg([b[1], b[0]], [c[1], c[0]]);
      if (Math.abs(shortestAngleDelta(bearing, nextBearing)) > 28 && segEnd - distM < 85) {
        turnAhead = true;
      }
    }
    return { lng, lat, bearing, turnAhead };
  }

  function updateNavHud() {
    const opt = getSelectedRouteOption();
    if (!opt) return;
    const total = Math.max(1, state.simTotalDistM);
    const remainRatio = Math.max(0, 1 - Math.min(1, state.simDistM / total));
    const remainDist = opt.distance * remainRatio;
    const { mins, etaText } = formatEta(opt.duration * remainRatio);

    $('navEtaVal').textContent = etaText;
    $('navSubMetrics').textContent = remainRatio <= 0.005 ? 'Llegada • 0,0 km' : `${mins} min • ${formatKm(remainDist)}`;
    $('navSpeedVal').textContent = Math.round(state.simSpeedKmh);

    let nextDistText = 'Destino';
    let streetText = 'Llegaste a tu destino';
    let arrowDir = 'straight';

    if (remainRatio > 0.01) {
      const totalSteps = state.simStepDists.length ? state.simStepDists[state.simStepDists.length - 1].dist : total;
      const scale = total / Math.max(1, totalSteps);
      const scaledDist = state.simDistM / (scale || 1);
      const upcoming = state.simStepDists.find((sd) => sd.dist > scaledDist + 8);
      if (upcoming) {
        nextDistText = formatShortDist(Math.max(10, (upcoming.dist - scaledDist) * (scale || 1)));
        const s = upcoming.step;
        const mod = (s.maneuver && s.maneuver.modifier) || 'straight';
        arrowDir = mod.includes('right') ? 'right' : mod.includes('left') ? 'left' : 'straight';
        const roadName = s.name || opt.label;
        if (arrowDir === 'right') streetText = `Girá a la derecha por ${roadName}`;
        else if (arrowDir === 'left') streetText = `Girá a la izquierda por ${roadName}`;
        else streetText = `Seguí recto por ${roadName}`;
      } else {
        nextDistText = formatShortDist(remainDist);
        streetText = opt.requiresTolerance && opt.firstRestriction
          ? `${opt.firstRestriction.street} (${opt.firstRestriction.zoneLabel})`
          : opt.label;
      }
    }

    $('navDistVal').textContent = nextDistText;
    $('navStreetVal').textContent = streetText;
    $('navArrowIcon').innerHTML = arrowSvgByDir(arrowDir);
    $('navTopBanner').classList.toggle('banner-warn', opt.requiresTolerance);
  }

  function apply3DMode() {
    const btn = $('toggle3dBtn');
    if (btn) {
      // Always display the CURRENT mode: 3D when pitch > 0, 2D when flat
      btn.textContent = state.nav3D ? '3D' : '2D';
      btn.classList.toggle('active', state.nav3D);
      btn.setAttribute('aria-pressed', String(state.nav3D));
      btn.title = state.nav3D ? 'Modo actual: 3D (tocar para cambiar a 2D)' : 'Modo actual: 2D (tocar para cambiar a 3D)';
    }
    if (state.navigating) {
      renderOriginMarker();
      if (map) {
        if (state.nav3D) {
          beginCameraAnimation(600);
          map.easeTo({
            center: isFollowingTruck ? [state.origin.lng, state.origin.lat] : map.getCenter(),
            pitch: 60,
            zoom: isFollowingTruck ? 17.5 : map.getZoom(),
            bearing: state.navHeadingDeg,
            padding: NAV_PADDING_3D,
            duration: 600
          });
        } else {
          // 2D mode is ALWAYS straight (north up: bearing 0, pitch 0)
          beginCameraAnimation(400);
          map.easeTo({
            center: isFollowingTruck ? [state.origin.lng, state.origin.lat] : map.getCenter(),
            pitch: 0,
            bearing: 0,
            padding: NAV_PADDING_2D,
            duration: 400
          });
        }
      }
    }
  }

  function pauseSimulation() {
    state.simRunning = false;
    if (simRafId !== null) {
      cancelAnimationFrame(simRafId);
      simRafId = null;
    }
    simLastTs = null;
    const btn = $('simAdvanceBtn');
    if (btn) {
      btn.textContent = 'Simular';
      btn.classList.remove('is-running');
    }
  }

  function simTick(ts) {
    if (!state.simRunning || !state.navigating) return;
    const opt = getSelectedRouteOption();
    if (!opt) {
      pauseSimulation();
      return;
    }
    if (simLastTs === null) simLastTs = ts;
    const dt = Math.min(0.08, (ts - simLastTs) / 1000);
    simLastTs = ts;

    const sampleNow = sampleRouteAtDistance(opt, state.simDistM);
    const remainM = Math.max(0, state.simTotalDistM - state.simDistM);

    let targetKmh = 40;
    if (remainM < 55) targetKmh = Math.max(0, (remainM / 55) * 32);
    else if (sampleNow.turnAhead) targetKmh = 23;

    const accel = targetKmh > state.simSpeedKmh ? 16 : 24;
    state.simSpeedKmh = Math.max(0, state.simSpeedKmh + Math.max(-accel * dt, Math.min(accel * dt, targetKmh - state.simSpeedKmh)));
    state.simDistM = Math.min(state.simTotalDistM, state.simDistM + (state.simSpeedKmh / 3.6) * state.simMultiplier * dt);

    const pos = sampleRouteAtDistance(opt, state.simDistM);
    const hDelta = shortestAngleDelta(state.navHeadingDeg, pos.bearing);
    const maxTurn = 110 * dt * Math.min(2, state.simMultiplier);
    state.navHeadingDeg = (state.navHeadingDeg + Math.max(-maxTurn, Math.min(maxTurn, hDelta)) + 360) % 360;
    state.origin = { ...state.origin, lat: pos.lat, lng: pos.lng, label: 'Simulación en ruta' };

    updateMarkerTransformFast(pos.lat, pos.lng, state.navHeadingDeg);
    if (map && isFollowingTruck && !isCameraAnimating) {
      if (state.nav3D) {
        // Waze native 3D: rotate map camera in direction of travel, truck points UP in lower third
        map.jumpTo({
          center: [pos.lng, pos.lat],
          bearing: state.navHeadingDeg,
          pitch: 60,
          zoom: 17.5,
          padding: NAV_PADDING_3D
        });
      } else {
        // 2D mode: north up ALWAYS (bearing: 0, pitch: 0), truck marker rotates
        map.jumpTo({
          center: [pos.lng, pos.lat],
          bearing: 0,
          pitch: 0,
          padding: NAV_PADDING_2D
        });
      }
    }
    updateNavHud();

    if (state.simDistM >= state.simTotalDistM - 0.5) {
      state.simSpeedKmh = 0;
      updateNavHud();
      pauseSimulation();
      showToast('Llegaste a destino', 2600);
      return;
    }
    simRafId = requestAnimationFrame(simTick);
  }

  function startSimulation() {
    const opt = getSelectedRouteOption();
    if (!opt || opt.coordsLngLat.length < 2) return;
    if (state.simDistM >= state.simTotalDistM - 1) {
      state.simDistM = 0;
      state.simSpeedKmh = 0;
    }
    state.simRunning = true;
    simLastTs = null;
    const btn = $('simAdvanceBtn');
    if (btn) {
      btn.textContent = 'Pausar';
      btn.classList.add('is-running');
    }
    simRafId = requestAnimationFrame(simTick);
  }

  function enterNavMode() {
    const opt = getSelectedRouteOption();
    if (!opt || !opt.coordsLngLat.length) return;
    pauseSimulation();
    closeActivePopup();
    state.navigating = true;
    state.nav3D = true;
    setFollowingTruck(true);
    state.simDistM = 0;
    state.simSpeedKmh = 0;
    prepareSimGeometry(opt);
    if (opt.coordsLngLat.length >= 2) {
      const p0 = opt.coordsLngLat[0];
      const p1 = opt.coordsLngLat[1];
      state.navHeadingDeg = computeBearingDeg([p0[1], p0[0]], [p1[1], p1[0]]);
    }
    state.origin = { ...state.origin, lng: opt.coordsLngLat[0][0], lat: opt.coordsLngLat[0][1] };

    document.querySelector('.app-frame').classList.add('nav-mode');
    $('navTopBanner').classList.remove('hidden');
    $('navSideControls').classList.remove('hidden');
    $('navSpeedo').classList.remove('hidden');
    $('navBottomHud').classList.remove('hidden');

    syncMarkerStyleUi();
    setZoningLayersVisibility(false);
    drawRouteOptionsOnMap();
    renderOriginMarker();
    updateNavHud();
    apply3DMode();

    if (map) {
      setTimeout(() => {
        forceMapResize();
        map.easeTo({
          center: [state.origin.lng, state.origin.lat],
          bearing: state.navHeadingDeg,
          pitch: 60,
          zoom: 17.5,
          padding: NAV_PADDING_3D,
          duration: 600
        });
      }, 60);
    }

    if (navigator.geolocation && watchId === null) {
      watchId = navigator.geolocation.watchPosition(
        (p) => {
          if (!state.navigating || state.simRunning) return;
          state.origin = { lat: p.coords.latitude, lng: p.coords.longitude, label: 'Mi ubicación GPS', isLiveGps: true };
          if (typeof p.coords.speed === 'number' && p.coords.speed >= 0) {
            state.simSpeedKmh = p.coords.speed * 3.6;
            $('navSpeedVal').textContent = Math.round(state.simSpeedKmh);
          }
          if (typeof p.coords.heading === 'number' && !Number.isNaN(p.coords.heading)) {
            state.navHeadingDeg = p.coords.heading;
          }
          updateMarkerTransformFast(state.origin.lat, state.origin.lng, state.navHeadingDeg);
          if (map && isFollowingTruck && !isCameraAnimating) {
            map.jumpTo({
              center: [state.origin.lng, state.origin.lat],
              bearing: state.nav3D ? state.navHeadingDeg : 0,
              pitch: state.nav3D ? 60 : 0,
              padding: state.nav3D ? NAV_PADDING_3D : NAV_PADDING_2D
            });
          }
        },
        () => {},
        { enableHighAccuracy: true, maximumAge: 5000 }
      );
    }
  }

  function exitNavMode() {
    pauseSimulation();
    state.navigating = false;
    state.simSpeedKmh = 0;
    document.querySelector('.app-frame').classList.remove('nav-mode');
    $('navTopBanner').classList.add('hidden');
    $('navSideControls').classList.add('hidden');
    $('navSpeedo').classList.add('hidden');
    $('navBottomHud').classList.add('hidden');
    renderOriginMarker();
    setZoningLayersVisibility(true);
    drawRouteOptionsOnMap();
    if (map) {
      map.easeTo({ pitch: 0, bearing: 0, padding: { top: 0, bottom: 0, left: 0, right: 0 }, duration: 500 });
      setTimeout(() => {
        forceMapResize();
        const opt = getSelectedRouteOption();
        if (opt && opt.coordsLngLat.length > 1) fitRouteBounds(opt.coordsLngLat);
      }, 90);
    }
    renderAlert();
  }

  function simulateNavStep() {
    if (state.simRunning) pauseSimulation();
    else startSimulation();
  }

  function requestLiveGps() {
    const flyToOrigin = (targetZoom) => {
      if (!map) return;
      beginCameraAnimation(1100);
      map.flyTo({
        center: [state.origin.lng, state.origin.lat],
        zoom: targetZoom,
        curve: 1.4,
        duration: 1100,
        essential: true
      });
    };

    if (!navigator.geolocation) {
      showToast('Sin GPS · Origen: Tres Cruces');
      flyToOrigin(15);
      return;
    }
    showToast('Buscando ubicación GPS...', 2000);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        state.origin = { lat: pos.coords.latitude, lng: pos.coords.longitude, label: 'Mi ubicación GPS', isLiveGps: true };
        syncOriginInput();
        renderOriginMarker();
        flyToOrigin(state.navigating ? 17.5 : 15);
        showToast('Ubicación GPS activa');
        if (getDestination()) computeAndDrawRoute(false);
      },
      () => {
        state.origin = { ...TRES_CRUCES_ORIGIN };
        syncOriginInput();
        renderOriginMarker();
        showToast('Sin GPS · Origen: Tres Cruces');
        flyToOrigin(15);
      },
      { enableHighAccuracy: true, timeout: 7000 }
    );
  }

  // ===== Tab Navigation & UI Sync =====
  function switchTab(name) {
    document.querySelectorAll('.tab-panel').forEach((p) => {
      const on = p.id === `tab-${name}`;
      p.classList.toggle('active', on);
      p.hidden = !on;
    });
    document.querySelectorAll('.nav-btn').forEach((b) => {
      const on = b.dataset.tab === name;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', String(on));
    });
    if (name === 'mapa') setTimeout(forceMapResize, 60);
  }

  function syncVehicleUi() {
    const v = getVehicle();
    $('hdrVehicleCode').textContent = v.code;
    $('hdrVehicleWeight').textContent = v.weightLabel;
    $('dimMaxLength').textContent = v.maxLength;
    if (document.activeElement !== $('tolPlate')) $('tolPlate').value = state.plate;
    if (document.activeElement !== $('truckPlateInput')) $('truckPlateInput').value = state.plate;
  }

  function renderAlert() {
    const slot = $('routeAlertSlot');
    const d = getDestination();
    if (!d) {
      slot.innerHTML = '';
      return;
    }

    if (state.routeLoading) {
      slot.innerHTML = `
        <div class="route-alert">
          <div class="nav-metrics">
            <div class="nm-cell nm-eta"><span>ETA</span><strong>--:--</strong></div>
            <div class="nm-cell"><span>Duración</span><strong>...</strong></div>
            <div class="nm-cell"><span>Distancia</span><strong>...</strong></div>
          </div>
          <div class="ra-sub">Calculando opciones de ruta con OSRM...</div>
        </div>
      `;
      return;
    }

    if (state.routeError) {
      slot.innerHTML = `
        <div class="route-alert lvl-danger">
          <div class="ra-title">No se pudo calcular la ruta real</div>
          <div class="ra-sub">${state.routeError}</div>
          <div class="ra-actions">
            <button type="button" id="retryRouteBtn" class="btn btn-primary btn-block">Reintentar</button>
          </div>
        </div>
      `;
      const retryBtn = $('retryRouteBtn');
      if (retryBtn) retryBtn.addEventListener('click', () => computeAndDrawRoute(true));
      return;
    }

    const selOpt = getSelectedRouteOption();
    if (!selOpt) return;

    const optionsHtml = state.routeOptions
      .map((opt) => {
        const isSel = opt.key === state.selectedRouteKey;
        const kindCls = opt.hasProhibited ? 'opt-prohibited' : opt.requiresTolerance ? 'opt-restricted' : 'opt-allowed';
        const tagCls = opt.hasProhibited ? 'rt-prohibited' : opt.requiresTolerance ? 'rt-restricted' : 'rt-allowed';
        return `
          <button type="button" class="route-opt-card ${kindCls} ${isSel ? 'selected' : ''}" data-route-key="${opt.key}" aria-pressed="${isSel}">
            <div class="roc-top"><span class="roc-tag ${tagCls}">${opt.badgeText}</span></div>
            <div class="roc-title">${opt.label}</div>
            <div class="roc-time">${opt.mins} min</div>
            <div class="roc-meta">${opt.kmText} · ETA ${opt.etaText}</div>
            ${opt.noteText ? `<div class="roc-req">${opt.noteText}</div>` : ''}
          </button>
        `;
      })
      .join('');

    const gridCls = state.routeOptions.length === 1 ? 'route-options-grid single-opt' : 'route-options-grid';

    const fr = selOpt.firstRestriction;
    const prefillAddress = fr
      ? `${d.address} · Tramo restringido: ${fr.street} (${fr.zoneLabel})`
      : `${d.address} (${d.zoneLabel})`;

    const alertLvl = selOpt.hasProhibited ? 'danger' : selOpt.requiresTolerance ? 'warning' : 'success';

    slot.innerHTML = `
      <div class="route-alert lvl-${alertLvl}">
        <div class="${gridCls}" role="group" aria-label="Comparar rutas">${optionsHtml}</div>
        <div class="ra-actions">
          ${
            selOpt.requiresTolerance
              ? `<button type="button" id="goTolBtn" class="btn btn-tolerance-cta">Pedir tolerancia para esta ruta</button>
                 <button type="button" id="startNavBtn" class="btn btn-outline" style="flex:0 0 auto">Navegar</button>`
              : `<button type="button" id="startNavBtn" class="btn btn-primary btn-block">Iniciar navegación</button>`
          }
        </div>
      </div>
    `;

    slot.querySelectorAll('.route-opt-card').forEach((card) => {
      card.addEventListener('click', () => {
        state.selectedRouteKey = card.dataset.routeKey;
        state.routeAnalysis = getSelectedRouteOption();
        drawRouteOptionsOnMap();
        renderAlert();
      });
    });

    const navBtn = $('startNavBtn');
    if (navBtn) navBtn.addEventListener('click', enterNavMode);

    const tolBtn = $('goTolBtn');
    if (tolBtn) {
      tolBtn.addEventListener('click', () => {
        $('tolAddress').value = prefillAddress;
        $('tolPlate').value = state.plate;
        $('tolConfirmation').classList.add('hidden');
        switchTab('tolerancia');
      });
    }
  }

  function selectDestination(id, fly = true) {
    state.customSelection = null;
    state.selectedDestId = id;
    const d = getDestination();
    if (d) {
      $('destinationSearch').value = d.name;
      $('clearSearchBtn').classList.remove('hidden');
      $('tolAddress').value = d.address;
    }
    $('searchResults').classList.add('hidden');
    closeActivePopup();
    renderDestinationMarkers();
    renderAlert();
    computeAndDrawRoute(fly);
  }

  function syncOriginInput() {
    const originInput = $('originSearch');
    if (!originInput) return;
    if (state.origin.isLiveGps) {
      originInput.value = 'Tu ubicación actual';
    } else {
      originInput.value = state.origin.label || 'Tu ubicación actual';
    }
  }

  function swapOriginAndDestination() {
    const dest = getDestination();
    if (!dest) {
      showToast('Elegí un destino para invertir');
      return;
    }
    const prevOrigin = { ...state.origin };
    const prevDest = { ...dest };

    state.origin = {
      lat: prevDest.lat,
      lng: prevDest.lng,
      label: prevDest.name,
      isLiveGps: false
    };

    const matchedDest = DESTINATIONS.find((d) => norm(d.name) === norm(prevOrigin.label));
    if (matchedDest) {
      state.customSelection = null;
      state.selectedDestId = matchedDest.id;
    } else {
      const z = detectZoneAt(prevOrigin.lat, prevOrigin.lng);
      state.selectedDestId = null;
      state.customSelection = {
        id: 'custom-swap',
        name: prevOrigin.label || 'Punto anterior',
        address: prevOrigin.label || 'Montevideo',
        zone: z.zone,
        zoneLabel: z.zoneLabel,
        lat: prevOrigin.lat,
        lng: prevOrigin.lng
      };
    }

    const nextDest = getDestination();
    syncOriginInput();
    $('destinationSearch').value = nextDest.name;
    $('clearSearchBtn').classList.remove('hidden');
    $('tolAddress').value = nextDest.address;
    $('searchResults').classList.add('hidden');
    closeActivePopup();
    renderOriginMarker();
    renderDestinationMarkers();
    renderAlert();
    computeAndDrawRoute(true);
  }

  function escapeHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function classifyAddressZone(lat, lng) {
    if (isNearLineSet(lat, lng, prohibitedIndex, 22)) {
      return { zone: 'prohibido', zoneLabel: 'Vía Prohibida' };
    }
    if (isNearLineSet(lat, lng, corridorIndex, 45)) {
      return { zone: 'corredor', zoneLabel: 'Corredor' };
    }
    return detectZoneAt(lat, lng);
  }

  function isInsideMvdBbox(lng, lat) {
    return lng >= -56.45 && lng <= -56.02 && lat >= -34.95 && lat <= -34.70;
  }

  function dedupeGeoResults(items) {
    const seen = new Set();
    const out = [];
    items.forEach((it) => {
      if (!it || !it.name) return;
      const key = `${norm(it.name)}|${it.lat.toFixed(4)},${it.lng.toFixed(4)}`;
      if (seen.has(key)) return;
      seen.add(key);
      out.push(it);
    });
    return out;
  }

  async function searchMontevideoAddresses(query, signal) {
    const q = query.trim();
    if (q.length < 3) return [];

    // 1. Primary: Photon API (fast street + house number autocomplete biased to Montevideo)
    try {
      const photonUrl = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&lat=-34.9011&lon=-56.1645&bbox=-56.45,-34.95,-56.02,-34.70&limit=6&lang=es`;
      const res = await fetch(photonUrl, { signal });
      if (res.ok) {
        const data = await res.json();
        const feats = Array.isArray(data && data.features) ? data.features : [];
        const parsed = [];
        feats.forEach((f) => {
          const coords = f.geometry && f.geometry.coordinates;
          if (!coords || coords.length < 2) return;
          const lng = Number(coords[0]);
          const lat = Number(coords[1]);
          if (!Number.isFinite(lat) || !Number.isFinite(lng) || !isInsideMvdBbox(lng, lat)) return;
          const p = f.properties || {};
          const name = (p.street && p.housenumber)
            ? `${p.street} ${p.housenumber}`
            : (p.name || p.street || '');
          if (!name) return;
          const subParts = [p.district || p.locality || p.suburb, p.city || 'Montevideo']
            .filter((v) => v && norm(v) !== norm(name));
          const sub = subParts.join(', ') || 'Montevideo';
          const z = classifyAddressZone(lat, lng);
          parsed.push({
            name,
            sub,
            fullAddress: sub ? `${name}, ${sub}` : name,
            lat,
            lng,
            zone: z.zone,
            zoneLabel: z.zoneLabel
          });
        });
        const unique = dedupeGeoResults(parsed);
        if (unique.length > 0) return unique.slice(0, 6);
      }
    } catch (err) {
      if (err && err.name === 'AbortError') throw err;
    }

    // 2. Fallback: Nominatim bounded to Montevideo, Uruguay
    const nomUrl = `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=6&countrycodes=uy&viewbox=-56.45,-34.70,-56.02,-34.95&bounded=1&q=${encodeURIComponent(q)}`;
    const res = await fetch(nomUrl, { signal, headers: { 'Accept-Language': 'es' } });
    if (!res.ok) return [];
    const list = await res.json();
    if (!Array.isArray(list)) return [];
    const parsed = [];
    list.forEach((item) => {
      const lat = Number(item.lat);
      const lng = Number(item.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || !isInsideMvdBbox(lng, lat)) return;
      const addr = item.address || {};
      const name = addr.road
        ? (addr.house_number ? `${addr.road} ${addr.house_number}` : addr.road)
        : (item.name || String(item.display_name || '').split(',')[0].trim());
      if (!name) return;
      const subParts = [addr.suburb || addr.neighbourhood || addr.quarter, addr.city || 'Montevideo']
        .filter((v) => v && norm(v) !== norm(name));
      const sub = subParts.join(', ') || 'Montevideo';
      const z = classifyAddressZone(lat, lng);
      parsed.push({
        name,
        sub,
        fullAddress: sub ? `${name}, ${sub}` : name,
        lat,
        lng,
        zone: z.zone,
        zoneLabel: z.zoneLabel
      });
    });
    return dedupeGeoResults(parsed).slice(0, 6);
  }

  function setupSearch() {
    const originInput = $('originSearch');
    const input = $('destinationSearch');
    const clearBtn = $('clearSearchBtn');
    const swapBtn = $('swapRouteBtn');
    const dd = $('searchResults');
    let activeField = 'dest';
    let searchDebounceTimer = null;
    let searchAbortCtrl = null;
    let searchReqSeq = 0;

    function cancelPendingSearch() {
      if (searchDebounceTimer) {
        clearTimeout(searchDebounceTimer);
        searchDebounceTimer = null;
      }
      if (searchAbortCtrl) {
        searchAbortCtrl.abort();
        searchAbortCtrl = null;
      }
    }

    function applyRemoteSelection(field, item) {
      cancelPendingSearch();
      dd.classList.add('hidden');
      if (field === 'origin') {
        state.origin = { lat: item.lat, lng: item.lng, label: item.name, isLiveGps: false };
        state.pickingOrigin = false;
        $('originModeBtn').classList.remove('active');
        $('originModeBtn').setAttribute('aria-pressed', 'false');
        syncOriginInput();
        renderOriginMarker();
        if (getDestination()) {
          computeAndDrawRoute(true);
        } else if (map) {
          map.flyTo({ center: [item.lng, item.lat], zoom: 15, duration: 700 });
        }
        return;
      }

      state.selectedDestId = null;
      state.customSelection = {
        id: 'custom-addr',
        name: item.name,
        address: item.fullAddress,
        zone: item.zone,
        zoneLabel: item.zoneLabel,
        lat: item.lat,
        lng: item.lng
      };
      input.value = item.name;
      clearBtn.classList.remove('hidden');
      $('tolAddress').value = item.fullAddress;
      closeActivePopup();
      renderDestinationMarkers();
      renderAlert();
      computeAndDrawRoute(true);
    }

    function renderSuggestions(field, q, remoteItems, statusMode) {
      const n = norm(q.trim());
      const localHits = n
        ? DESTINATIONS.filter((d) => norm(d.name).includes(n) || norm(d.address).includes(n) || norm(d.zoneLabel).includes(n))
        : DESTINATIONS;

      const quickActions = (field === 'origin' && n.length < 3)
        ? `
          <button type="button" class="dd-item dd-item-action" data-origin-action="gps" role="option">
            <span><span class="dd-name">Tu ubicación actual (GPS)</span><span class="dd-sub">Usar posición del dispositivo</span></span>
          </button>
          <button type="button" class="dd-item dd-item-action" data-origin-action="pick" role="option">
            <span><span class="dd-name">Elegir punto en el mapa</span><span class="dd-sub">Tocá el mapa para fijar el origen</span></span>
          </button>`
        : '';

      const localHtml = localHits.map((d) => `
        <button type="button" class="dd-item" data-local-id="${d.id}" role="option">
          <span><span class="dd-name">${escapeHtml(d.name)}</span><span class="dd-sub">${escapeHtml(d.address)}</span></span>
          <span class="dd-tag dt-${d.zone}">${escapeHtml(d.zoneLabel)}</span>
        </button>`).join('');

      const remoteHtml = (remoteItems || []).map((item, idx) => `
        <button type="button" class="dd-item" data-remote-idx="${idx}" role="option">
          <span><span class="dd-name">${escapeHtml(item.name)}</span><span class="dd-sub">${escapeHtml(item.sub)}</span></span>
          <span class="dd-tag dt-${item.zone}">${escapeHtml(item.zoneLabel)}</span>
        </button>`).join('');

      let statusHtml = '';
      if (statusMode === 'loading') {
        statusHtml = `<div class="dd-status">Buscando direcciones...</div>`;
      } else if ((statusMode === 'empty' || statusMode === 'error') && localHits.length === 0 && (!remoteItems || remoteItems.length === 0)) {
        statusHtml = `<div class="dd-status">No se encontraron direcciones en Montevideo</div>`;
      }

      dd.innerHTML = quickActions + localHtml + remoteHtml + statusHtml;

      const gpsBtn = dd.querySelector('[data-origin-action="gps"]');
      if (gpsBtn) {
        gpsBtn.addEventListener('click', () => {
          cancelPendingSearch();
          state.pickingOrigin = false;
          $('originModeBtn').classList.remove('active');
          $('originModeBtn').setAttribute('aria-pressed', 'false');
          dd.classList.add('hidden');
          requestLiveGps();
        });
      }
      const pickBtn = dd.querySelector('[data-origin-action="pick"]');
      if (pickBtn) {
        pickBtn.addEventListener('click', () => {
          cancelPendingSearch();
          state.pickingOrigin = true;
          $('originModeBtn').classList.add('active');
          $('originModeBtn').setAttribute('aria-pressed', 'true');
          dd.classList.add('hidden');
          showToast('Tocá el mapa para fijar tu origen', 0);
        });
      }
      dd.querySelectorAll('.dd-item[data-local-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          cancelPendingSearch();
          const id = btn.dataset.localId;
          if (field === 'origin') {
            const d = DESTINATIONS.find((x) => x.id === id);
            if (!d) return;
            state.origin = { lat: d.lat, lng: d.lng, label: d.name, isLiveGps: false };
            state.pickingOrigin = false;
            $('originModeBtn').classList.remove('active');
            $('originModeBtn').setAttribute('aria-pressed', 'false');
            syncOriginInput();
            dd.classList.add('hidden');
            renderOriginMarker();
            if (getDestination()) computeAndDrawRoute(true);
            else if (map) map.flyTo({ center: [d.lng, d.lat], zoom: 14, duration: 700 });
          } else {
            selectDestination(id);
          }
        });
      });
      dd.querySelectorAll('.dd-item[data-remote-idx]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const item = remoteItems[Number(btn.dataset.remoteIdx)];
          if (item) applyRemoteSelection(field, item);
        });
      });
      dd.classList.remove('hidden');
    }

    function scheduleRemoteSearch(field, rawQuery) {
      cancelPendingSearch();
      const q = rawQuery.trim();
      if (q.length < 3) {
        renderSuggestions(field, q, [], 'idle');
        return;
      }
      const reqId = ++searchReqSeq;
      renderSuggestions(field, q, [], 'loading');
      searchDebounceTimer = setTimeout(async () => {
        const ctrl = new AbortController();
        searchAbortCtrl = ctrl;
        try {
          const results = await searchMontevideoAddresses(q, ctrl.signal);
          if (reqId !== searchReqSeq || activeField !== field) return;
          renderSuggestions(field, q, results, results.length ? 'idle' : 'empty');
        } catch (err) {
          if (err && err.name === 'AbortError') return;
          if (reqId !== searchReqSeq || activeField !== field) return;
          renderSuggestions(field, q, [], 'error');
        }
      }, 300);
    }

    if (originInput) {
      originInput.addEventListener('focus', () => {
        activeField = 'origin';
        originInput.select();
        renderSuggestions('origin', '', [], 'idle');
      });
      originInput.addEventListener('input', () => {
        activeField = 'origin';
        scheduleRemoteSearch('origin', originInput.value);
      });
      originInput.addEventListener('blur', () => {
        setTimeout(() => {
          if (activeField !== 'origin' || dd.classList.contains('hidden')) {
            if (!originInput.value.trim()) syncOriginInput();
          }
        }, 120);
      });
    }

    input.addEventListener('focus', () => {
      activeField = 'dest';
      if (input.value.trim().length >= 3) {
        scheduleRemoteSearch('dest', input.value);
      } else {
        renderSuggestions('dest', '', [], 'idle');
      }
    });
    input.addEventListener('input', () => {
      activeField = 'dest';
      clearBtn.classList.toggle('hidden', !input.value);
      scheduleRemoteSearch('dest', input.value);
    });
    clearBtn.addEventListener('click', () => {
      cancelPendingSearch();
      input.value = '';
      clearBtn.classList.add('hidden');
      state.selectedDestId = null;
      state.customSelection = null;
      state.routeOptions = [];
      state.routeAnalysis = null;
      clearRouteLayer();
      closeActivePopup();
      renderDestinationMarkers();
      renderAlert();
    });
    if (swapBtn) {
      swapBtn.addEventListener('click', swapOriginAndDestination);
    }
    document.addEventListener('click', (e) => {
      if (!e.target.closest('.search-sheet')) {
        cancelPendingSearch();
        dd.classList.add('hidden');
      }
    });
  }

  // ===== Tab 3: Mis Trámites =====
  function renderTramites() {
    $('countAll').textContent = state.tramites.length;
    $('countAprobada').textContent = state.tramites.filter((t) => t.status === 'aprobada').length;
    $('countRevision').textContent = state.tramites.filter((t) => t.status === 'revision').length;
    $('countRechazada').textContent = state.tramites.filter((t) => t.status === 'rechazada').length;

    document.querySelectorAll('.ftab').forEach((b) => {
      b.classList.toggle('active', b.dataset.filter === state.filter);
    });

    const rows = state.filter === 'all' ? state.tramites : state.tramites.filter((t) => t.status === state.filter);
    $('tramitesList').innerHTML = rows.length
      ? rows.map((t) => `
          <article class="tramite-row">
            <div class="tr-top">
              <span class="tr-addr">${t.address}</span>
              <span class="status-pill sp-${t.status}">${t.statusLabel}</span>
            </div>
            <div class="tr-meta">${t.vehicleCode} · ${t.plate} · ${t.schedule}</div>
            <div class="tr-note">${t.note}</div>
          </article>`).join('')
      : `<div class="tramite-row"><span class="tr-meta">Sin trámites en este estado.</span></div>`;
  }

  // ===== Tab 4: Mi Camión =====
  function renderVehicles() {
    const list = $('vehicleList');
    list.innerHTML = VEHICLES.map((v) => {
      const sel = v.id === state.vehicleId;
      return `
        <button type="button" class="v-row ${sel ? 'selected' : ''}" role="radio" aria-checked="${sel}" data-vid="${v.id}">
          <span class="v-radio" aria-hidden="true"></span>
          <span class="v-body">
            <span class="v-head">
              <span class="v-code">${v.code}</span>
              <span class="v-weight">${v.weightLabel}</span>
            </span>
            <span class="v-desc">${v.category} · ${v.example}</span>
            ${axleSvg(v.diagram)}
          </span>
        </button>`;
    }).join('');

    list.querySelectorAll('.v-row').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.vehicleId = btn.dataset.vid;
        renderVehicles();
        syncVehicleUi();
        closeActivePopup();
        if (getDestination()) computeAndDrawRoute(false);
        else renderAlert();
      });
    });
  }

  // ===== Init =====
  function init() {
    document.querySelectorAll('.nav-btn').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });
    const headerMenu = $('headerMenu');
    const headerMenuBtn = $('headerMenuBtn');
    const setHeaderMenu = (open) => {
      if (!headerMenu || !headerMenuBtn) return;
      headerMenu.classList.toggle('hidden', !open);
      headerMenuBtn.setAttribute('aria-expanded', String(open));
    };
    if (headerMenuBtn) {
      headerMenuBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        setHeaderMenu(headerMenu.classList.contains('hidden'));
      });
    }
    document.querySelectorAll('.hm-item[data-menu-tab]').forEach((item) => {
      item.addEventListener('click', () => {
        setHeaderMenu(false);
        switchTab(item.dataset.menuTab);
      });
    });
    document.addEventListener('click', (e) => {
      if (headerMenu && !headerMenu.classList.contains('hidden') && !e.target.closest('#headerMenu') && !e.target.closest('#headerMenuBtn')) {
        setHeaderMenu(false);
      }
    });

    $('activeVehicleBtn').addEventListener('click', () => {
      setHeaderMenu(false);
      switchTab('camion');
    });

    const legendPop = $('legendPopover');
    const legendBtn = $('legendToggleBtn');
    const setLegend = (open) => {
      legendPop.classList.toggle('hidden', !open);
      legendBtn.setAttribute('aria-expanded', String(open));
    };
    legendBtn.addEventListener('click', () => setLegend(legendPop.classList.contains('hidden')));
    $('legendCloseBtn').addEventListener('click', () => setLegend(false));

    $('simAdvanceBtn').addEventListener('click', simulateNavStep);
    $('exitNavBtn').addEventListener('click', exitNavMode);
    $('recenterNavBtn').addEventListener('click', () => {
      setFollowingTruck(true);
      updateMarkerTransformFast(state.origin.lat, state.origin.lng, state.navHeadingDeg);
      if (map) {
        beginCameraAnimation(950);
        map.flyTo({
          center: [state.origin.lng, state.origin.lat],
          zoom: state.nav3D ? 17.5 : 16,
          bearing: state.nav3D ? state.navHeadingDeg : 0,
          pitch: state.nav3D ? 60 : 0,
          padding: state.nav3D ? NAV_PADDING_3D : NAV_PADDING_2D,
          curve: 1.35,
          duration: 950,
          essential: true
        });
      }
    });
    $('overviewRouteBtn').addEventListener('click', () => {
      const opt = getSelectedRouteOption();
      if (!map || !opt || opt.coordsLngLat.length < 2) return;
      setFollowingTruck(false);
      updateMarkerTransformFast(state.origin.lat, state.origin.lng, state.navHeadingDeg);
      const bounds = new maplibregl.LngLatBounds(opt.coordsLngLat[0], opt.coordsLngLat[0]);
      opt.coordsLngLat.forEach((p) => bounds.extend(p));
      map.fitBounds(bounds, {
        padding: { top: 110, bottom: 130, left: 50, right: 50 },
        pitch: 0,
        bearing: 0,
        duration: 600
      });
    });
    $('toggle3dBtn').addEventListener('click', () => {
      state.nav3D = !state.nav3D;
      apply3DMode();
    });
    $('toggleMarkerBtn').addEventListener('click', () => {
      state.navMarkerStyle = state.navMarkerStyle === 'truck' ? 'arrow' : 'truck';
      syncMarkerStyleUi();
    });
    $('simSpeedBtn').addEventListener('click', () => {
      state.simMultiplier = state.simMultiplier === 1 ? 2 : state.simMultiplier === 2 ? 4 : 1;
      $('simSpeedBtn').textContent = `${state.simMultiplier}x`;
    });
    document.querySelectorAll('.mt-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.navMarkerStyle = btn.dataset.marker;
        syncMarkerStyleUi();
      });
    });

    document.querySelectorAll('.bm-btn').forEach((btn) => {
      btn.addEventListener('click', () => setBasemap(btn.dataset.basemap));
    });

    $('originModeBtn').addEventListener('click', () => {
      state.pickingOrigin = !state.pickingOrigin;
      $('originModeBtn').classList.toggle('active', state.pickingOrigin);
      $('originModeBtn').setAttribute('aria-pressed', String(state.pickingOrigin));
      $('searchResults').classList.add('hidden');
      if (state.pickingOrigin) showToast('Tocá el mapa para fijar tu origen', 0);
      else $('mapToast').classList.add('hidden');
    });

    document.querySelectorAll('.tt-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.timeSlot = btn.dataset.slot;
        document.querySelectorAll('.tt-btn').forEach((b) => {
          const on = b.dataset.slot === state.timeSlot;
          b.classList.toggle('active', on);
          b.setAttribute('aria-pressed', String(on));
        });
        const current = getDestination();
        if (activePopup && current && state.customSelection) {
          openValidationPopup(current, { lat: current.lat, lng: current.lng });
        }
        if (current) computeAndDrawRoute(false);
        else renderAlert();
      });
    });

    $('zoomInBtn').addEventListener('click', () => { if (map) map.zoomIn(); });
    $('zoomOutBtn').addEventListener('click', () => { if (map) map.zoomOut(); });
    $('locateBtn').addEventListener('click', requestLiveGps);

    $('truckPlateInput').addEventListener('input', (e) => {
      state.plate = e.target.value.toUpperCase();
      syncVehicleUi();
    });
    $('tolPlate').addEventListener('input', (e) => {
      state.plate = e.target.value.toUpperCase();
      syncVehicleUi();
    });

    document.querySelectorAll('.ftab').forEach((b) => {
      b.addEventListener('click', () => {
        state.filter = b.dataset.filter;
        renderTramites();
      });
    });

    $('toleranceForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const address = $('tolAddress').value.trim();
      if (!address) {
        $('tolAddress').focus();
        return;
      }
      const plate = ($('tolPlate').value || state.plate).trim().toUpperCase();
      const schedule = $('tolSchedule').value;
      const v = getVehicle();

      state.plate = plate;
      state.tramites.unshift({
        id: `TOL-2026-0${860 + state.tramites.length}`,
        status: 'revision',
        statusLabel: 'En revisión',
        address,
        vehicleCode: v.code,
        plate,
        schedule: `${schedule} h`,
        note: 'Solicitud simulada desde vista previa.'
      });
      state.filter = 'all';
      syncVehicleUi();
      renderTramites();
      $('tolConfirmText').textContent = `Enviada (${v.code} · ${plate}) en "En revisión".`;
      $('tolConfirmation').classList.remove('hidden');
      $('tolAddress').value = '';
    });

    $('goToTramitesBtn').addEventListener('click', () => switchTab('tramites'));

    // Fallback cleanly to minimal SVG only if camion-3d.svg fails to load
    const probeImg = new Image();
    probeImg.onload = () => {
      customTruckImageReady = true;
      if (state.navigating) renderOriginMarker();
    };
    probeImg.onerror = () => {
      customTruckImageReady = false;
      if (state.navigating) renderOriginMarker();
    };
    probeImg.src = CUSTOM_TRUCK_IMAGE;

    buildSpatialIndex();
    syncZonePolygonsFromData();
    initMapLibre();
    setupSearch();
    syncOriginInput();
    renderVehicles();
    syncVehicleUi();
    renderTramites();
    selectDestination(state.selectedDestId, false);

    window.addEventListener('resize', forceMapResize);
  }

  document.addEventListener('DOMContentLoaded', init);
})();
