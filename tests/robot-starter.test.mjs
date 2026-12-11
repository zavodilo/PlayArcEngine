// Robot Quest — the Definition of Done starter, played headlessly on the REAL semantic code.
//
// The starter is the game the specification asks for: a robot fights drones, picks a weapon
// up, clears the room, opens the door and reaches the exit — with quests, inventory,
// progression and saves. This test plays it (no browser, no WebGL) and then converts it from
// 2D to Full 3D, proving the DoD claim: the presentation changes, the game does not.
//
// The starter's own Game.js is loaded and instantiated, so the systems under test are the
// shipped gameplay code, not a re-implementation.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { bootPipeline, scanAssets, PIPELINE, ROOT } from '../tools/headless.mjs';

const STARTER = 'scaffold/starters/robot/js/';

function robotQuest() {
    const scripts = [
        ...bootPipelineScripts(),
        'js/UI.js',
        STARTER + 'Game.js'
    ];
    const k = bootPipeline({
        quiet: true,
        files: scanAssets(ROOT),
        scripts,
        // the HUD's fps read is the only agent-API dependency of the starter's present phase
        globals: { Kit: { fps: () => 60, state: () => undefined, onFrame: () => {}, offFrame: () => false, time: () => 0, dt: () => 0, _state: new Map(), _frames: new Map(), _run() {} } }
    });
    k.PlayArcRuntime.start({ query: '?variant=2d' });
    const Game = k.get('Game');
    k.game = new Game({ location: null, camera: null, runtime: k.PlayArcRuntime });
    return k;
}

// PIPELINE with the starter's spec in place of the kit sample's one.
function bootPipelineScripts() {
    const list = [...PIPELINE];
    list[list.indexOf('js/GameSpec.js')] = STARTER + 'GameSpec.js';
    return list;
}

/** One frame of the game: systems in phase order, then the input edges settle (main.js order). */
function frame(k, dt) {
    k.GameModel.run(dt);
    k.Input.update();
    k.VisualEntity.syncIfChanged();
}

/** Hold attack for n frames — the cooldown decides how many swings land. */
function attack(k, frames) {
    for (let i = 0; i < frames; i++) {
        k.Input.simulate('attack', true);
        frame(k, 0.05);
        k.Input.simulate('attack', false);
        frame(k, 0.05);
    }
}

test('the starter boots as ONE project with FIVE variants and the declared systems', () => {
    const k = robotQuest();
    assert.equal(k.GameModel.spec.id, 'robot-quest');
    assert.equal(k.GameModel.entities.length, 7);
    // cross-realm: the vm's arrays are not host arrays, compare their JSON shape
    assert.equal(JSON.stringify(k.GameModel.entities.map(e => e.id)),
        JSON.stringify(['robot', 'enemy_001', 'enemy_002', 'enemy_003', 'weapon_pistol', 'door_001', 'crate_001']));
    assert.equal(k.Variant.list().length, 5, 'one variant per profile');
    assert.equal(JSON.stringify(k.Variant.list().map(v => v.profile).sort()), JSON.stringify(['2.5d', '2d', 'full3d', 'isometric3d', 'lowpoly3d']));
    const systems = k.GameModel.systems();
    for (const id of ['input', 'movement', 'combat', 'enemy-ai', 'pickups', 'quests', 'progression', 'animation', 'hud']) {
        const s = systems.find(x => x.id === id);
        assert.ok(s, 'system ' + id + ' is declared');
        assert.equal(typeof s.fn, 'function', 'system ' + id + ' is implemented by the starter Game.js');
    }
    assert.equal(k.GameModel.progression.quests.length, 3);
    assert.equal(k.PlayArcRuntime.context().profile, '2d');
    // every entity is presented as a sprite in the 2D variant
    const counts = k.VisualEntity.counts();
    assert.equal(counts.bindings, 7);
    assert.equal(counts.byType.sprite, 7);
});

test('walking over the pistol puts it in the inventory and removes it from the world AND the scene', () => {
    const k = robotQuest();
    const robot = k.GameModel.need('robot');
    const pistol = k.GameModel.entity('weapon_pistol');
    robot.setPosition({ x: pistol.position.x, y: 0, z: pistol.position.z });
    frame(k, 0.05);
    const inv = robot.component('Inventory');
    assert.ok(inv.items.includes('pistol'), 'the pistol is in the inventory');
    assert.equal(robot.get('weapon'), 'pistol');
    assert.equal(k.GameModel.entity('weapon_pistol'), null, 'the picked-up weapon leaves the model');
    assert.equal(k.VisualEntity.binding('weapon_pistol'), null, 'and the scene (E-8)');
    assert.equal(k.GameModel.progression.quests.find(q => q.id === 'arm-yourself').done, true);
    assert.ok(k.GameModel.progression.xp > 0, 'a completed quest awards xp');
});

test('combat kills a drone: health, kills, xp and the kill quest all advance', () => {
    const k = robotQuest();
    const robot = k.GameModel.need('robot');
    const enemy = k.GameModel.need('enemy_001');
    robot.setPosition({ x: enemy.position.x + 40, y: 0, z: enemy.position.z });
    attack(k, 60);
    assert.equal(enemy.get('alive'), false, 'the drone is dead');
    assert.ok(Number(enemy.get('health')) <= 0);
    assert.equal(robot.get('kills'), 1);
    assert.ok(k.GameModel.progression.xp >= 25, 'a kill awards xp');
    assert.equal(k.GameModel.progression.quests.find(q => q.id === 'clear-the-room').progress, 1);
    assert.ok(Number(robot.get('health')) < 100, 'the drone fought back');
    // a dead drone is still an entity (stable ids) and still presented (wreckage)
    assert.ok(k.GameModel.entity('enemy_001'));
    assert.ok(k.VisualEntity.binding('enemy_001'));
});

