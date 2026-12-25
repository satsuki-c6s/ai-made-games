import * as THREE from 'three';

export class Atoll {
    constructor(scene, engine, COLORS) {
        this.scene = scene;
        this.engine = engine;
        this.COLORS = COLORS;
        this.atollRadius = 40;
        this.group = new THREE.Group();
        this.scene.add(this.group);
        this.init();
    }

    init() {
        const shape = new THREE.Shape();
        const innerRadius = this.atollRadius - 4;
        const outerRadius = this.atollRadius + 3;
        const points = 128;
        for (let i = 0; i <= points; i++) {
            const angle = (i / points) * Math.PI * 2;
            const noise = Math.sin(angle * 5) * 0.5 + Math.sin(angle * 13) * 0.2 + Math.sin(angle * 27) * 0.1;
            const r = outerRadius + noise;
            const x = Math.cos(angle) * r;
            const z = Math.sin(angle) * r;
            if (i === 0) shape.moveTo(x, z);
            else shape.lineTo(x, z);
        }
        const holePath = new THREE.Path();
        for (let i = 0; i <= points; i++) {
            const angle = (i / points) * Math.PI * 2;
            const noise = Math.sin(angle * 5) * 0.5 + Math.sin(angle * 13) * 0.2 + Math.sin(angle * 27) * 0.1;
            const r = innerRadius + noise;
            const x = Math.cos(angle) * r;
            const z = Math.sin(angle) * r;
            if (i === 0) holePath.moveTo(x, z);
            else holePath.lineTo(x, z);
        }
        holePath.closePath();
        shape.holes.push(holePath);
        const extrudeSettings = { depth: 0.8, bevelEnabled: true, bevelThickness: 0.4, bevelSize: 0.4 };
        const baseGeo = new THREE.ExtrudeGeometry(shape, extrudeSettings);
        const baseMat = new THREE.MeshStandardMaterial({ color: this.COLORS.ATOLL, roughness: 0.9 });
        this.base = new THREE.Mesh(baseGeo, baseMat);
        this.base.rotation.x = -Math.PI / 2;
        this.base.position.y = -0.4;
        this.group.add(this.base);
        this.createInstancedMeshes();
        this.createLighthouse();
    }

    createInstancedMeshes() {
        const rockGeo = new THREE.DodecahedronGeometry(0.5, 0);
        const rockMat = new THREE.MeshStandardMaterial({ color: 0x555555, roughness: 1.0 });
        this.rocks = new THREE.InstancedMesh(rockGeo, rockMat, 40);
        this.group.add(this.rocks);
        const trunkGeo = new THREE.CylinderGeometry(0.15, 0.25, 2, 6);
        const trunkMat = new THREE.MeshStandardMaterial({ color: this.COLORS.WOOD });
        this.palmTrunks = new THREE.InstancedMesh(trunkGeo, trunkMat, 25);
        this.group.add(this.palmTrunks);
        const leafGeo = new THREE.ConeGeometry(0.8, 1.5, 8);
        const leafMat = new THREE.MeshStandardMaterial({ color: 0x2e7d32 });
        this.palmLeaves = new THREE.InstancedMesh(leafGeo, leafMat, 25);
        this.group.add(this.palmLeaves);
        const hutBaseGeo = new THREE.BoxGeometry(1, 1, 1);
        const hutBaseMat = new THREE.MeshStandardMaterial({ color: this.COLORS.WOOD });
        this.hutBases = new THREE.InstancedMesh(hutBaseGeo, hutBaseMat, 5);
        this.group.add(this.hutBases);
        const hutRoofGeo = new THREE.ConeGeometry(0.9, 1, 4);
        const hutRoofMat = new THREE.MeshStandardMaterial({ color: 0x3e2723 });
        this.hutRoofs = new THREE.InstancedMesh(hutRoofGeo, hutRoofMat, 5);
        this.group.add(this.hutRoofs);
        const pierGeo = new THREE.BoxGeometry(0.4, 0.15, 2.5);
        const pierMat = new THREE.MeshStandardMaterial({ color: this.COLORS.WOOD });
        this.piers = new THREE.InstancedMesh(pierGeo, pierMat, 8);
        this.group.add(this.piers);
        this.populate();
    }

