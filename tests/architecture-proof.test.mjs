// The proof of architecture, guarded: ONE game, ONE model, MANY variants, MANY instances.
//
// This is the scenario the whole pipeline exists for (the canonical "critical architectural
// test"): create three editions, run them simultaneously, change gameplay once and see it
// everywhere, change one variant and see the others untouched, convert an edition into a new
// one without destroying it, then run all four. tools/proof.mjs runs the same code and prints
// the evidence; this test makes a regression impossible.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runProof } from '../tools/proof.mjs';

const report = runProof({ quiet: true });
const step = (n) => report.steps.find(s => s.n === n);

test('proof of architecture: every step of the canonical scenario passes', () => {
    assert.deepEqual(report.failures, [], 'failed steps: ' + report.failures.join(' | '));
    assert.equal(report.ok, true);
    assert.equal(report.steps.length, 12);
    for (const s of report.steps) assert.equal(s.ok, true, s.n + '. ' + s.title + ': ' + s.detail);
});

test('one Game Model: every runtime instance agrees on the contract and the save schema', () => {
    assert.equal(report.invariants.oneGameModel, true);
    assert.equal(report.invariants.oneSaveSchema, true);
    assert.equal(report.invariants.stableEntityIds, true);
    const contracts = new Set(report.instances.map(i => i.contractHash));
    assert.equal(contracts.size, 1, 'instances disagree: ' + [...contracts].join(', '));
    assert.equal(report.instances.length, 4);
    assert.deepEqual(report.instances.map(i => i.profile), ['2d', 'isometric3d', 'full3d', 'lowpoly3d']);
});

test('a gameplay edit propagates to every variant (one source, no copies)', () => {
    assert.equal(report.invariants.gameplayPropagates, true);
    const before = step(5).evidence[0].contractHash;
    const after = step(7).evidence[0].contractHash;
    assert.notEqual(before, after, 'the shared gameplay edit must change the contract');
    assert.equal(step(7).evidence.length, 3);
    for (const e of step(7).evidence) {
        assert.equal(e.contractHash, after, e.variant + ' did not receive the change');
        assert.equal(e.dashSpeed, 14, e.variant + ' has no dash');
    }
});

test('a variant-local edit changes only that variant', () => {
    assert.equal(report.invariants.variantIsolation, true);
    const ev = step(9).evidence;
    const pixel = ev.find(e => e.variant === 'proof-pixel');
    const iso = ev.find(e => e.variant === 'proof-isometric');
    const cine = ev.find(e => e.variant === 'proof-cinematic');
    assert.equal(pixel.camera, 'topdown az-90 el90');
    assert.equal(iso.camera, 'isometric az-90 el55');
    assert.match(cine.camera, /^thirdPerson az-70 el12/);
    assert.equal(pixel.contractHash, cine.contractHash, 'presentation must not change the game');
});

test('conversion is non-destructive: the source edition survives byte-identical', () => {
    assert.equal(report.invariants.conversionNonDestructive, true);
    const ev = step(10).evidence;
    assert.equal(ev.source, 'proof-pixel');
    assert.equal(ev.target, 'proof-lowpoly');
    assert.equal(ev.counts.gameplayFilesChanged, 0);
    assert.equal(ev.preserved.ok, true);
    assert.equal(ev.preserved.failed.length, 0);
    assert.equal(ev.preserved.gameplayPreserved, true);
    assert.equal(ev.preserved.entityIdsPreserved, true);
    assert.equal(ev.preserved.saveSchemaPreserved, true);
    assert.equal(ev.preserved.coordinatesPreserved, true);
    assert.ok(step(11).evidence.variants.includes('proof-pixel'));
    assert.ok(step(11).evidence.variants.includes('proof-lowpoly'));
});

test('no project copies: four instances, one source tree, nothing written', () => {
    assert.equal(report.invariants.noProjectCopies, true);
    assert.equal(report.invariants.gameplayFilesChanged, 0);
    assert.match(report.note, /no files were copied/);
    for (const i of report.instances) assert.match(i.url, /\?project=.*&variant=/);
});