test('clearing the room completes the quest and unlocks the bulkhead door', () => {
    const k = robotQuest();
    const robot = k.GameModel.need('robot');
    for (const id of ['enemy_001', 'enemy_002', 'enemy_003']) {
        const e = k.GameModel.need(id);
        robot.setPosition({ x: e.position.x + 40, y: 0, z: e.position.z });
        robot.set('health', 100);
        attack(k, 60);
    }
    assert.equal(robot.get('kills'), 3);
    const quest = k.GameModel.progression.quests.find(q => q.id === 'clear-the-room');
    assert.equal(quest.done, true);
    const door = k.GameModel.need('door_001');
    assert.equal(door.get('open'), true);
    assert.equal(door.get('locked'), false);
    // the LOGICAL map lets the robot through now — the same answer in every profile
    assert.equal(k.GameModel.world.blocked(door.position.x, door.position.z), false);
    assert.ok(k.GameModel.progression.level >= 2, 'xp levelled the robot up');
});

test('DoD: converting 2D -> Full 3D keeps the game and creates a NEW variant', () => {
    const k = robotQuest();
    const robot = k.GameModel.need('robot');
    // play a little first: pickup + one kill + a save
    const pistol = k.GameModel.entity('weapon_pistol');
    robot.setPosition({ x: pistol.position.x, y: 0, z: pistol.position.z });
    frame(k, 0.05);
    const enemy = k.GameModel.need('enemy_001');
    robot.setPosition({ x: enemy.position.x + 40, y: 0, z: enemy.position.z });
    attack(k, 60);
    k.Save.save('dod');

    const before = {
        ids: k.GameModel.entities.map(e => e.id),
        contract: k.GameModel.contractHash(),
        saveSchema: k.Save.schemaHash(),
        kills: robot.get('kills'), xp: k.GameModel.progression.xp, level: k.GameModel.progression.level,
        inventory: robot.component('Inventory').items.slice(),
        quests: JSON.parse(JSON.stringify(k.GameModel.progression.quests)),
        enemyHealth: enemy.get('health')
    };
    const sourceVariant = k.Variant.currentId();
    const rep = k.Migration.convert({ source: sourceVariant, profile: 'full3d', target: 'dod-cinematic', by: 'test' });
    assert.equal(rep.ok, true, rep.error);
    assert.equal(rep.status, 'committed');
    assert.equal(rep.plan.counts.gameplayFilesChanged, 0);
    assert.equal(k.Variant.has(sourceVariant), true, 'the 2D variant survives');
    assert.equal(k.Variant.has('dod-cinematic'), true, 'the Full 3D variant was created');
    assert.equal(k.Variant.get(sourceVariant).profile, '2d');
    assert.equal(k.Variant.get('dod-cinematic').profile, 'full3d');

    const after = {
        ids: k.GameModel.entities.map(e => e.id),
        contract: k.GameModel.contractHash(),
        saveSchema: k.Save.schemaHash(),
        kills: robot.get('kills'), xp: k.GameModel.progression.xp, level: k.GameModel.progression.level,
        inventory: robot.component('Inventory').items.slice(),
        quests: JSON.parse(JSON.stringify(k.GameModel.progression.quests)),
        enemyHealth: enemy.get('health')
    };
    assert.equal(JSON.stringify(after), JSON.stringify(before), 'gameplay, ids, contract and save schema are untouched');

    // the presentation DID change
    assert.equal(k.PlayArcRuntime.context().variant, 'dod-cinematic');
    assert.equal(k.PlayArcRuntime.context().profile, 'full3d');
    assert.equal(k.Camera.params().projection, 'perspective');
    assert.equal(k.Lighting.getProfile(), 'realistic');
    const byType = k.VisualEntity.counts().byType;
    assert.ok(!byType.sprite, 'no sprites in Full 3D');
    assert.ok((byType.model || 0) + (byType.primitive || 0) > 0, 'models/primitives instead');

    // the save made in 2D loads in Full 3D
    const loaded = k.Save.load('dod');
    assert.ok(loaded, 'the 2D save loads in the 3D variant');
    assert.equal(k.GameModel.need('robot').get('kills'), before.kills);
    assert.equal(k.GameModel.progression.xp, before.xp);
    assert.equal(JSON.stringify(k.GameModel.need('robot').component('Inventory').items), JSON.stringify(before.inventory));

    // and the game still plays after the conversion
    const e2 = k.GameModel.need('enemy_002');
    robot.setPosition({ x: e2.position.x + 40, y: 0, z: e2.position.z });
    robot.set('health', 100);
    attack(k, 60);
    assert.equal(e2.get('alive'), false, 'combat works in the converted variant');
    assert.equal(k.GameModel.need('robot').get('kills'), before.kills + 1);
});

test('the starter is renderer-independent: no pc.*, no profile branching, no Math.random', () => {
    for (const f of ['Game.js', 'GameSpec.js', 'Objects.js', 'UILayout.js']) {
        const src = fs.readFileSync(path.join(ROOT, STARTER, f), 'utf8');
        const code = src.split('\n').map(l => l.replace(/\/\/.*$/, ''));
        assert.deepEqual(code.filter(l => /\bpc\./.test(l)), [], f + ' touches pc.*');
        assert.ok(!/Math\.random/.test(src), f + ' uses Math.random');
        assert.ok(!/RenderProfile\.id\(\)\s*===|profile\s*===\s*'2d'|if\s*\(\s*profile/.test(code.join('\n')), f + ' branches on the render profile');
    }
});
