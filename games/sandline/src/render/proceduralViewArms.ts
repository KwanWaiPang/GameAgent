import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { WeaponKind } from '../game/types';

interface ArmParts {
  side: 'left' | 'right';
  handRoot: THREE.Group;
  forearmPivot: THREE.Group;
  forearmMesh: THREE.Group;
}

const _wristWorld = new THREE.Vector3();
const _shoulderWorld = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _up = new THREE.Vector3(0, 0, 1);

/**
 * First-person procedural tactical forearms, sleeves, cuffs, wrist watch, and
 * armored combat gloves. Drives both hands directly from `weapon.userData.grips`
 * (`gripLeft` and `gripRight`) whenever `cs16-arms-rigged.glb` is unavailable.
 */
export class ProceduralViewArms {
  readonly group = new THREE.Group();
  readonly model = new THREE.Group();
  readonly errors = [0, 0];
  readonly continuation = { seamErrors: [0, 0], terminalNdcMaxY: -1 };

  private readonly arms: ArmParts[];

  constructor(private readonly camera: THREE.Camera, parent: THREE.Object3D) {
    this.group.name = 'procedural-view-arms';
    this.group.add(this.model);
    parent.add(this.group);

    const sleeveMat = new THREE.MeshStandardMaterial({
      color: '#4e5846',
      roughness: 0.86,
      metalness: 0.03,
    });
    const cuffMat = new THREE.MeshStandardMaterial({
      color: '#2e342a',
      roughness: 0.8,
      metalness: 0.06,
    });
    const gloveMat = new THREE.MeshStandardMaterial({
      color: '#212523',
      roughness: 0.72,
      metalness: 0.12,
    });
    const guardMat = new THREE.MeshStandardMaterial({
      color: '#383f3b',
      roughness: 0.48,
      metalness: 0.32,
    });
    const skinMat = new THREE.MeshStandardMaterial({
      color: '#bf9572',
      roughness: 0.78,
      metalness: 0.02,
    });
    const watchDialMat = new THREE.MeshBasicMaterial({ color: '#8de0a6' });

    const buildArm = (side: 'left' | 'right'): ArmParts => {
      const sign = side === 'left' ? 1 : -1;
      const handRoot = new THREE.Group();
      handRoot.name = `procedural-hand:${side}`;

      // In gripSocket space: -Z points from wrist toward fingers, +Y is back of hand, +X is left-thumb / right-pinky
      const wristSkin = new THREE.Mesh(new RoundedBoxGeometry(0.064, 0.052, 0.034, 2, 0.008), skinMat);
      wristSkin.position.set(0, -0.004, 0.012);
      handRoot.add(wristSkin);

      const palm = new THREE.Mesh(new RoundedBoxGeometry(0.078, 0.056, 0.086, 2, 0.012), gloveMat);
      palm.position.set(0, -0.006, -0.042);
      handRoot.add(palm);

      const knucklePlate = new THREE.Mesh(new RoundedBoxGeometry(0.072, 0.016, 0.048, 2, 0.005), guardMat);
      knucklePlate.position.set(0, 0.024, -0.046);
      handRoot.add(knucklePlate);

      // Wrapped fingers
      for (let f = 0; f < 4; f++) {
        const fx = (f - 1.5) * 0.018;
        const finger = new THREE.Mesh(new RoundedBoxGeometry(0.016, 0.042, 0.052, 1, 0.004), gloveMat);
        finger.position.set(fx, -0.016, -0.092);
        finger.rotation.x = 0.55;
        handRoot.add(finger);
      }

      // Opposing thumb
      const thumb = new THREE.Mesh(new RoundedBoxGeometry(0.024, 0.026, 0.056, 1, 0.005), gloveMat);
      thumb.position.set(sign * 0.042, -0.006, -0.048);
      thumb.rotation.y = sign * -0.42;
      thumb.rotation.x = 0.25;
      handRoot.add(thumb);

      // Forearm sleeve stretching from wrist back toward lower camera shoulder
      const forearmPivot = new THREE.Group();
      forearmPivot.name = `procedural-forearm:${side}`;
      const forearmMesh = new THREE.Group();

      const cuff = new THREE.Mesh(new RoundedBoxGeometry(0.086, 0.078, 0.048, 2, 0.012), cuffMat);
      cuff.position.set(0, 0, 0.032);
      forearmMesh.add(cuff);

      if (side === 'left') {
        const strap = new THREE.Mesh(new RoundedBoxGeometry(0.088, 0.08, 0.022, 1, 0.006), gloveMat);
        strap.position.set(0, 0, 0.056);
        const dial = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.008, 0.024), watchDialMat);
        dial.position.set(0.016, 0.041, 0.056);
        forearmMesh.add(strap, dial);
      }

      const sleeve = new THREE.Mesh(new RoundedBoxGeometry(0.096, 0.09, 1.0, 2, 0.02), sleeveMat);
      sleeve.position.set(0, 0, 0.53);
      forearmMesh.add(sleeve);

      forearmPivot.add(forearmMesh);
      this.model.add(handRoot, forearmPivot);

      handRoot.traverse(o => {
        if (o instanceof THREE.Mesh) {
          o.castShadow = true;
          o.receiveShadow = true;
          o.frustumCulled = false;
        }
      });
      forearmPivot.traverse(o => {
        if (o instanceof THREE.Mesh) {
          o.castShadow = true;
          o.receiveShadow = true;
          o.frustumCulled = false;
        }
      });

      return { side, handRoot, forearmPivot, forearmMesh };
    };

    this.arms = [buildArm('left'), buildArm('right')];
  }

  update(weapon: THREE.Group): void {
    const grips = weapon.userData.grips as { left: THREE.Object3D; right: THREE.Object3D } | undefined;
    const rig = weapon.userData.rig as { kind: WeaponKind } | undefined;
    if (!grips?.left || !grips.right) {
      this.group.visible = false;
      return;
    }
    this.group.visible = true;
    weapon.updateWorldMatrix(true, true);
    this.camera.updateMatrixWorld(true);

    for (let i = 0; i < 2; i++) {
      const arm = this.arms[i];
      const socket = i === 0 ? grips.left : grips.right;
      socket.getWorldPosition(_wristWorld);
      socket.getWorldQuaternion(_quat);

      arm.handRoot.position.copy(_wristWorld);
      arm.handRoot.quaternion.copy(_quat);
      if (rig?.kind === 'knife' && i === 1) {
        arm.handRoot.rotateY(0.35);
      }

      // Anchor shoulder below and behind the first-person camera lens
      _shoulderWorld
        .set(i === 0 ? -0.24 : 0.27, -0.36, 0.14)
        .applyMatrix4(this.camera.matrixWorld);

      _dir.subVectors(_shoulderWorld, _wristWorld);
      const len = Math.max(0.18, _dir.length());
      _dir.multiplyScalar(1 / len);

      arm.forearmPivot.position.copy(_wristWorld);
      arm.forearmPivot.quaternion.setFromUnitVectors(_up, _dir);
      arm.forearmMesh.scale.set(1, 1, len);
      this.errors[i] = 0;
    }
  }
}
