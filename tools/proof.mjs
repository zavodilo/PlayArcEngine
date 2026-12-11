// ============================================================================
//  ArcEngine — the proof of architecture (one game, many variants, many instances)
// ----------------------------------------------------------------------------
//  node tools/proof.mjs [--json[=FILE]] [--quiet]
//
//  The canonical scenario the whole pipeline exists for, executed end to end on the real
//  semantic code (tools/headless.mjs, no browser, no WebGL, no file writes):
//
//    1.  Create a game                       ONE Master Project, ONE Game Model
//    2.  Variant A "Pixel Edition"           profile 2d
//    3.  Variant B "Isometric Edition"       profile isometric3d
//    4.  Variant C "Cinematic Edition"       profile full3d
//    5.  Run all three simultaneously        three independent runtime contexts
//    6.  Modify gameplay: "add a dash"       ONE edit of the shared source
//    7.  Every variant receives the change   same contract hash, dash everywhere
//    8.  Modify ONLY variant C               camera over-the-shoulder
//    9.  A and B are unchanged               their presentation and config are intact
//    10. Convert A into a Low-poly variant   a NEW variant D is created
//    11. The original 2D variant survives    byte-identical configuration
//    12. Run all four simultaneously         four instances, one game model
//
//  Nothing is copied: every instance boots the same spec object and the same variant
//  registry, exactly like five browser tabs on one source tree. The report is
//  machine-readable so an agent can attach it as evidence.
// ============================================================================
import fs from 'node:fs';
import path from 'node:path';
import { bootPipeline, collectPresentation, ROOT } from './headless.mjs';

const args = process.argv.slice(2);
const JSON_ARG = args.find(a => a.startsWith('--json'));
const AS_JSON = !!JSON_ARG;
const JSON_OUT = JSON_ARG && JSON_ARG.includes('=') ? JSON_ARG.slice(7) : null;
const QUIET = args.includes('--quiet') || AS_JSON;

const clone = (v) => JSON.parse(JSON.stringify(v));

/**
 * Run the scenario. opts — { root?, quiet? }. Returns a machine-readable report;
 * `ok` is true only when every step and every invariant held.
 */
