import * as THREE from '../../assets/three.js';
import { AssetLoader } from './AssetLoader.js';
import { InputManager } from './InputManager.js';
import { QualityManager } from './QualityManager.js';
import { WetRoadReflector } from '../rendering/WetRoadReflector.js';
import { createWetAsphaltMaterial } from '../rendering/WetAsphaltMaterial.js';
import { PostProcessPipeline } from '../rendering/PostProcessPipeline.js';
import { HighwayManager } from '../world/HighwayManager.js';
import { PhysicsWorld } from '../physics/PhysicsWorld.js';
import { PlayerVehicle } from '../vehicles/PlayerVehicle.js';
import { CinematicCamera } from '../camera/CinematicCamera.js';
import { spinWheels } from '../traffic/TrafficGeometry.js';
import { TrafficManager } from '../traffic/TrafficManager.js';
import { RainAndSpraySystem } from '../vfx/RainAndSpraySystem.js';
import { ExplosionSystem } from '../vfx/ExplosionSystem.js';
import { CinematicEventsDirector } from '../gameplay/CinematicEvents.js';
import { ScoreManager } from '../gameplay/ScoreManager.js';
import { AudioEngine } from '../audio/AudioEngine.js';
import { UIManager } from '../ui/UIManager.js';
export class NightshiftGame {
    state = 'LOADING';
    canvas;
    renderer;
    scene = new THREE.Scene();
    quality = new QualityManager();
    input = new InputManager();
    score = new ScoreManager();
    audio = new AudioEngine();
    physics = new PhysicsWorld();
    ui;
    assets;
    reflector;
    asphaltUniforms;
    postProcess;
    highway;
    player;
    camController;
    traffic;
    rainAndSpray;
    explosions;
    eventsDirector;
    moonDirLight;
    skyDome;
    reflectionSkipObjects = [];
    clockTime = 0;
    lastRafMs = 0;
    redraw = true;
    crashSlowMoTimer = 0;
    crashReason = 'CHASSIS TOTALED // MIDNIGHT EXPRESSWAY';
    wasInTunnel = false;
    wreck = null;
    tunnelMix = 0;
    storm = 1;
    fog = new THREE.FogExp2(0x0b1422, 0.0044);
    // Live HUD telemetry
    latestMetrics = {
        fps: 60,
        avgMs: 16.6,
        drawCalls: 0,
    };
    constructor(canvas) {
        this.canvas = canvas;
        this.renderer = new THREE.WebGLRenderer({
            canvas,
            antialias: false, // Handled cleanly via MSAA HalfFloat RenderTarget in PostProcessPipeline!
            powerPreference: 'high-performance',
            stencil: false,
            depth: true,
        });
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;
        this.renderer.toneMapping = THREE.NoToneMapping;
        this.renderer.info.autoReset = false;
        this.renderer.shadowMap.enabled = this.quality.spec.enableShadows;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        this.ui = new UIManager(this.quality, {
            onStartPlay: () => this.startNewRun(),
            onResume: () => this.resumeGame(),
            onRestart: () => this.startNewRun(),
            onReturnToMenu: () => this.enterMainMenu(),
            onTogglePause: () => this.togglePause(),
            onQualitySelected: (preset) => {
                this.quality.setPreset(preset);
                this.applyQualitySettings();
            },
            onDrsToggled: (enabled) => {
                this.quality.dynamicResolutionEnabled = enabled;
                this.quality.drsScale = 1.0;
                this.quality.clearHistory();
                this.quality.saveToStorage();
                this.applyQualitySettings();
            },
            onVolumeChanged: (vol) => {
                this.quality.masterVolume = vol;
                this.quality.saveToStorage();
                this.audio.setMasterVolume(vol);
            },
            onTelemetryToggled: (visible) => {
                this.quality.showTelemetry = visible;
                this.quality.saveToStorage();
            },
            onUiSound: (primary) => this.audio.playUiClick(primary),
        });
        this.audio.setMasterVolume(this.quality.masterVolume);
        window.addEventListener('resize', this.onResize);
        document.addEventListener('visibilitychange', () => {
            if (document.hidden && this.state === 'PLAYING')
                this.togglePause();
            this.lastRafMs = performance.now();
            this.quality.clearHistory();
        });
    }
    async boot() {
        this.ui.setLoadingProgress(4, 'Initializing Rapier3D WASM Physics...');
        await this.physics.init();
        this.assets = await AssetLoader.loadAll(this.renderer, this.quality.spec.anisotropy, (pct, msg) => this.ui.setLoadingProgress(pct, msg));
        this.ui.setLoadingProgress(96, 'Compiling Wet Asphalt & Volumetric Fire Shaders...');
        this.setupSceneAndLighting();
        this.onResize();
        // Warm-compile shaders once so first gameplay frame has zero shader-compile stutter!
        await this.renderer.compileAsync(this.scene, this.camController.camera);
        // Warm the common one- and two-blast light variants before the first
        // traffic incident. compile() submits work without drawing these lights.
        const warmLights = [new THREE.PointLight(), new THREE.PointLight()];
        for (const light of warmLights) {
            this.scene.add(light);
            this.renderer.compile(this.scene, this.camController.camera);
        }
        this.scene.remove(...warmLights);
        this.enterMainMenu();
        this.lastRafMs = performance.now();
        requestAnimationFrame(this.frameLoop);
    }
    setupSceneAndLighting() {
        // Grounded rainy midnight storm fog & environment lighting
        const fogColor = new THREE.Color(0x060a11);
        this.scene.background = fogColor;
        this.scene.fog = this.fog;
        this.scene.environment = this.assets.envMap;
        this.scene.environmentIntensity = 0.88;
        // Storm sky dome blending horizon city haze into overcast rainclouds
        const skyGeo = new THREE.SphereGeometry(580, 28, 16);
        const skyMat = new THREE.ShaderMaterial({
            side: THREE.BackSide,
            depthWrite: false,
            uniforms: {
                tEnv: { value: this.assets.skyEquirect },
            },
            vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
            fragmentShader: /* glsl */ `
        uniform sampler2D tEnv;
        varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          vec2 uv = vec2(atan(d.z, d.x) * 0.1591549 + 0.5, asin(clamp(d.y, -1.0, 1.0)) * 0.3183098 + 0.5);
          vec3 hdr = texture2D(tEnv, uv).rgb * 0.1;
          // Blend into stormy slate-indigo zenith & warm distant urban horizon glow
          vec3 zenith = vec3(0.008, 0.014, 0.026);
          vec3 horizon = vec3(0.025, 0.038, 0.065);
          float h = clamp(d.y * 2.4, 0.0, 1.0);
          vec3 sky = mix(horizon, zenith, pow(h, 0.65)) + hdr * (1.0 - h * 0.65);
          gl_FragColor = vec4(sky, 1.0);
        }
      `,
        });
        this.skyDome = new THREE.Mesh(skyGeo, skyMat);
        this.skyDome.frustumCulled = false;
        this.scene.add(this.skyDome);
        // Cold overcast night skylight vs warm asphalt bounce
        const hemi = new THREE.HemisphereLight(0x3a567a, 0x1a1410, 0.85);
        this.scene.add(hemi);
        // Soft overhead storm/street directional light casting crisp grounded vehicle shadows
        this.moonDirLight = new THREE.DirectionalLight(0x8fb2dc, 1.35);
        this.moonDirLight.position.set(14, 34, 18);
        this.moonDirLight.castShadow = this.quality.spec.enableShadows;
        this.moonDirLight.shadow.mapSize.set(this.quality.spec.shadowMapSize, this.quality.spec.shadowMapSize);
        this.moonDirLight.shadow.camera.near = 4;
        this.moonDirLight.shadow.camera.far = 95;
        const d = 22;
        this.moonDirLight.shadow.camera.left = -d;
        this.moonDirLight.shadow.camera.right = d;
        this.moonDirLight.shadow.camera.top = d;
        this.moonDirLight.shadow.camera.bottom = -d;
        this.moonDirLight.shadow.bias = -0.0005;
        this.scene.add(this.moonDirLight);
        this.scene.add(this.moonDirLight.target);
        const { width, height } = this.getInternalResolution();
        this.reflector = new WetRoadReflector(width, height, this.quality.spec.planarReflectionScale);
        this.reflector.enabled = this.quality.spec.enablePlanarReflection;
        const wetRoad = createWetAsphaltMaterial(this.assets.asphaltDiff, this.assets.asphaltNor, this.assets.asphaltArm, this.reflector.renderTarget.texture, this.reflector.textureMatrix);
        this.asphaltUniforms = wetRoad.uniforms;
        this.asphaltUniforms.uReflectionStrength.value = this.quality.spec.enablePlanarReflection ? 1.0 : 0.0;
        this.highway = new HighwayManager(this.assets, wetRoad.material, this.asphaltUniforms);
        this.scene.add(this.highway.root);
        this.player = new PlayerVehicle(this.assets.playerCarGltf, this.assets.envMap);
        this.scene.add(this.player.root);
        this.traffic = new TrafficManager(this.assets);
        this.scene.add(this.traffic.root);
        this.rainAndSpray = new RainAndSpraySystem(this.quality.spec.rainCount, this.quality.spec.sprayMaxParticles);
        this.scene.add(this.rainAndSpray.root);
        this.explosions = new ExplosionSystem();
        this.scene.add(this.explosions.root);
        this.eventsDirector = new CinematicEventsDirector();
        this.scene.add(this.eventsDirector.root);
        this.camController = new CinematicCamera(window.innerWidth / Math.max(1, window.innerHeight));
        this.postProcess = new PostProcessPipeline(width, height, this.quality.spec);
        // Skip road meshes and rain/spray particles during planar reflection pass (faster + artifact-free)
        this.reflectionSkipObjects = [...this.highway.roadMeshes, this.rainAndSpray.root];
    }
    getInternalResolution() {
        const spec = this.quality.spec;
        const rawDpr = Math.min(window.devicePixelRatio || 1, spec.pixelRatioCap) * this.quality.drsScale;
        const width = Math.max(64, Math.floor(window.innerWidth * rawDpr));
        const height = Math.max(64, Math.floor(window.innerHeight * rawDpr));
        return { width, height, dpr: rawDpr };
    }
    applyQualitySettings() {
        const spec = this.quality.spec;
        const { width, height, dpr } = this.getInternalResolution();
        this.redraw = true;
        this.renderer.setDrawingBufferSize(window.innerWidth, window.innerHeight, dpr);
        const shadow = this.moonDirLight.shadow;
        if (!spec.enableShadows || shadow.mapSize.x !== spec.shadowMapSize) {
            shadow.dispose();
            shadow.map = null;
            shadow.mapSize.setScalar(spec.shadowMapSize);
        }
        for (const map of [this.assets.concreteArm, this.assets.concreteDiff, this.assets.concreteNor,
            this.assets.asphaltDiff, this.assets.asphaltNor, this.assets.asphaltArm]) {
            if (map.anisotropy !== spec.anisotropy) {
                map.anisotropy = spec.anisotropy;
                map.needsUpdate = true;
            }
        }
        this.renderer.shadowMap.enabled = spec.enableShadows;
        this.moonDirLight.castShadow = spec.enableShadows;
        this.reflector.enabled = spec.enablePlanarReflection;
        this.reflector.setSize(width, height, spec.planarReflectionScale);
        this.asphaltUniforms.uReflectionMap.value = this.reflector.renderTarget.texture;
        this.asphaltUniforms.uReflectionStrength.value = spec.enablePlanarReflection ? 1.0 : 0.0;
        this.rainAndSpray.setQualityCounts(spec.rainCount, spec.sprayMaxParticles);
        this.postProcess.applyQuality(spec, width, height);
    }
    onResize = () => {
        if (!this.camController || !this.postProcess)
            return;
        this.camController.setAspect(window.innerWidth / Math.max(1, window.innerHeight));
        this.applyQualitySettings();
    };
    enterMainMenu() {
        this.state = 'MENU';
        this.audio.setPaused(false);
        this.resetWorldEntities();
        this.player.reset();
        // Park supercar slightly angled under warm streetlamp on wet puddle for iconic opening shot!
        this.moonDirLight.position.set(14, 34, 18);
        this.moonDirLight.target.position.set(0, 0, -6);
        this.player.position.set(1.4, 0, -6.0);
        this.player.velocity.set(0, 0, 0);
        this.player.heading = 0.14;
        this.player.speedKmh = 0;
        this.player.speedMps = 0;
        this.player.root.position.copy(this.player.position);
        this.player.root.rotation.y = this.player.heading;
        for (let i = 0; i < 7; i++) {
            this.traffic.spawnSpecificVehicle(['SEDAN', 'SUV', 'TRUCK'][i % 3], i % 2, 36 - i * 38, 26);
        }
        this.ui.showMainMenu(this.score.bestScore);
    }
    startNewRun() {
        this.audio.unlock();
        this.audio.setPaused(false);
        this.resetWorldEntities();
        this.score.reset();
        this.player.reset();
        this.traffic.populateInitialTraffic(this.player.position.z);
        this.camController.snapBehindPlayer(this.player);
        this.ui.setCameraLabel(this.camController.modeLabel);
        this.ui.showGameplayHUD();
        this.ui.showEventBanner('SECTOR 09 // EXPRESSWAY', 'SURVIVE THE MIDNIGHT', 2.4);
        this.state = 'PLAYING';
    }
    resetWorldEntities() {
        if (this.wreck)
            this.physics.removeBody(this.wreck);
        this.wreck = null;
        this.rainAndSpray.reset();
        this.tunnelMix = 0;
        this.traffic.reset(this.physics);
        this.highway.reset();
        this.explosions.reset();
        this.eventsDirector.reset();
        this.wasInTunnel = false;
    }
    togglePause() {
        if (this.state === 'PLAYING') {
            this.state = 'PAUSED';
            this.audio.setPaused(true);
            this.ui.setPaused(true);
        }
        else if (this.state === 'PAUSED') {
            this.resumeGame();
        }
    }
    resumeGame() {
        if (this.state !== 'PAUSED')
            return;
        this.state = 'PLAYING';
        this.audio.setPaused(false);
        this.ui.setPaused(false);
    }
    triggerFatalCrashSequence(reason) {
        if (this.state === 'CRASHING' || this.state === 'GAMEOVER')
            return;
        this.state = 'CRASHING';
        this.crashReason = reason;
        this.crashSlowMoTimer = 1.65;
        this.player.isWrecked = true;
        this.ui.showEventBanner('IMPACT DETECTED', 'CHASSIS FAILURE', 1.65);
        const p = this.player;
        const side = Math.sign(p.velocity.x) || 1;
        this.wreck = this.physics.createDynamicCrashBody(p.position.x, 0.66, p.position.z, { x: p.halfWidth, y: 0.61, z: p.halfLength }, { x: p.velocity.x * 0.4, y: 3.8, z: p.velocity.z * 0.72 }, { x: -0.8, y: side * 1.25, z: -side * 6.8 }, 1540);
        this.wreck.setRotation(p.root.quaternion, true);
        // Spawn front-end impact fireball slightly ahead of the hood so slow-mo frames show the car, debris & flames!
        const sinH = Math.sin(this.player.heading);
        const cosH = Math.cos(this.player.heading);
        const blastPos = new THREE.Vector3(this.player.position.x - sinH * 3.6, 0.85, this.player.position.z - cosH * 3.6);
        this.explosions.triggerExplosion(blastPos, 0.96, this.rainAndSpray, this.player.position, (tr) => this.camController.addTrauma(tr));
        this.audio.playExplosion(3.6, 1.15);
    }
    finishGameOver() {
        this.state = 'GAMEOVER';
        const result = this.score.finalizeRun();
        this.ui.showGameOver({
            finalScore: result.finalScore,
            bestScore: result.bestScore,
            isNewRecord: result.isNewRecord,
            distanceKm: this.score.distanceKm,
            topSpeedKmh: this.score.topSpeedKmh,
            nearMisses: this.score.nearMisses,
            reason: this.crashReason,
            bestStreak: this.score.bestStreak,
            driftPoints: this.score.driftPoints,
        });
    }
    frameLoop = (nowMs) => {
        requestAnimationFrame(this.frameLoop);
        const elapsed = Math.max(0.0005, (nowMs - this.lastRafMs) / 1000);
        const rawDt = Math.min(0.15, elapsed);
        this.lastRafMs = nowMs;
        // Handle global edge-triggered keys
        if (this.input.consumePauseToggle() && !this.ui.closeDialog()) {
            if (this.state === 'PLAYING' || this.state === 'PAUSED') {
                this.togglePause();
            }
        }
        if (this.input.consumeRestart() && this.state === 'PAUSED' && !this.ui.dialogOpen)
            this.startNewRun();
        if (this.input.consumeConfirm() && !this.ui.dialogOpen) {
            if (this.state === 'MENU') {
                this.audio.playUiClick(true);
                this.startNewRun();
            }
            else if (this.state === 'GAMEOVER') {
                this.audio.playUiClick(true);
                this.startNewRun();
            }
        }
        if (this.input.consumeCameraToggle() && this.state === 'PLAYING') {
            this.camController.cycleMode();
            this.ui.setCameraLabel(this.camController.modeLabel);
            this.audio.playUiClick();
        }
        // Record true frame duration & Dynamic Resolution Scaling
        if (this.state === 'PAUSED' || this.state === 'GAMEOVER') {
            if (this.redraw)
                this.renderFrame();
            return;
        }
        const perf = this.quality.recordFrame(elapsed);
        this.latestMetrics.fps = perf.fps;
        this.latestMetrics.avgMs = perf.avgMs;
        if (perf.drsChanged) {
            this.applyQualitySettings();
        }
        // Keep vehicle, AI, Rapier and scoring on the same clock on slow GPUs.
        // Substeps also limit tunnelling after a long frame.
        const count = Math.ceil(rawDt * 60 - 1e-6);
        for (let i = 0; i < count; i++) {
            const simDt = rawDt / count * (this.state === 'CRASHING' ? 0.34 : 1.0);
            this.clockTime += simDt;
            this.stepSimulation(simDt, rawDt / count);
            if (this.wreck && this.crashSlowMoTimer <= 0)
                break;
        }
        this.renderFrame();
    };
    stepSimulation(dt, realDt) {
        // Local squalls travel along the expressway. Wetness, spray, haze,
        // sound and lens droplets share a continuous field across origin shifts.
        this.ui.updateBanner(realDt);
        const worldZ = this.player.position.z + this.asphaltUniforms.uWorldZOffset.value;
        const wave = Math.sin(worldZ * 0.012 + this.clockTime * 0.46)
            + 0.55 * Math.sin(worldZ * 0.023 - this.clockTime * 0.25);
        this.storm = 0.89 + 0.52 * THREE.MathUtils.smoothstep(wave, -0.95, 1.35);
        this.asphaltUniforms.uStorm.value = this.storm;
        this.rainAndSpray.setStorm(this.storm, this.asphaltUniforms.uWorldZOffset.value);
        this.fog.density = 0.00425 + (this.storm - 1) * 0.0023;
        this.scene.environmentIntensity = 0.85 - this.tunnelMix * 0.32;
        this.moonDirLight.intensity = 1.35 - this.tunnelMix * 0.85;
        if (this.state === 'MENU') {
            // Live animated rain, wet puddle ripples & passing background highway traffic on Main Menu!
            this.highway.update(this.player.position.z, this.clockTime);
            for (const v of this.traffic.vehicles) {
                if (!v.active)
                    continue;
                // Keep menu traffic moving in left lanes (-5.7, -1.9) away from parked showcase car at +1.4
                v.pos.z -= 26.0 * dt;
                if (v.pos.z < this.player.position.z - 220)
                    v.pos.z += 266;
                v.group.position.copy(v.pos);
                spinWheels(v, 26.0 / v.wheelRadius * dt);
            }
            this.camController.updateMenuShowcase(dt, this.clockTime, this.player);
            this.rainAndSpray.update(dt, this.clockTime, this.camController.camera, this.player.position, this.player.heading, 0, false, false, this.highway.getTunnelBounds(), this.explosions.latestBlastLight);
            this.explosions.update(dt, this.clockTime, this.camController.camera);
            this.audio.updateContinuous({
                activeGameplay: false,
                rpm: 950,
                gear: 1,
                throttle: 0,
                speedKmh: 0,
                slipRatio: 0,
                isBraking: false,
                isNitro: false,
                inTunnel: false,
            });
            return;
        }
        // Floating-Origin Rebase every 2,000m so float32 stays ultra-precise forever
        if (Math.abs(this.player.position.z) > 2000) {
            const shiftZ = -Math.sign(this.player.position.z) * 2000;
            if (this.wreck) {
                const t = this.wreck.translation();
                this.wreck.setTranslation({ x: t.x, y: t.y, z: t.z + shiftZ }, true);
            }
            this.player.applyRebase(shiftZ);
            this.highway.applyOriginRebase(shiftZ);
            this.traffic.applyRebase(shiftZ, this.physics);
            this.rainAndSpray.applyRebase(shiftZ);
            this.explosions.applyRebase(shiftZ);
            this.eventsDirector.applyRebase(shiftZ);
            this.camController.applyRebase(shiftZ);
        }
        const vehicleInput = this.state === 'PLAYING'
            ? this.input.getVehicleInput()
            : { throttle: 0, brake: 0.6, steer: 0, handbrake: false, nitro: false };
        // 1. Update Player Vehicle Simcade Physics
        this.player.update(dt, this.clockTime, vehicleInput, (contactPos, intensity) => {
            this.rainAndSpray.emitSparks(contactPos, Math.round(14 * intensity), this.player.velocity.z, 8.5);
            this.camController.addTrauma(intensity * 0.28);
            this.audio.playImpact(intensity * 0.55);
            this.score.onCollisionPenalty();
            if (this.player.isWrecked) {
                this.triggerFatalCrashSequence('BARRIER IMPACT // CHASSIS FAILURE');
            }
        });
        // Update shadow-casting directional light around player
        this.moonDirLight.position.set(this.player.position.x + 12, 32, this.player.position.z + 16);
        this.moonDirLight.target.position.copy(this.player.position);
        // 2. Step Rapier3D Rigid Body World & Endless Highway
        this.physics.step(dt);
        if (this.wreck) {
            const r = this.wreck.rotation(), c = this.wreck.translation(), v = this.wreck.linvel();
            const root = this.player.root;
            root.quaternion.set(r.x, r.y, r.z, r.w);
            this.explosions.wreck.set(c.x, c.y, c.z, 1);
            this.player.position.set(c.x, Math.max(0, c.y - 0.61), c.z);
            this.player.velocity.set(v.x, v.y, v.z);
            root.position.set(0, -0.61, 0).applyQuaternion(root.quaternion);
            root.position.x += c.x;
            root.position.y += c.y;
            root.position.z += c.z;
        }
        this.highway.update(this.player.position.z, this.clockTime);
        const inTunnel = this.highway.isInsideTunnel(this.player.position.z);
        if (inTunnel && !this.wasInTunnel && this.state === 'PLAYING') {
            this.ui.pushCallout('ENTERING HARBOR TUNNEL');
        }
        this.wasInTunnel = inTunnel;
        const cameraInside = this.highway.isInsideTunnel(this.camController.camera.position.z);
        this.tunnelMix = THREE.MathUtils.damp(this.tunnelMix, +cameraInside, 4.5, dt);
        // 3. Update Traffic AI, Collisions & Near Misses
        const trafficEvents = this.traffic.update(dt, this.clockTime, this.score.difficulty, this.player, this.physics, this.rainAndSpray, this.explosions, inTunnel, (tr) => this.camController.addTrauma(tr));
        for (const nm of trafficEvents.nearMisses) {
            const res = this.score.registerNearMiss(nm.closingSpeedKmh, nm.clearance);
            this.player.nitroCharge = Math.min(100, this.player.nitroCharge + 14 + Math.min(10, 2 * (this.score.streak - 1)));
            this.audio.playNearMissWhoosh();
            this.ui.pushCallout(`NEAR MISS #${this.score.streak} +${res.points} (x${res.multiplier.toFixed(1)})`);
        }
        for (const ex of trafficEvents.explosionTriggered) {
            this.audio.playExplosion(this.player.position.distanceTo(ex.pos), ex.scale);
        }
        if (trafficEvents.playerImpact) {
            const imp = trafficEvents.playerImpact;
            this.score.onCollisionPenalty();
            this.camController.addTrauma(Math.min(0.85, imp.severity * 0.7));
            this.audio.playImpact(imp.severity);
            if (imp.fatal || this.player.isWrecked) {
                this.triggerFatalCrashSequence(imp.otherKind === 'TANKER'
                    ? 'HAZARD TANKER DETONATION // TOTAL LOSS'
                    : 'HIGH-SPEED TRAFFIC COLLISION');
            }
            else {
                this.ui.pushCallout('COLLISION — MULTIPLIER RESET');
            }
        }
        // 4. Update Real-Time Cinematic Events (Event A & Event B)
        if (this.state === 'PLAYING') {
            const health = this.player.integrity;
            const tunnel = this.highway.getTunnelBounds();
            this.eventsDirector.update(dt, this.clockTime, this.player, this.traffic, this.physics, this.explosions, this.rainAndSpray, {
                onBanner: (kicker, title, dur) => this.ui.showEventBanner(kicker, title, dur),
                onBonusAwarded: (label, rawPts) => {
                    const pts = this.score.registerBonus(rawPts);
                    this.ui.pushCallout(`${label} +${pts}`);
                    this.audio.playNearMissWhoosh();
                },
                onExplosionAudio: (dist, scale) => this.audio.playExplosion(dist, scale),
                onLightningAudio: () => this.audio.playLightningCrack(),
                onTrauma: (amt) => this.camController.addTrauma(amt),
            }, this.score.difficulty, this.player.position.z < tunnel.x || this.player.position.z - 330 > tunnel.y);
            if (this.player.integrity < health) {
                this.score.onCollisionPenalty();
                if (this.player.isWrecked)
                    this.triggerFatalCrashSequence('GANTRY IMPACT // CHASSIS FAILURE');
            }
            if (this.player.integrity === health && !trafficEvents.playerImpact && !this.player.isWrecked) {
                const pts = this.score.updateDrift(dt, this.player.speedKmh, this.player.slipRatio, this.player.heading, vehicleInput.handbrake);
                if (pts) {
                    this.player.nitroCharge = Math.min(100, this.player.nitroCharge + 4);
                    this.ui.pushCallout(`DRIFT ${this.score.driftTime.toFixed(1)}s +${pts}`);
                }
            }
        }
        // 5. Score, Camera, Rain/Spray, Explosions, Audio & HUD
        this.score.update(dt, -this.player.velocity.z, this.player.speedKmh, this.player.isNitroActive, this.player.isWrecked);
        this.camController.updateGameplay(dt, this.clockTime, this.player);
        this.rainAndSpray.update(dt, this.clockTime, this.camController.camera, this.player.position, this.player.heading, this.player.speedMps, this.player.isBraking, inTunnel, this.highway.getTunnelBounds(), this.explosions.latestBlastLight);
        this.explosions.update(dt, this.clockTime, this.camController.camera);
        this.audio.updateContinuous({
            activeGameplay: this.state === 'PLAYING',
            rpm: this.player.rpm,
            gear: this.player.gear,
            throttle: vehicleInput.throttle,
            speedKmh: this.player.speedKmh,
            slipRatio: this.player.slipRatio,
            isBraking: this.player.isBraking,
            isNitro: this.player.isNitroActive,
            storm: this.storm,
            inTunnel,
        });
        if (this.state === 'CRASHING') {
            this.crashSlowMoTimer -= realDt;
            if (this.crashSlowMoTimer <= 0) {
                this.finishGameOver();
            }
        }
        if (this.state === 'PLAYING' || this.state === 'CRASHING') {
            this.ui.updateHUD({
                score: this.score.score,
                distanceKm: this.score.distanceKm,
                nearMisses: this.score.nearMisses,
                combo: this.score.comboMultiplier,
                comboBar: this.score.comboTimer,
                integrity: this.player.integrity,
                speedKmh: this.player.speedKmh,
                gear: this.player.gear,
                rpm: this.player.rpm,
                nitroCharge: this.player.nitroCharge,
                isNitroActive: this.player.isNitroActive,
                boostLocked: this.player.boostLocked,
                fps: this.latestMetrics.fps,
                avgMs: this.latestMetrics.avgMs,
                drawCalls: this.latestMetrics.drawCalls,
            });
        }
    }
    renderFrame() {
        this.redraw = false;
        this.renderer.info.reset();
        const cam = this.camController.camera;
        this.skyDome.position.copy(cam.position);
        // 1. Planar Wet Road Reflection Pass (skips road & rain particles)
        this.reflector.render(this.renderer, this.scene, cam, this.reflectionSkipObjects);
        // 2. Main MSAA HDR Scene + Bloom + Peripheral Lens Rain + Filmic ToneMapping
        this.postProcess.render(this.renderer, this.scene, cam, {
            time: this.clockTime,
            speedKmh: this.player.speedKmh,
            nitroFactor: this.player.boostBlend,
            tunnelMix: this.tunnelMix,
            stormExposure: this.storm * (1 - this.tunnelMix * 0.9),
            flashPulse: this.explosions.flashPulse,
            spec: this.quality.spec,
        });
        this.latestMetrics.drawCalls = this.renderer.info.render.calls;
    }
}
