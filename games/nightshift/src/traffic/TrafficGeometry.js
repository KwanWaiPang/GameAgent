import * as THREE from '../../assets/three.js';
import { mergeGeometries } from '../../assets/three.js';
// Each shipped vehicle has identical wheel assemblies on four or eight
// independent pivots. Keep the original mesh data and material per component.
// Only the non-animated parts are baked into model-space geometry.
export function batchTrafficModel(source) {
    source.updateMatrixWorld(true);
    const result = new THREE.Group();
    const parts = new Map();
    const pivots = source.children.filter(o => o.name.startsWith('Wheel'));
    for (const child of source.children) {
        if (pivots.includes(child)) {
            const pivot = new THREE.Object3D();
            pivot.name = child.name;
            pivot.position.copy(child.position);
            result.add(pivot);
            continue;
        }
        child.traverse(object => {
            if (!(object instanceof THREE.Mesh))
                return;
            const material = object.material;
            if (!parts.has(material))
                parts.set(material, []);
            parts.get(material).push(object.geometry.clone().applyMatrix4(object.matrixWorld));
        });
    }
    for (const [material, geometries] of parts) {
        const body = new THREE.Mesh(mergeGeometries(geometries), material);
        body.receiveShadow = true;
        result.add(body);
    }
    for (const part of pivots[0].children) {
        if (!(part instanceof THREE.Mesh))
            continue;
        const batch = new THREE.InstancedMesh(part.geometry, part.material, pivots.length);
        batch.receiveShadow = true;
        batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        pivots.forEach((pivot, i) => batch.setMatrixAt(i, pivot.matrix));
        batch.computeBoundingSphere();
        result.add(batch);
    }
    return result;
}
export function spinWheels(vehicle, angle) {
    for (let i = 0; i < vehicle.wheels.length; i++) {
        const pivot = vehicle.wheels[i];
        pivot.rotation.x += angle;
        pivot.updateMatrix();
        for (const batch of vehicle.wheelBatches)
            batch.setMatrixAt(i, pivot.matrix);
    }
    for (const batch of vehicle.wheelBatches)
        batch.instanceMatrix.needsUpdate = true;
}
