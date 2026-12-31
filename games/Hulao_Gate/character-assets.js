/**
 * Licensed / repository-authored GLB character pipeline.
 * Skinned clones own independent AnimationMixers and Skeleton instances, while
 * GPU geometries, PBR textures, and shared materials belong to the cached source template.
 */
const aliases = {
  idle: ['idle', 'stand', 'breath', 'rest'],
  walk: ['walk', 'walking', 'locomotion'],
  run: ['run', 'running', 'sprint', 'jog'],
  attack: ['attack', 'attack1', 'attack01', 'slash', 'swing', 'melee'],
  attack1: ['attack1', 'attack01', 'combo1', 'slash1'],
  attack2: ['attack2', 'attack02', 'combo2', 'slash2'],
  attack3: ['attack3', 'attack03', 'combo3', 'finisher'],
  heavy: ['heavy', 'power', 'strong', 'slam', 'charge'],
  skill: ['skill', 'special', 'musou', 'ultimate', 'spin'],
  parry: ['parry', 'block', 'guard', 'deflect'],
  dodge: ['dodge', 'roll', 'evade', 'dash'],
  hit: ['hit', 'hurt', 'stagger', 'impact'],
  death: ['death', 'die', 'fall', 'collapse'],
  thrust: ['thrust', 'stab', 'lunge', 'pierce'],
  cleave: ['cleave', 'sweep', 'wide'],
  shockwave: ['shockwave', 'quake', 'stomp', 'leap'],
  roar: ['roar', 'taunt', 'enrage', 'awaken'],
};

const oneShot = new Set([
  'attack', 'attack1', 'attack2', 'attack3',
  'heavy', 'skill', 'parry', 'dodge', 'hit', 'death',
  'thrust', 'cleave', 'shockwave', 'roar',
]);

