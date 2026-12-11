// Launch robustness (E-5): a link to a variant this project does not have must still run the
// game. The kit's invariant "a missing asset does not break the scene" extends to a missing
// VARIANT: presentation falls back to the project default, the context says what was asked
// and what happened, and only an explicit strict call (CLI/agent) refuses.
//
// Covered: unknown ?variant=, strict mode, the ?variant=<profile> shorthand, a foreign
// ?project=, interactive setVariant() strictness, and warning cleanup on the next start.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bootPipeline, scanAssets, ROOT } from '../tools/headless.mjs';

function kit(query) {
    const k = bootPipeline({ quiet: true, files: scanAssets(ROOT) });
    k.PlayArcRuntime.start({ query: query === undefined ? '' : query });
    return k;
}

test('unknown ?variant= falls back to the project default instead of a dead loading screen', () => {
    const k = bootPipeline({ quiet: true, files: scanAssets(ROOT) });
    const out = k.PlayArcRuntime.start({ query: '?variant=no-such-variant' });
    assert.equal(out.ok, true, 'the game must boot');
    assert.equal(k.PlayArcRuntime.started, true);
    const ctx = k.PlayArcRuntime.context();
    assert.ok(ctx, 'a runtime context exists');
    assert.equal(ctx.variant, k.Variant.defaultId(), 'the project default is presented');
    assert.equal(ctx.requestedVariant, 'no-such-variant', 'the context remembers what was asked');
    assert.equal(ctx.warnings.length, 1);
    assert.match(ctx.warnings[0], /no-such-variant/);
    // cross-realm: the vm's arrays are not host arrays, compare their JSON shape
    assert.equal(JSON.stringify(out.warnings), JSON.stringify(ctx.warnings), 'the start report carries the same warning');
    // the game is really playable: entities, presentation and a save all work
    assert.ok(k.GameModel.entities.length > 0);
    assert.equal(k.Save.validate(k.Save.serialize()).length, 0);
    assert.ok(k.RenderProfile.id());
});

test('strict mode still refuses an unknown variant (CLI / agent calls)', () => {
    const k = bootPipeline({ quiet: true, files: scanAssets(ROOT) });
    assert.throws(() => k.PlayArcRuntime.start({ query: '', variant: 'no-such-variant', strict: true }), /unknown variant/);
    assert.equal(k.PlayArcRuntime.started, false, 'a refused start does not leave a half-booted runtime');
});

test('?variant=<profile> is a shorthand for that profile\'s variant', () => {
    const k = kit('?variant=2d');
    const ctx = k.PlayArcRuntime.context();
    assert.equal(ctx.profile, '2d');
    assert.equal(ctx.variant, k.Variant.forProfile('2d').id);
    assert.equal(ctx.warnings.length, 0, 'a resolvable shorthand is not a warning');
    assert.equal(ctx.requestedVariant, ctx.variant);
});

test('a foreign ?project= warns and presents THIS project (one repo = one Master Project)', () => {
    const k = kit('?project=some-other-game&variant=full3d');
    const ctx = k.PlayArcRuntime.context();
    assert.equal(ctx.project, k.Variant.project.id);
    assert.equal(ctx.profile, 'full3d');
    assert.equal(k.PlayArcRuntime.started, true);
});

test('interactive setVariant() stays strict: a typo is an error, not a silent substitution', () => {
    const k = kit('');
    assert.throws(() => k.PlayArcRuntime.setVariant('no-such-variant'), /unknown variant|no variant/i);
    const before = k.PlayArcRuntime.context().variant;
    const good = k.Variant.forProfile('isometric3d');
    const out = k.PlayArcRuntime.setVariant(good.id);
    assert.equal(out.ok, true);
    assert.equal(k.PlayArcRuntime.context().variant, good.id);
    assert.notEqual(k.PlayArcRuntime.context().variant, before);
});

test('a later clean start clears the fallback warnings', () => {
    const k = bootPipeline({ quiet: true, files: scanAssets(ROOT) });
    k.PlayArcRuntime.start({ query: '?variant=typo-variant' });
    assert.equal(k.PlayArcRuntime.context().warnings.length, 1);
    const real = k.Variant.forProfile('lowpoly3d') || k.Variant.list()[0];
    k.PlayArcRuntime.start({ query: '', variant: real.id });
    const ctx = k.PlayArcRuntime.context();
    assert.equal(ctx.warnings.length, 0);
    assert.equal(ctx.requestedVariant, real.id);
    assert.equal(ctx.variant, real.id);
});

test('two instances of one project agree on the contract and the save schema', () => {
    const a = kit('?variant=2d');
    const b = kit('?variant=full3d');
    const ca = a.PlayArcRuntime.context(), cb = b.PlayArcRuntime.context();
    assert.notEqual(ca.variant, cb.variant);
    assert.equal(ca.contractHash, cb.contractHash, 'one game model');
    assert.equal(ca.saveSchemaHash, cb.saveSchemaHash, 'one save schema: a save loads in any variant');
    assert.equal(JSON.stringify(a.GameModel.entities.map(e => e.id)), JSON.stringify(b.GameModel.entities.map(e => e.id)), 'stable entity ids across instances');
});
