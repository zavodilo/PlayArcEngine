// The presentation follows the model IN THE FRAME LOOP (E-8).
//
// A game that spawns enemies, picks a weapon up or removes a corpse changes the entity set
// while it runs. VisualEntity.sync() used to run only from RenderProfile.apply(), so such
// changes never reached the scene: the logical entity existed and nothing was drawn (or a
// picked-up item stayed on screen). GameModel.revision + VisualEntity.syncIfChanged() close
// that gap, and Visual3D.update() calls it every frame for the game AND the editor.
//
// Headless: no engine, no WebGL — the bindings are still recorded, which is exactly the
// layer boundary being tested (the model decides, the presentation follows).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { bootPipeline, scanAssets, ROOT } from '../tools/headless.mjs';

function kit() {
    const k = bootPipeline({ quiet: true, files: scanAssets(ROOT) });
    k.PlayArcRuntime.start({ query: '' });
    return k;
}

const newEntity = (id) => ({
    id, type: 'creature', name: id,
    position: { x: 300, y: 0, z: 300 },
    logic: { health: 10, alive: true },
    visual: { role: 'enemy.visual', renderLayer: 'actors' }
});

test('GameModel.revision bumps on add/remove only — never on reads or logic writes', () => {
    const k = kit();
    const r0 = k.GameModel.revision;
    assert.ok(r0 > 0, 'boot counts as a composition change');
    k.GameModel.entities[0].set('health', 42);
    k.GameModel.entity(k.GameModel.entities[0].id);
    k.GameModel.inspect();
    k.GameModel.gameplayHash();
    assert.equal(k.GameModel.revision, r0, 'reading and playing must not bump the revision');
    k.GameModel.add(newEntity('probe_enemy'));
    assert.equal(k.GameModel.revision, r0 + 1);
    assert.equal(k.GameModel.remove('probe_enemy'), true);
    assert.equal(k.GameModel.revision, r0 + 2);
    assert.equal(k.GameModel.remove('probe_enemy'), false, 'removing an unknown id is not a change');
    assert.equal(k.GameModel.revision, r0 + 2);
});

test('a spawned entity reaches the bindings without a full RenderProfile.apply()', () => {
    const k = kit();
    const before = k.VisualEntity.bindings().length;
    const syncsBefore = k.VisualEntity.syncs;
    k.GameModel.add(newEntity('probe_enemy'));
    // the frame loop's call — not RenderProfile.apply()
    const report = k.VisualEntity.syncIfChanged();
    assert.ok(report, 'the change must be noticed');
    assert.equal(report.created, 1, 'one new binding');
    assert.equal(k.VisualEntity.bindings().length, before + 1);
    assert.ok(k.VisualEntity.binding('probe_enemy'), 'the spawned entity is presented');
    assert.equal(k.VisualEntity.syncs, syncsBefore + 1);
    // a quiet frame does not re-sync
    assert.equal(k.VisualEntity.syncIfChanged(), null);
    assert.equal(k.VisualEntity.syncIfChanged(), null);
    assert.equal(k.VisualEntity.syncs, syncsBefore + 1, 'no redundant syncs on quiet frames');
});

test('a removed entity (a picked-up weapon) leaves the scene', () => {
    const k = kit();
    k.GameModel.add(newEntity('probe_pickup'));
    k.VisualEntity.syncIfChanged();
    assert.ok(k.VisualEntity.binding('probe_pickup'));
    k.GameModel.remove('probe_pickup');
    const report = k.VisualEntity.syncIfChanged();
    assert.ok(report, 'the removal must be noticed');
    assert.equal(report.removed, 1);
    assert.equal(k.VisualEntity.binding('probe_pickup'), null);
    assert.equal(k.VisualEntity.syncIfChanged(), null);
});

test('a variant switch re-presents once, and the frame loop does not double-sync', () => {
    const k = kit();
    const other = k.Variant.list().find(v => v.id !== k.Variant.currentId() && v.enabled !== false);
    assert.ok(other, 'the project has another variant');
    const syncsBefore = k.VisualEntity.syncs;
    k.PlayArcRuntime.setVariant(other.id);
    const afterSwitch = k.VisualEntity.syncs;
    assert.ok(afterSwitch > syncsBefore, 'the switch presents the new profile');
    assert.equal(k.VisualEntity.syncIfChanged(), null, 'the frame loop must not sync again right after a switch');
    assert.equal(k.VisualEntity.syncs, afterSwitch);
    // every entity is still presented, with the same ids
    const ids = k.GameModel.entities.map(e => e.id).sort();
    const presented = k.VisualEntity.bindings().map(b => b.entityId).sort();
    assert.equal(JSON.stringify(presented), JSON.stringify(ids), 'the model and the scene agree');
});

test('the engine frame hook calls it: Visual3D.update follows the model', () => {
    const k = kit();
    // Visual3D is engine code and needs a view; the contract is checked on the source:
    // the per-frame update must ask the presentation to follow the model before placing.
    const src = fs.readFileSync(path.join(ROOT, 'js', 'engine', 'Visual3D.js'), 'utf8');
    const body = src.slice(src.indexOf('    update(dt, opts) {'));
    const update = body.slice(0, body.indexOf('\n    },'));
    assert.match(update, /VisualEntity\.syncIfChanged\(\)/, 'Visual3D.update must follow the model each frame');
    assert.ok(update.indexOf('syncIfChanged') < update.indexOf('_place(id, obj)'), 'follow first, then place');
});