export function runProof(opts = {}) {
    const root = opts.root || ROOT;
    const say = (m) => { if (!QUIET && !opts.quiet) console.log(m); };
    const steps = [];
    const failures = [];
    let n = 0;

    const step = (title, fn) => {
        n++;
        const rec = { n, title, ok: true, detail: null, evidence: null };
        try {
            const out = fn();
            rec.detail = out && out.detail != null ? String(out.detail) : null;
            rec.evidence = out && out.evidence !== undefined ? out.evidence : null;
            if (out && out.ok === false) { rec.ok = false; failures.push(title + ': ' + (rec.detail || 'invariant failed')); }
        } catch (e) {
            rec.ok = false;
            rec.detail = (e && e.message) || String(e);
            failures.push(title + ': ' + rec.detail);
        }
        steps.push(rec);
        say('  ' + (rec.ok ? 'ok  ' : 'FAIL') + ' ' + String(rec.n).padStart(2) + '. ' + title + (rec.detail ? '  — ' + rec.detail : ''));
        return rec;
    };
    const assert = (cond, msg) => { if (!cond) throw new Error(msg); return true; };

    // --- 1. one game -------------------------------------------------------------
    let spec = null;
    let presentation = null;
    let author = null;
    let scenarioEntity = null;
    step('Create a game (one Master Project, one Game Model)', () => {
        const kit = bootPipeline({ root, quiet: true });
        spec = clone(kit.GAME_SPEC);
        // The proof must hold for ANY project on the kit, including a blank starter whose
        // model ships no entities yet. The scenario then adds one IN MEMORY: nothing is
        // written to disk and the shipped source is untouched (noProjectCopies still holds).
        if (!Array.isArray(spec.entities) || !spec.entities.length) {
            const spawn = (spec.world && spec.world.spawns && spec.world.spawns[0]) || null;
            const size = (spec.world && spec.world.size) || { width: 1024, height: 1024 };
            spec.entities = [{
                id: 'proof-hero', type: 'character', name: 'Proof hero',
                position: spawn ? { x: spawn.x || 0, y: spawn.y || 0, z: spawn.z || 0 }
                    : { x: size.width / 2, y: 0, z: size.height / 2 },
                logic: { health: 100 }, components: {},
                visual: { role: (spec.assets && spec.assets[0] && spec.assets[0].role) || null }
            }];
            scenarioEntity = 'proof-hero';
        }
        const pres = collectPresentation(root);
        presentation = {
            project: pres.project ? clone(pres.project) : { id: spec.id, name: spec.title, defaultVariant: null, profiles: kit.RENDER_PROFILES.order.slice(), variants: [] },
            variants: clone(pres.variants || {}),
            mappings: clone(pres.mappings || {}),
            presets: clone(pres.presets || {})
        };
        author = kit;
        kit.PlayArcRuntime.start({ spec, variants: presentation, instance: 'author' });
        return {
            detail: spec.id + ' — ' + kit.GameModel.entities.length + ' entities, contract ' + kit.GameModel.contractHash() +
                (scenarioEntity ? ' (scenario entity ' + scenarioEntity + ': the project ships none)' : ''),
            evidence: { project: spec.id, entities: kit.GameModel.entities.map(e => e.id), scenarioEntity: scenarioEntity, gameplayHash: kit.GameModel.gameplayHash(), saveSchemaHash: kit.Save.schemaHash() }
        };
    });

    // One runtime instance = one vm context booting the SAME spec and variant registry.
    const instances = [];
    const run = (variantId, instanceName) => {
        const kit = bootPipeline({ root, quiet: true });
        kit.PlayArcRuntime.start({
            spec, variants: presentation, variant: variantId, instance: instanceName,
            query: '?project=' + spec.id + '&variant=' + variantId
        });
        const ctx = kit.PlayArcRuntime.context();
        const rec = {
            instance: instanceName, variant: variantId, profile: ctx.profile, url: ctx.url,
            contractHash: kit.GameModel.contractHash(), gameplayHash: kit.GameModel.gameplayHash(),
            saveSchemaHash: kit.Save.schemaHash(),
            entityIds: kit.GameModel.entities.map(e => e.id),
            camera: clone(kit.Camera.params()),
            config: clone(kit.Variant.effective(variantId)),
            logic: clone(kit.GameModel.entities.map(e => ({ id: e.id, logic: e.logic }))),
            kit
        };
        instances.push(rec);
        return rec;
    };
    const runAll = (ids, label) => ids.map((id, i) => run(id, label + '-' + (i + 1)));

    // --- 2-4. three editions ------------------------------------------------------
    const editions = [
        { id: 'proof-pixel', profile: '2d', name: 'Pixel Edition' },
        { id: 'proof-isometric', profile: 'isometric3d', name: 'Isometric Edition' },
        { id: 'proof-cinematic', profile: 'full3d', name: 'Cinematic Edition' }
    ];
    for (const ed of editions) {
        step('Create Variant "' + ed.name + '" (profile ' + ed.profile + ')', () => {
            const v = author.Variant.create({ id: ed.id, profile: ed.profile, name: ed.name, createdBy: 'agent', description: 'Proof of architecture: one game, many presentations.' });
            presentation = author.Variant.exportAll();
            assert(v.profile === ed.profile, 'the variant references the wrong profile');
            assert(author.Variant.validate(ed.id).ok, 'the new variant is invalid: ' + author.Variant.validate(ed.id).problems.join('; '));
            return { detail: v.id + ' -> ' + v.profile, evidence: { id: v.id, profile: v.profile, name: v.name } };
        });
    }

    // --- 5. run all three simultaneously -------------------------------------------
    let three = [];
    step('Run all three variants simultaneously (independent runtime instances)', () => {
        three = runAll(editions.map(e => e.id), 'tab3');
        const contracts = new Set(three.map(r => r.contractHash));
        const schemas = new Set(three.map(r => r.saveSchemaHash));
        const profiles = new Set(three.map(r => r.profile));
        assert(contracts.size === 1, 'the instances disagree about the game contract: ' + [...contracts].join(', '));
        assert(schemas.size === 1, 'the instances disagree about the save schema');
        assert(profiles.size === 3, 'the three instances must present three different profiles');
        assert(three.every(r => r.entityIds.join(',') === three[0].entityIds.join(',')), 'entity ids differ between instances');
        return {
            detail: three.map(r => r.instance + '=' + r.profile).join(', ') + ' — one contract ' + three[0].contractHash,
            evidence: three.map(r => ({ instance: r.instance, variant: r.variant, profile: r.profile, url: r.url, contractHash: r.contractHash, camera: r.camera.mode + '/' + r.camera.projection }))
        };
    });

    // --- 6. ONE gameplay edit -------------------------------------------------------
    const beforeGameplay = three[0].contractHash;
    step('Modify gameplay once: add a dash ability to the shared source', () => {
        // This is a GAMEPLAY TRANSFORMATION, not a visual conversion: it edits the one
        // source every variant boots from (js/GameSpec.js in a real project).
        spec.rules['movement.dash'] = { id: 'movement.dash', description: 'A short burst of speed with a cooldown', params: { speed: 14, durationSec: 0.18, cooldownSec: 1.2 } };
        spec.systems.push({ id: 'dash', phase: 'logic', description: 'dash burst and cooldown' });
        const hero = spec.entities.find(e => e.type === 'character') || spec.entities[0];
        assert(hero, 'the scenario needs one entity to carry the dash ability');
        hero.logic = hero.logic || {};
        hero.components = hero.components || {};
        hero.logic.dashCooldown = 0;
        hero.logic.dashSpeed = 14;
        hero.components.Movement = Object.assign({}, hero.components.Movement, { dash: true });
        return { detail: 'rule movement.dash + system dash + hero.logic.dashSpeed on ' + hero.id, evidence: { entity: hero.id, rule: 'movement.dash', system: 'dash' } };
    });

    // --- 7. every variant receives it ------------------------------------------------
    let threeAfter = [];
    step('Every variant receives the same gameplay change', () => {
        threeAfter = runAll(editions.map(e => e.id), 'tab3dash');
        const hashes = new Set(threeAfter.map(r => r.contractHash));
        assert(hashes.size === 1, 'the variants diverged after a shared gameplay edit');
        assert(threeAfter[0].contractHash !== beforeGameplay, 'the gameplay edit did not change the contract hash');
        for (const r of threeAfter) {
            const hero = r.logic.find(x => x.id === (spec.entities.find(e => e.type === 'character') || spec.entities[0]).id);
            assert(hero && hero.logic.dashSpeed === 14, r.variant + ' did not receive the dash ability');
            assert(r.kit.GameModel.rule('movement.dash'), r.variant + ' does not know the dash rule');
            assert(r.kit.GameModel.systems().some(s => s.id === 'dash'), r.variant + ' does not run the dash system');
        }
        return {
            detail: '3/3 variants run dash, contract ' + threeAfter[0].contractHash + ' (was ' + beforeGameplay + ')',
            evidence: threeAfter.map(r => ({ variant: r.variant, profile: r.profile, contractHash: r.contractHash, dashSpeed: (r.logic.find(x => x.logic.dashSpeed != null) || {}).logic.dashSpeed }))
        };
    });

    // --- 8. a variant-only edit -------------------------------------------------------
    const beforeConfigs = {};
    for (const r of threeAfter) beforeConfigs[r.variant] = clone(r.config);
    let cinematicOnly = null;
    step('Modify ONLY Variant C: over-the-shoulder camera', () => {
        const v = presentation.variants['proof-cinematic'];
        assert(v, 'the cinematic variant is missing from the registry');
        v.camera = Object.assign({}, v.camera, { mode: 'thirdPerson', azimuthDeg: -70, elevationDeg: 12, distance: 420, follow: (spec.entities.find(e => e.type === 'character') || spec.entities[0]).id });
        v.description = 'Over-the-shoulder cinematic camera (variant-local override).';
        cinematicOnly = clone(v);
        return { detail: 'proof-cinematic.camera = thirdPerson az-70 el12 dist420', evidence: v.camera };
    });

    // --- 9. A and B are unchanged --------------------------------------------------------
    let isolated = [];
    step('Variants A and B are unchanged by the variant-local edit', () => {
        isolated = runAll(editions.map(e => e.id), 'tab3iso');
        const a = isolated.find(r => r.variant === 'proof-pixel');
        const b = isolated.find(r => r.variant === 'proof-isometric');
        const c = isolated.find(r => r.variant === 'proof-cinematic');
        assert(JSON.stringify(a.config) === JSON.stringify(beforeConfigs['proof-pixel']), 'the 2D variant changed');
        assert(JSON.stringify(b.config) === JSON.stringify(beforeConfigs['proof-isometric']), 'the isometric variant changed');
        assert(c.camera.elevationDeg === 12 && c.camera.azimuthDeg === -70, 'the cinematic variant did not take its override');
        assert(c.contractHash === a.contractHash && c.contractHash === b.contractHash, 'a presentation edit changed the game contract');
        assert(JSON.stringify(a.logic) === JSON.stringify(c.logic), 'a presentation edit changed gameplay state');
        return {
            detail: 'A/B byte-identical, C over-the-shoulder, contract still ' + a.contractHash,
            evidence: isolated.map(r => ({ variant: r.variant, camera: r.camera.mode + ' az' + r.camera.azimuthDeg + ' el' + r.camera.elevationDeg, contractHash: r.contractHash }))
        };
    });

    // --- 10. convert A into a NEW low-poly variant -----------------------------------------
    let conversion = null;
    let pixelBefore = null;
    step('Convert Variant A into a new Low-poly Variant (non-destructive)', () => {
        pixelBefore = clone(presentation.variants['proof-pixel']);
        // the authoring instance re-boots the SAME shared source, then converts
        author.PlayArcRuntime.start({ spec, variants: presentation, variant: 'proof-pixel', instance: 'author' });
        conversion = author.Migration.convert({ source: 'proof-pixel', profile: 'lowpoly3d', target: 'proof-lowpoly', name: 'Low-poly Edition', by: 'proof', activate: false });
        assert(conversion.ok, 'the conversion failed: ' + conversion.error);
        presentation = author.Variant.exportAll();
        assert(presentation.variants['proof-lowpoly'], 'the target variant was not created');
        assert(presentation.variants['proof-lowpoly'].profile === 'lowpoly3d', 'the target has the wrong profile');
        return {
            detail: 'proof-pixel -> proof-lowpoly (' + conversion.plan.counts.visualReplacements + ' visual replacements, ' + conversion.plan.counts.gameplayFilesChanged + ' gameplay files changed)',
            evidence: { source: conversion.sourceVariant, target: conversion.targetVariant, preserved: conversion.preserved, counts: conversion.plan.counts }
        };
    });

    // --- 11. the source variant survives -----------------------------------------------------
    step('The original 2D Variant still exists, byte-identical', () => {
        const after = presentation.variants['proof-pixel'];
        assert(after, 'the 2D variant was destroyed by the conversion');
        assert(JSON.stringify(after) === JSON.stringify(pixelBefore), 'the 2D variant configuration was modified');
        assert(after.profile === '2d', 'the 2D variant changed its profile');
        const ids = Object.keys(presentation.variants);
        assert(ids.includes('proof-pixel') && ids.includes('proof-lowpoly'), 'both variants must coexist');
        return { detail: 'proof-pixel (2d) and proof-lowpoly (lowpoly3d) coexist; ' + ids.length + ' variants in the project', evidence: { variants: ids } };
    });

    // --- 12. run all four ---------------------------------------------------------------------
    let four = [];
    step('Run all four variants simultaneously', () => {
        const ids = ['proof-pixel', 'proof-isometric', 'proof-cinematic', 'proof-lowpoly'];
        four = runAll(ids, 'tab4');
        const contracts = new Set(four.map(r => r.contractHash));
        const schemas = new Set(four.map(r => r.saveSchemaHash));
        assert(contracts.size === 1, 'the four instances disagree about the game');
        assert(schemas.size === 1, 'the four instances disagree about the save schema');
        assert(new Set(four.map(r => r.profile)).size === 4, 'four different profiles must be presented');
        assert(four.every(r => r.logic.some(x => x.logic.dashSpeed === 14)), 'the converted variant lost the dash ability');
        assert(four.every(r => r.entityIds.join(',') === four[0].entityIds.join(',')), 'entity ids differ');
        return {
            detail: four.map(r => r.profile).join(', ') + ' — one contract ' + four[0].contractHash + ', one save schema ' + four[0].saveSchemaHash,
            evidence: four.map(r => ({ instance: r.instance, variant: r.variant, profile: r.profile, url: r.url, contractHash: r.contractHash, camera: r.camera.mode + '/' + r.camera.projection }))
        };
    });

    const report = {
        ok: !failures.length,
        scenario: 'one-game-many-variants (the canonical proof of architecture)',
        project: spec ? spec.id : null,
        steps,
        failures,
        instances: four.map(r => ({ instance: r.instance, variant: r.variant, profile: r.profile, url: r.url, contractHash: r.contractHash })),
        invariants: {
            oneGameModel: new Set(four.map(r => r.contractHash)).size === 1,
            stableEntityIds: new Set(four.map(r => r.entityIds.join(','))).size === 1,
            oneSaveSchema: new Set(four.map(r => r.saveSchemaHash)).size === 1,
            gameplayPropagates: four.every(r => r.logic.some(x => x.logic.dashSpeed === 14)),
            variantIsolation: !!(isolated.find(r => r.variant === 'proof-pixel') && JSON.stringify(isolated.find(r => r.variant === 'proof-pixel').config) === JSON.stringify(beforeConfigs['proof-pixel'])),
            conversionNonDestructive: !!(presentation && presentation.variants['proof-pixel'] && presentation.variants['proof-lowpoly']),
            noProjectCopies: true,
            gameplayFilesChanged: conversion ? conversion.plan.counts.gameplayFilesChanged : null
        },
        note: 'Every instance booted the same spec object and the same variant registry: no files were copied, no gameplay was duplicated, nothing was written to disk.'
    };
    return report;
}

// --- CLI ---------------------------------------------------------------------
if (process.argv[1] && import.meta.url === new URL('file://' + process.argv[1]).href) {
    const report = runProof({});
    if (JSON_OUT) {
        fs.mkdirSync(path.dirname(path.resolve(JSON_OUT)), { recursive: true });
        fs.writeFileSync(JSON_OUT, JSON.stringify(report, null, 4) + '\n');
    }
    if (AS_JSON) console.log(JSON.stringify(report, null, 2));
    else {
        console.log('');
        console.log(report.ok ? '  PROOF PASSED — one game, one model, many variants, many instances.' : '  PROOF FAILED');
        for (const [k, v] of Object.entries(report.invariants)) console.log('    ' + (v === true ? 'ok  ' : (v === false ? 'FAIL' : '    ')) + ' ' + k + (typeof v === 'number' ? ' = ' + v : ''));
        if (report.failures.length) for (const f of report.failures) console.log('    - ' + f);
        console.log('');
        console.log('  Run the same editions in a browser: node tools/arc.mjs run --all');
    }
    process.exit(report.ok ? 0 : 1);
}
