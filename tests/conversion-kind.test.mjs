// Two rules the pipeline must never blur:
//
//   1. A visual conversion is presentation only. A request that changes the game model is a
//      GAMEPLAY TRANSFORMATION and must be explicit — convert() refuses to hide it.
//   2. Variant-local runtime/editor state (.variant-state/) is metadata: per variant, never
//      part of the variant config, the game contract or a save file.
//
// The tests run against WHATEVER project is in this tree (the kit sample, a scaffolded
// starter, a user's game): variant ids are resolved from the project, never hardcoded, and
// a project that ships no 2d/full3d variant gets one in memory. Nothing is written to disk.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bootPipeline, scanAssets, ROOT } from '../tools/headless.mjs';

function kit() {
    const k = bootPipeline({ quiet: true, files: scanAssets(ROOT) });
    k.PlayArcRuntime.start({ query: '' });
    const pick = (profile) => {
        const have = k.Variant.forProfile(profile);
        return have ? have.id : k.Variant.createFromProfile(profile, { by: 'test' }).id;
    };
    k.flat = pick('2d');
    k.full = pick('full3d');
    return k;
}

test('classify: a profile swap is a visual conversion, a rules/entities change is not', () => {
    const k = kit();
    const visual = k.Migration.classify({ source: k.flat, profile: 'full3d' });
    assert.equal(visual.kind, 'visual-conversion');
    assert.equal(visual.touches.length, 0);
    assert.equal(visual.requiresSaveMigration, false);
    assert.ok(visual.preserve.includes('save_schema'));

    const gameplay = k.Migration.classify({ profile: 'full3d', changes: ['rules', 'entities'] });
    assert.equal(gameplay.kind, 'gameplay-transformation');
    assert.ok(gameplay.touches.includes('rules'));
    assert.equal(gameplay.requiresSaveMigration, true);

    const wording = k.Migration.classify({ profile: 'full3d', intent: 'turn the top-down shooter into a flight simulator' });
    assert.equal(wording.kind, 'gameplay-transformation');
    assert.ok(wording.intent.includes('flight simulator'));
});

test('convert refuses a gameplay transformation unless it is explicitly allowed', () => {
    const k = kit();
    assert.throws(() => k.Migration.convert({ source: k.flat, profile: 'full3d', changes: ['rules'] }),
        /gameplay transformation/i);
    assert.throws(() => k.Migration.convert({ source: k.flat, profile: 'full3d', gameplay: { rules: {} } }),
        /gameplay transformation/i);
    // the presentation-only conversion still works and stays non-destructive
    const before = k.Variant.get(k.flat);
    const report = k.Migration.convert({ source: k.flat, profile: 'full3d', target: 'kind-test-full3d', by: 'test', activate: false });
    assert.equal(report.ok, true, report.error);
    assert.deepEqual(k.Variant.get(k.flat), before, 'the source variant must survive');
    assert.equal(k.Variant.get('kind-test-full3d').profile, 'full3d');
});

test('variant-local state is metadata: per variant, outside the config and the contract', () => {
    const k = kit();
    const hash = k.GameModel.contractHash();
    k.Variant.state(k.flat, { 'camera.x': 120, selection: 'entity-a' });
    k.Variant.state(k.full, { 'camera.x': -40, selection: 'entity-b' });
    assert.equal(k.GameModel.contractHash(), hash, 'variant state must not change the game contract');
    assert.equal(k.Variant.state(k.flat).selection, 'entity-a');
    assert.equal(k.Variant.state(k.full).selection, 'entity-b');
    assert.equal(k.Variant.state(k.flat)['camera.x'], 120);

    // the config that gets written to presentation/variants/*.json carries no state
    const spec = k.Variant.toSpec();
    for (const v of Object.values(spec)) assert.equal(v.state, undefined, 'state must not be persisted as variant config');

    // export/import round-trip, and an unknown variant is ignored
    const exported = k.Variant.exportState();
    assert.equal(Object.keys(exported).length, 2);
    k.Variant.clearState(k.flat);
    assert.deepEqual(k.Variant.state(k.flat), {});
    assert.equal(k.Variant.importState(Object.assign({}, exported, { 'no-such-variant': { x: 1 } })), 2);
    assert.equal(k.Variant.state(k.flat)['camera.x'], 120);
    assert.equal(k.GameModel.contractHash(), hash);
});