const normalize = (v) => String(v ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

export function matchAnimationClips(animations, overrides = {}) {
  const clips = {};
  if (!Array.isArray(animations) || !animations.length) return clips;
  for (const [state, names] of Object.entries(aliases)) {
    const wanted = overrides[state] ? [overrides[state], ...names] : names;
    const match = wanted.map((name) => {
      const key = normalize(name);
      return animations.find((clip) => normalize(clip.name) === key)
        || animations.find((clip) => normalize(clip.name).includes(key));
    }).find(Boolean);
    if (match) clips[state] = match;
  }
  return clips;
}

export function resolveFallbackState(actions, state) {
  if (!actions) return null;
  if (actions[state]) return actions[state];
  if (state === 'run') return actions.walk || actions.idle || null;
  if (state === 'attack1' || state === 'attack2' || state === 'thrust' || state === 'cleave') {
    return actions.attack1 || actions.attack || actions.idle || null;
  }
  if (state === 'attack3') return actions.attack3 || actions.heavy || actions.attack || null;
  if (state === 'shockwave') return actions.shockwave || actions.heavy || actions.skill || actions.attack || null;
  if (state === 'parry') return actions.parry || actions.idle || null;
  if (state === 'roar') return actions.roar || actions.skill || actions.idle || null;
  if (oneShot.has(state)) return actions.attack || actions.idle || null;
  return actions.idle || null;
}

function buildVariantMaterials(THREE, gltfScene, kind) {
  const flashMap = new Map();
  const enragedMap = new Map();
  const parryMap = new Map();
  const extraMaterials = [];
  gltfScene.traverse((node) => {
    if (!node.isMesh || !node.material || flashMap.has(node.material)) return;
    const base = node.material;
    if (typeof base.clone === 'function') {
      const flash = base.clone();
      if (flash.emissive?.setHex) {
        flash.emissive.setHex(kind === 'hero' ? 0x993822 : 0xffe0b2);
        flash.emissiveIntensity = 0.85;
      }
      flashMap.set(base, flash);
      extraMaterials.push(flash);

      if (kind === 'boss' || kind === 'elite') {
        const enraged = base.clone();
        if (enraged.emissive?.setHex) {
          enraged.emissive.setHex(kind === 'boss' ? 0x6e1408 : 0x38120c);
          enraged.emissiveIntensity = kind === 'boss' ? 0.55 : 0.3;
        }
        enragedMap.set(base, enraged);
        extraMaterials.push(enraged);
      }

      if (kind === 'hero') {
        const parry = base.clone();
        if (parry.emissive?.setHex) {
          parry.emissive.setHex(0x88b878);
          parry.emissiveIntensity = 0.62;
        }
        parryMap.set(base, parry);
        extraMaterials.push(parry);
      }
    }
  });
  return { flashMap, enragedMap, parryMap, extraMaterials };
}

export function createCharacterAssets(THREE, { low = false, castShadows = !low } = {}) {
  const pending = new Map();
  const live = new Map();
  const templates = new Map();
  const definitions = new Map();
  let shadowEnabled = Boolean(castShadows);
  let ready = false;
  let loading = null;

  async function prepare() {
    if (loading) return loading;
    loading = (async () => {
      let manifest;
      try {
        const response = await fetch(new URL('./assets/characters/manifest.json', import.meta.url));
        if (!response.ok) throw Error('Character manifest HTTP ' + response.status);
        manifest = await response.json();
      } catch (error) {
        console.warn('Hulao: character manifest missing; using procedural warriors.', error);
        manifest = { characters: {} };
      }
      for (const [kind, config] of Object.entries(manifest.characters || {})) {
        if (!['hero', 'boss', 'soldier', 'elite'].includes(kind) || !config?.file) continue;
        const file = String(config.file);
        if (!/^\.\/assets\/characters\/[a-zA-Z0-9_./-]+\.glb$/.test(file) || file.includes('..')) {
          console.warn('Hulao: unsafe or unsupported GLB path:', kind);
          continue;
        }
        definitions.set(kind, config);
      }
      if (definitions.size) {
        const [{ GLTFLoader }, { clone }] = await Promise.all([
          import('three/addons/loaders/GLTFLoader.js'),
          import('three/addons/utils/SkeletonUtils.js'),
        ]);
        const loader = new GLTFLoader();
        await Promise.all(Array.from(definitions, async ([kind, config]) => {
          try {
            const gltf = await loader.loadAsync(new URL(config.file, import.meta.url).href);
            const clips = matchAnimationClips(gltf.animations, config.clips || {});
            if (!clips.idle || !clips.walk || !(clips.attack || clips.attack1)) {
              console.warn('Hulao: GLB needs Idle, Walk and Attack:', kind);
              return;
            }
            if (!clips.attack && clips.attack1) clips.attack = clips.attack1;
            const variants = buildVariantMaterials(THREE, gltf.scene, kind);
            templates.set(kind, { gltf, clips, clone, config, ...variants });
          } catch (error) {
            console.warn('Hulao: GLB unavailable; keeping procedural warrior:', kind, error);
          }
        }));
      }
      ready = true;
      for (const [root, kind] of pending) mount(root, kind);
      return { loaded: templates.size, configured: definitions.size };
    })().catch((error) => {
      ready = true;
      console.warn('Hulao: GLB fallback:', error);
      return { loaded: 0, configured: definitions.size };
    });
    return loading;
  }

  function mount(root, kind) {
    if (!ready || !pending.has(root) || !root.parent || live.has(root)) return;
    const template = templates.get(kind) || (kind === 'elite' ? templates.get('soldier') : null);
    if (!template) return;
    const { gltf, clips, clone, config } = template;
    const figure = clone(gltf.scene);
    figure.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(figure);
    const size = bounds.getSize(new THREE.Vector3());
    if (!Number.isFinite(size.y) || size.y < 0.1) return;

    let scale = 1;
    if (Number.isFinite(Number(config.scale)) && Number(config.scale) > 0) {
      scale = THREE.MathUtils.clamp(Number(config.scale), 0.1, 10);
    } else {
      const headNode = figure.getObjectByName('Head') || figure.getObjectByName('mixamorigHead');
      let stature = size.y;
      if (headNode) {
        const headPos = new THREE.Vector3();
        headNode.getWorldPosition(headPos);
        const estimated = (headPos.y - bounds.min.y) + 0.34;
        if (estimated > 0.5) stature = estimated;
      }
      scale = THREE.MathUtils.clamp(Number(config.height) || 2.25, 1.5, 3.4) / stature;
    }

    figure.scale.multiplyScalar(scale);
    const minY = Number.isFinite(bounds.min.y) ? bounds.min.y : 0;
    if (config.preserveOrigin) {
      figure.position.set(0, -minY * scale, 0);
    } else {
      const hips = figure.getObjectByName('Hips') || figure.getObjectByName('Root');
      if (hips) {
        const hipPos = new THREE.Vector3();
        hips.getWorldPosition(hipPos);
        figure.position.set(-hipPos.x * scale, -minY * scale, -hipPos.z * scale);
      } else {
        figure.position.set(
          -(bounds.min.x + bounds.max.x) * 0.5 * scale,
          -minY * scale,
          -(bounds.min.z + bounds.max.z) * 0.5 * scale,
        );
      }
    }
    figure.rotation.y = Number(config.facingOffset) || 0;

    const meshes = [];
    const castThis = shadowEnabled && (kind === 'hero' || kind === 'boss' || !low);
    figure.traverse((node) => {
      if (!node.isMesh) return;
      node.castShadow = castThis;
      node.receiveShadow = shadowEnabled && (kind === 'hero' || kind === 'boss');
      if (node.isSkinnedMesh) node.frustumCulled = false;
      meshes.push({ mesh: node, baseMaterial: node.material });
    });

    const weaponTip = figure.getObjectByName('WeaponTip') || null;
    const weaponBase = figure.getObjectByName('Weapon') || figure.getObjectByName('HandR') || null;

    root.add(figure);
    if (root.userData.rig) root.userData.rig.visible = false;
    root.userData.hasSkinnedFigure = true;

    const mixer = new THREE.AnimationMixer(figure);
    const actions = Object.fromEntries(
      Object.entries(clips).map(([state, clip]) => [state, mixer.clipAction(clip)]),
    );
    live.set(root, {
      kind,
      template,
      figure,
      meshes,
      weaponTip,
      weaponBase,
      mixer,
      actions,
      playing: null,
      serial: null,
      state: null,
      visualKey: 'base',
    });
  }

  function attach(root, kind) {
    root.userData.motion = { state: 'idle', token: 0, duration: 0 };
    root.userData.visualState = { hitFlash: 0, enraged: false, parryGlow: false };
    pending.set(root, kind);
    if (ready && root.parent) mount(root, kind);
  }

  function setState(root, state, token = 0, duration = 0) {
    if (root?.userData) root.userData.motion = { state, token, duration };
  }

  function setVisualState(root, visual) {
    if (root?.userData) root.userData.visualState = visual;
  }

  function setShadows(enabled) {
    shadowEnabled = Boolean(enabled);
    for (const [, instance] of live) {
      const castThis = shadowEnabled && (instance.kind === 'hero' || instance.kind === 'boss' || !low);
      for (const { mesh } of instance.meshes) {
        mesh.castShadow = castThis;
        mesh.receiveShadow = shadowEnabled && (instance.kind === 'hero' || instance.kind === 'boss');
      }
    }
  }

  function getWeaponSocket(root, outTip, outBase = null) {
    const instance = live.get(root);
    if (instance?.weaponTip) {
      instance.figure.updateWorldMatrix(true, true);
      instance.weaponTip.getWorldPosition(outTip);
      if (outBase && instance.weaponBase) instance.weaponBase.getWorldPosition(outBase);
      return true;
    }
    if (root?.userData?.weaponTip) {
      root.updateWorldMatrix(true, true);
      root.userData.weaponTip.getWorldPosition(outTip);
      if (outBase && root.userData.weapon) root.userData.weapon.getWorldPosition(outBase);
      return true;
    }
    return false;
  }

  function applyVisualMaterial(instance, visual) {
    const want = visual?.hitFlash > 0.03
      ? 'flash'
      : visual?.parryGlow
        ? 'parry'
        : visual?.enraged
          ? 'enraged'
          : 'base';
    if (instance.visualKey === want) return;
    instance.visualKey = want;
    const { flashMap, enragedMap, parryMap } = instance.template;
    for (const entry of instance.meshes) {
      if (want === 'flash' && flashMap.has(entry.baseMaterial)) {
        entry.mesh.material = flashMap.get(entry.baseMaterial);
      } else if (want === 'parry' && parryMap.has(entry.baseMaterial)) {
        entry.mesh.material = parryMap.get(entry.baseMaterial);
      } else if (want === 'enraged' && enragedMap.has(entry.baseMaterial)) {
        entry.mesh.material = enragedMap.get(entry.baseMaterial);
      } else {
        entry.mesh.material = entry.baseMaterial;
      }
    }
  }

  function update(dt) {
    for (const [root, kind] of pending) {
      if (!live.has(root) && root.parent && ready) mount(root, kind);
    }
    for (const [root, instance] of live) {
      if (!root.parent) continue;
      applyVisualMaterial(instance, root.userData.visualState);
      const req = root.userData.motion || { state: 'idle', token: 0, duration: 0 };
      const state = req.state;
      const target = resolveFallbackState(instance.actions, state);
      if (!target) continue;
      const isOneShot = oneShot.has(state);
      const changed = instance.playing !== target
        || instance.state !== state
        || (isOneShot && instance.serial !== req.token);
      if (changed) {
        const previous = instance.playing;
        const blend = isOneShot ? 0.08 : 0.14;
        if (previous && previous !== target) previous.fadeOut(blend);
        target.reset();
        target.enabled = true;
        target.setEffectiveWeight(1);
        target.setLoop(isOneShot ? THREE.LoopOnce : THREE.LoopRepeat, isOneShot ? 1 : Infinity);
        target.clampWhenFinished = isOneShot;
        const clipLength = target.getClip().duration;
        const duration = req.duration > 0 ? req.duration : clipLength;
        target.setEffectiveTimeScale(duration > 0 ? clipLength / duration : 1);
        if (state === 'run' && !instance.actions.run) target.setEffectiveTimeScale(1.45);
        if (previous && previous !== target) target.fadeIn(blend);
        target.play();
        instance.playing = target;
        instance.state = state;
        instance.serial = req.token;
      }
      instance.mixer.update(dt);
    }
  }

  function detach(root) {
    pending.delete(root);
    const instance = live.get(root);
    if (!instance) return;
    for (const entry of instance.meshes) entry.mesh.material = entry.baseMaterial;
    instance.mixer.stopAllAction();
    instance.mixer.uncacheRoot(instance.figure);
    instance.figure.traverse((node) => {
      if (node.isSkinnedMesh) node.skeleton?.dispose();
    });
    root.remove(instance.figure);
    if (root.userData.rig) root.userData.rig.visible = true;
    root.userData.hasSkinnedFigure = false;
    live.delete(root);
  }

  function dispose() {
    for (const root of Array.from(live.keys())) detach(root);
    pending.clear();
    for (const tpl of templates.values()) {
      for (const m of tpl.extraMaterials || []) m.dispose?.();
      tpl.gltf.scene.traverse((node) => {
        if (!node.isMesh) return;
        node.geometry?.dispose?.();
        const mats = Array.isArray(node.material) ? node.material : [node.material];
        for (const mat of mats) {
          if (!mat) continue;
          mat.map?.dispose?.();
          mat.normalMap?.dispose?.();
          mat.metalnessMap?.dispose?.();
          mat.roughnessMap?.dispose?.();
          mat.dispose?.();
        }
      });
    }
    templates.clear();
  }

  function getStats() {
    return {
      ready,
      configured: definitions.size,
      loaded: templates.size,
      activeInstances: live.size,
      kinds: Array.from(templates.keys()),
    };
  }

  return {
    prepare,
    attach,
    setState,
    setVisualState,
    setShadows,
    getWeaponSocket,
    update,
    detach,
    dispose,
    getStats,
  };
}