    populate() {
        const dummy = new THREE.Object3D();
        let rockCount = 0, palmCount = 0, hutCount = 0, pierCount = 0;
        for (let i = 0; i < 150; i++) {
            const angle = Math.random() * Math.PI * 2;
            const r = this.atollRadius - 4 + Math.random() * 7;
            const x = Math.cos(angle) * r;
            const z = Math.sin(angle) * r;
            const type = Math.random();
            if (type < 0.25 && rockCount < 40) {
                dummy.position.set(x, 0.3, z);
                dummy.scale.setScalar(0.5 + Math.random() * 1.5);
                dummy.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
                dummy.updateMatrix();
                this.rocks.setMatrixAt(rockCount++, dummy.matrix);
            } else if (type < 0.55 && palmCount < 25) {
                dummy.position.set(x, 1, z);
                dummy.rotation.y = Math.random() * Math.PI;
                dummy.updateMatrix();
                this.palmTrunks.setMatrixAt(palmCount, dummy.matrix);
                dummy.position.set(x, 2, z);
                dummy.rotation.y = dummy.rotation.y;
                dummy.updateMatrix();
                this.palmLeaves.setMatrixAt(palmCount, dummy.matrix);
                palmCount++;
            } else if (type < 0.7 && hutCount < 5) {
                dummy.position.set(x, 0.5, z);
                dummy.rotation.y = Math.random() * Math.PI;
                dummy.updateMatrix();
                this.hutBases.setMatrixAt(hutCount, dummy.matrix);
                dummy.position.set(x, 1, z);
                dummy.rotation.y = dummy.rotation.y;
                dummy.updateMatrix();
                this.hutRoofs.setMatrixAt(hutCount, dummy.matrix);
                hutCount++;
            } else if (type < 0.75 && pierCount < 8) {
                dummy.position.set(x, 0.05, z);
                const angleToCenter = Math.atan2(x, z);
                dummy.rotation.y = angleToCenter + Math.PI/2;
                dummy.updateMatrix();
                this.piers.setMatrixAt(pierCount++, dummy.matrix);
            }
        }
        this.rocks.count = rockCount;
        this.palmTrunks.count = palmCount;
        this.palmLeaves.count = palmCount;
        this.hutBases.count = hutCount;
        this.hutRoofs.count = hutCount;
        this.piers.count = pierCount;
        this.rocks.instanceMatrix.needsUpdate = true;
        this.palmTrunks.instanceMatrix.needsUpdate = true;
        this.palmLeaves.instanceMatrix.needsUpdate = true;
        this.hutBases.instanceMatrix.needsUpdate = true;
        this.hutRoofs.instanceMatrix.needsUpdate = true;
        this.piers.instanceMatrix.needsUpdate = true;
    }

    createLighthouse() {
        this.lighthouse = new THREE.Group();
        const towerGeo = new THREE.CylinderGeometry(0.6, 1, 7, 8);
        const towerMat = new THREE.MeshStandardMaterial({ color: 0xeeeeee, roughness: 0.5 });
        const tower = new THREE.Mesh(towerGeo, towerMat);
        tower.position.y = 3.5;
        this.lighthouse.add(tower);
        const lanternRoomGeo = new THREE.CylinderGeometry(0.7, 0.7, 1.5, 8);
        const lanternRoomMat = new THREE.MeshStandardMaterial({ color: 0x333333 });
        const lanternRoom = new THREE.Mesh(lanternRoomGeo, lanternRoomMat);
        lanternRoom.position.y = 7.25;
        this.lighthouse.add(lanternRoom);
        this.lightSphere = new THREE.Mesh(new THREE.SphereGeometry(0.6, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffcc33 }));
        this.lightSphere.position.y = 7.25;
        this.lighthouse.add(this.lightSphere);
        this.lhLight = new THREE.PointLight(0xffcc33, 0, 60);
        this.lhLight.position.y = 7.25;
        this.lighthouse.add(this.lhLight);
        const angle = 0.5;
        const r = 55;
        this.lighthouse.position.set(Math.cos(angle) * r, 0, Math.sin(angle) * r);
        this.group.add(this.lighthouse);
    }

    update(state) {
        this.lhLight.intensity = (state.phase === 'victory') ? 200 : 0;
    }
}
