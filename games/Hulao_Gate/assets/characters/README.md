# Licensed & Repository-Authored Character Assets / 三国骨骼角色资产

This directory ships four **100% original, MIT-licensed glTF 2.0 `.glb` skinned character models** authored specifically for *Hulao Gate* via [`../../tools/build-characters.py`](../../tools/build-characters.py):

| Kind | File | Character | Details & Weapons | Animations |
|---|---|---|---|---|
| `hero` | `guanyu.glb` | 关羽 · 云长 | 枣红面、美髯、绿锦战袍、黄金山纹吞兽铠、金龙吞口青龙偃月刀 | 13 clips (`Idle`, `Walk`, `Run`, `Attack1`–`3`, `Heavy`, `Skill`, `Parry`, `Dodge`, `Hit`, `Death`, `Thrust`) |
| `boss` | `lubu.glb` | 飞将 · 吕布 | 束发紫金冠、双翎长雉尾、玄铁兽面连环重铠、猩红百花披风、双月牙方天画戟 | 16 clips (above + `Cleave`, `Shockwave`, `Roar`) |
| `soldier` | `soldier.glb` | 西凉军前锋 | 西凉铁胄红缨、赭褐战衣札甲、红缨长矛 | 16 clips |
| `elite` | `elite.glb` | 西凉铁甲精锐 | 玄铁面甲红翎、重装铁札甲、猩红披肩、西凉长柄重戟战斧 | 16 clips |

Each model embeds a 16-tile PBR texture atlas (`baseColorTexture`, `metallicRoughnessTexture`, `normalTexture`) into a **single `SkinnedMesh` primitive** (1 draw call per character) driven by a 26-joint skeleton including secondary motion bones (`Cape1..2`, `AccL1..2` for beard/pheasant plumes, `AccR1..2`) and a `WeaponTip` socket node for real-time 3D weapon glints and blade effects.

## Rebuilding or Customizing Models

```bash
python3 games/Hulao_Gate/tools/build-characters.py
```

## Replacing with External Licensed GLBs

You may also drop any commercial-redistribution-cleared glTF 2.0 `.glb` into this directory and map it in `manifest.json`:

- Required states: `Idle`, `Walk`, and `Attack` (or `Attack1`). Missing required clips gracefully fall back to [`../../warrior-model.js`](../../warrior-model.js).
- Optional states: `Run`, `Attack2`, `Attack3`, `Heavy`, `Skill`, `Parry`, `Dodge`, `Hit`, `Death`, `Thrust`, `Cleave`, `Shockwave`, `Roar`.
- Scaling: set `"scale": 1.0, "preserveOrigin": true` for 1:1 metre-authored rigs, or `"height": 2.3` to normalize humanoid stature automatically.
- Memory safety: `SkeletonUtils.clone` shares cached GPU geometry, textures, and materials across all active clones; `detach()` disposes only individual clone skeletons. Never use unauthorized rips from commercial *Dynasty Warriors* or other proprietary games.
