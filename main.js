// ==UserScript==
// @name         GeoFS Snow & Deicing Truck
// @namespace    geofs-deicing
// @version      1.9.0
// @description  Advanced snow + deicing truck (safe snow, no white lines)
// @author       Grok
// @match        *://www.geo-fs.com/*
// @match        *://*.geo-fs.com/*
// @match        *://geo-fs.com/*
// @grant        none
// @run-at       document-end
// ==/UserScript==

(function () {
    'use strict';

    console.log('%c[Deicing Addon] Script loaded...', 'color: #00bfff; font-weight: bold');

    // ============================================================
    //  CONFIG
    // ============================================================
    const DEICE_TRUCK_MODEL_URL = "https://cdn.jsdelivr.net/gh/GlazedKimpab/GeoFS-Snow@main/ice_optimized.glb";

    let TRUCK_SCALE = 0.55;
    const APPROACH_DISTANCE = 70;
    const FINAL_DISTANCE = 11;
    const SPEED = 7;
    let DEICE_DURATION = 22;

    let snowIntensity = 30;
    let windStrength = 30;

    let truckEntity = null;
    let sprayParticles = [];
    let isDeicing = false;
    let animInterval = null;
    let panelVisible = false;

    // ---------- Create UI ----------
    function createUI() {
        const oldBtn = document.getElementById('geofs-deice-toggle');
        const oldPanel = document.getElementById('deice-panel');
        if (oldBtn) oldBtn.remove();
        if (oldPanel) oldPanel.remove();

        // Button
        const toggleBtn = document.createElement('button');
        toggleBtn.id = 'geofs-deice-toggle';
        toggleBtn.innerHTML = '❄ SNOW / DEICE';
        toggleBtn.style.cssText = `
            position: fixed !important;
            top: 15px !important;
            right: 15px !important;
            z-index: 999999 !important;
            padding: 12px 18px !important;
            background: linear-gradient(135deg, #0077ff, #00c3ff) !important;
            color: white !important;
            border: 2px solid white !important;
            border-radius: 10px !important;
            font-weight: bold !important;
            font-size: 15px !important;
            cursor: pointer !important;
            box-shadow: 0 4px 15px rgba(0,0,0,0.6) !important;
            font-family: Arial, sans-serif !important;
        `;
        document.body.appendChild(toggleBtn);

        // Panel
        const panel = document.createElement('div');
        panel.id = 'deice-panel';
        panel.style.cssText = `
            position: fixed !important;
            top: 70px !important;
            right: 15px !important;
            width: 300px !important;
            background: rgba(10, 20, 35, 0.95) !important;
            border: 2px solid #00aaff !important;
            border-radius: 12px !important;
            padding: 0 !important;
            z-index: 999998 !important;
            color: white !important;
            font-family: Arial, sans-serif !important;
            box-shadow: 0 8px 30px rgba(0,0,0,0.7) !important;
            display: none;
            backdrop-filter: blur(10px);
            user-select: none;
        `;

        panel.innerHTML = `
            <div id="deice-drag-handle" style="
                background: linear-gradient(135deg, #0077ff, #00c3ff);
                padding: 12px 16px;
                border-radius: 10px 10px 0 0;
                cursor: move;
                font-weight: bold;
                font-size: 15px;
                display: flex;
                justify-content: space-between;
                align-items: center;
            ">
                <span>❄ Snow & Deicing Control</span>
                <span style="cursor: pointer; font-size: 20px;" id="deice-close-btn">×</span>
            </div>

            <div style="padding: 16px;">
                <div style="margin-bottom: 14px;">
                    <label style="font-size: 13px;">Snow Intensity: <span id="snow-val">30</span></label>
                    <input type="range" id="snow-slider" min="0" max="35" value="30" style="width: 100%; margin-top: 5px;">
                </div>

                <div style="margin-bottom: 14px;">
                    <label style="font-size: 13px;">Wind Strength: <span id="wind-val">30</span></label>
                    <input type="range" id="wind-slider" min="0" max="100" value="30" style="width: 100%; margin-top: 5px;">
                </div>

                <div style="margin-bottom: 16px;">
                    <label style="font-size: 13px;">Truck Size: <span id="scale-val">0.55</span></label>
                    <input type="range" id="scale-slider" min="0.3" max="1.2" step="0.05" value="0.55" style="width: 100%; margin-top: 5px;">
                </div>

                <button id="spawn-truck-btn" style="
                    width: 100%;
                    padding: 11px;
                    background: linear-gradient(135deg, #00b4db, #0083b0);
                    border: none;
                    border-radius: 7px;
                    color: white;
                    font-weight: bold;
                    cursor: pointer;
                    margin-bottom: 8px;
                    font-size: 14px;
                ">🚛 Spawn Deicing Truck</button>

                <button id="stop-truck-btn" style="
                    width: 100%;
                    padding: 10px;
                    background: #c0392b;
                    border: none;
                    border-radius: 7px;
                    color: white;
                    font-weight: bold;
                    cursor: pointer;
                    margin-bottom: 8px;
                ">⏹ Stop / Remove Truck</button>

                <button id="apply-weather-btn" style="
                    width: 100%;
                    padding: 10px;
                    background: #1a3a5c;
                    border: 1px solid #00aaff;
                    border-radius: 7px;
                    color: white;
                    font-weight: bold;
                    cursor: pointer;
                ">☁ Apply Snow + Wind</button>
            </div>
        `;

        document.body.appendChild(panel);

        toggleBtn.onclick = () => {
            panelVisible = !panelVisible;
            panel.style.display = panelVisible ? 'block' : 'none';
        };

        document.getElementById('deice-close-btn').onclick = () => {
            panelVisible = false;
            panel.style.display = 'none';
        };

        makeDraggable(panel, document.getElementById('deice-drag-handle'));

        document.getElementById('snow-slider').oninput = (e) => {
            snowIntensity = parseInt(e.target.value);
            document.getElementById('snow-val').textContent = snowIntensity;
        };
        document.getElementById('wind-slider').oninput = (e) => {
            windStrength = parseInt(e.target.value);
            document.getElementById('wind-val').textContent = windStrength;
        };
        document.getElementById('scale-slider').oninput = (e) => {
            TRUCK_SCALE = parseFloat(e.target.value);
            document.getElementById('scale-val').textContent = TRUCK_SCALE.toFixed(2);
        };

        document.getElementById('spawn-truck-btn').onclick = startDeicingSequence;
        document.getElementById('stop-truck-btn').onclick = stopDeicing;
        document.getElementById('apply-weather-btn').onclick = () => enableSnow(snowIntensity, windStrength);

        console.log('%c[Deicing Addon] UI created successfully!', 'color: lime; font-weight: bold');
    }

    function makeDraggable(element, handle) {
        let isDragging = false;
        let startX, startY, initialX, initialY;

        handle.addEventListener('mousedown', (e) => {
            isDragging = true;
            startX = e.clientX;
            startY = e.clientY;
            const rect = element.getBoundingClientRect();
            initialX = rect.left;
            initialY = rect.top;
            document.body.style.userSelect = 'none';
        });

        document.addEventListener('mousemove', (e) => {
            if (!isDragging) return;
            element.style.left = (initialX + e.clientX - startX) + 'px';
            element.style.top = (initialY + e.clientY - startY) + 'px';
            element.style.right = 'auto';
            element.style.bottom = 'auto';
        });

        document.addEventListener('mouseup', () => {
            isDragging = false;
            document.body.style.userSelect = '';
        });
    }

    // ---------- SAFE SNOW (no white lines) ----------
    function enableSnow(intensity = 30, wind = 30) {
        try {
            const safeIntensity = Math.min(intensity, 35);

            if (typeof weather !== 'undefined') {
                weather.definition = weather.definition || {};
                weather.definition.precipitationType = 'snow';
                weather.definition.precipitationAmount = safeIntensity;
                weather.definition.cloudCover = Math.min(85, 35 + safeIntensity);
                weather.definition.cloudBase = 800;
                weather.definition.cloudTop = 2800;
                weather.definition.fogDensity = safeIntensity / 700;

                if (weather.definition.windSpeed !== undefined) {
                    weather.definition.windSpeed = wind * 0.4;
                }

                if (geofs.preferences && geofs.preferences.weather) {
                    geofs.preferences.weather.manual = true;
                    geofs.preferences.weather.season = 3;
                }

                if (geofs.fx && geofs.fx.precipitation) {
                    if (typeof geofs.fx.precipitation.destroy === 'function') {
                        geofs.fx.precipitation.destroy();
                    }
                    if (safeIntensity >= 10) {
                        geofs.fx.precipitation.create('snow', safeIntensity);
                    }
                }

                if (typeof weather.update === 'function') {
                    weather.update();
                }
            }

            if (geofs.api && geofs.api.setImageryColorModifier) {
                geofs.api.setImageryColorModifier('snow', {
                    brightness: 1.45 + (safeIntensity / 100) * 0.5,
                    contrast: 1.2,
                    saturation: 0.3
                });
            }

            addWingSnow();
            console.log(`[Deicing] Safe snow applied - Intensity: ${safeIntensity}`);
        } catch (e) {
            console.warn('[Deicing] Weather error:', e);
        }
    }

    // ---------- Wing snow ----------
    function addWingSnow() {
        clearWingSnow();
        window._wingSnowParticles = [];

        for (let side of [-1, 1]) {
            for (let i = 0; i < 14; i++) {
                const offset = offsetFromAircraft(-1 + Math.random() * 11, side * (5.5 + Math.random() * 8), 0.4 + Math.random() * 0.6);
                const p = geofs.api.viewer.entities.add({
                    position: Cesium.Cartesian3.fromDegrees(offset[1], offset[0], offset[2]),
                    point: {
                        pixelSize: 2.2 + Math.random() * 3,
                        color: Cesium.Color.WHITE.withAlpha(0.8)
                    }
                });
                window._wingSnowParticles.push(p);
            }
        }

        if (window._wingSnowInterval) clearInterval(window._wingSnowInterval);
        window._wingSnowInterval = setInterval(() => {
            if (!window._wingSnowParticles || !geofs.aircraft?.instance) return;
            let idx = 0;
            for (let side of [-1, 1]) {
                for (let i = 0; i < 14; i++) {
                    const offset = offsetFromAircraft(-1 + (i % 5) * 2.3, side * (5.5 + Math.floor(i / 5) * 3.2), 0.45);
                    if (window._wingSnowParticles[idx]) {
                        window._wingSnowParticles[idx].position = Cesium.Cartesian3.fromDegrees(offset[1], offset[0], offset[2]);
                    }
                    idx++;
                }
            }
        }, 120);
    }

    function clearWingSnow() {
        if (window._wingSnowInterval) {
            clearInterval(window._wingSnowInterval);
            window._wingSnowInterval = null;
        }
        if (window._wingSnowParticles) {
            window._wingSnowParticles.forEach(p => {
                try { geofs.api.viewer.entities.remove(p); } catch(e){}
            });
            window._wingSnowParticles = [];
        }
    }

    // ---------- Helpers ----------
    function getAircraftLla() {
        return geofs.aircraft.instance.llaLocation.slice();
    }
    function getAircraftHeading() {
        return geofs.aircraft.instance.htr[0];
    }

    function offsetFromAircraft(forward, right, up = 0) {
        const lla = getAircraftLla();
        const hdg = getAircraftHeading() * Math.PI / 180;
        const mLat = 1 / 111320;
        const mLon = 1 / (111320 * Math.cos(lla[0] * Math.PI / 180));

        const dLat = (forward * Math.cos(hdg) - right * Math.sin(hdg)) * mLat;
        const dLon = (forward * Math.sin(hdg) + right * Math.cos(hdg)) * mLon;

        return [lla[0] + dLat, lla[1] + dLon, 0.15 + up];
    }

    // ---------- Truck ----------
    function spawnTruck(startLla, headingDeg) {
        if (truckEntity) {
            try { geofs.api.viewer.entities.remove(truckEntity); } catch(e){}
            truckEntity = null;
        }

        const position = Cesium.Cartesian3.fromDegrees(startLla[1], startLla[0], 0.2);
        const hpr = new Cesium.HeadingPitchRoll(Cesium.Math.toRadians(headingDeg), 0, 0);
        const orientation = Cesium.Transforms.headingPitchRollQuaternion(position, hpr);

        truckEntity = geofs.api.viewer.entities.add({
            name: 'Deicing Truck',
            position: position,
            orientation: orientation,
            model: {
                uri: DEICE_TRUCK_MODEL_URL,
                scale: TRUCK_SCALE,
                minimumPixelSize: 24,
                maximumScale: 200,
                heightReference: Cesium.HeightReference.CLAMP_TO_GROUND,
                runAnimations: false
            }
        });

        setTimeout(() => {
            if (truckEntity?.position) {
                try {
                    const currentPos = Cesium.Cartographic.fromCartesian(truckEntity.position.getValue(Cesium.JulianDate.now()));
                    if (currentPos) {
                        truckEntity.position = Cesium.Cartesian3.fromRadians(currentPos.longitude, currentPos.latitude, 0.15);
                    }
                } catch (e) {}
            }
        }, 900);

        console.log('[Deicing] Truck spawned');
    }

    function moveTruckTo(targetLla, headingDeg) {
        if (!truckEntity) return;
        const position = Cesium.Cartesian3.fromDegrees(targetLla[1], targetLla[0], 0.2);
        const hpr = new Cesium.HeadingPitchRoll(Cesium.Math.toRadians(headingDeg), 0, 0);
        truckEntity.position = position;
        truckEntity.orientation = Cesium.Transforms.headingPitchRollQuaternion(position, hpr);
    }

    // ---------- Spray ----------
    function createSpray(wingSide) {
        for (let i = 0; i < 10; i++) {
            const offset = offsetFromAircraft(1 + Math.random() * 7, wingSide * (6 + Math.random() * 5), 1.2 + Math.random() * 2);
            const p = geofs.api.viewer.entities.add({
                position: Cesium.Cartesian3.fromDegrees(offset[1], offset[0], offset[2]),
                point: {
                    pixelSize: 3 + Math.random() * 4,
                    color: Cesium.Color.fromCssColorString('#aaddff').withAlpha(0.7)
                }
            });
            sprayParticles.push(p);
        }
    }

    function clearSpray() {
        sprayParticles.forEach(p => {
            try { geofs.api.viewer.entities.remove(p); } catch(e){}
        });
        sprayParticles = [];
    }

    // ---------- Sequence ----------
    function startDeicingSequence() {
        if (isDeicing) return;
        if (!geofs.aircraft?.instance) {
            alert('Aircraft not ready yet. Wait a few seconds.');
            return;
        }

        isDeicing = true;
        enableSnow(snowIntensity, windStrength);

        const hdg = getAircraftHeading();
        const startPos = offsetFromAircraft(-APPROACH_DISTANCE, 22, 0);
        spawnTruck(startPos, hdg + 12);

        let phase = 0;
        let progress = 0;
        const dt = 0.05;

        animInterval = setInterval(() => {
            if (!isDeicing) return;
            progress += SPEED * dt;

            if (phase === 0) {
                const t = Math.min(1, progress / (APPROACH_DISTANCE - FINAL_DISTANCE));
                const curDist = APPROACH_DISTANCE - t * (APPROACH_DISTANCE - FINAL_DISTANCE);
                const pos = offsetFromAircraft(-curDist, 16 - t * 5, 0);
                moveTruckTo(pos, hdg + 8 - t * 8);
                if (t >= 1) { phase = 1; progress = 0; }
            }
            else if (phase === 1) {
                const t = Math.min(1, progress / 14);
                const pos = offsetFromAircraft(-FINAL_DISTANCE + t * 7, 11 - t * 3, 0);
                moveTruckTo(pos, hdg - 4);
                if (t >= 1) {
                    phase = 2;
                    progress = 0;
                    createSpray(-1);
                }
            }
            else if (phase === 2) {
                if (progress > DEICE_DURATION / 2 && sprayParticles.length < 18) {
                    createSpray(1);
                }
                moveTruckTo(offsetFromAircraft(-3, 8, 0), hdg - 6);

                if (progress > DEICE_DURATION) {
                    phase = 3;
                    progress = 0;
                    clearSpray();
                    clearWingSnow();
                }
            }
            else if (phase === 3) {
                const t = Math.min(1, progress / 35);
                const pos = offsetFromAircraft(-FINAL_DISTANCE - t * 45, 14 + t * 18, 0);
                moveTruckTo(pos, hdg + 18);
                if (t >= 1) stopDeicing();
            }
        }, 50);
    }

    function stopDeicing() {
        isDeicing = false;
        if (animInterval) {
            clearInterval(animInterval);
            animInterval = null;
        }
        clearSpray();
        clearWingSnow();
        if (truckEntity) {
            try { geofs.api.viewer.entities.remove(truckEntity); } catch(e){}
            truckEntity = null;
        }
        console.log('[Deicing] Stopped');
    }

    // ---------- Init ----------
    function init() {
        let attempts = 0;
        const check = setInterval(() => {
            attempts++;
            if (typeof geofs !== 'undefined' && geofs.api?.viewer && typeof Cesium !== 'undefined') {
                clearInterval(check);
                createUI();
                console.log('%c[Deicing Addon] Ready!', 'color: lime; font-weight: bold; font-size: 14px');
            } else if (attempts > 40) {
                clearInterval(check);
                console.error('[Deicing Addon] Failed to initialize - geofs not found');
                createUI();
            }
        }, 500);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
