// Game.js — Robot Quest: the gameplay of the Definition of Done starter.
//
// ONE game, FIVE presentations. This file never mentions a renderer, a profile, a sprite,
// a model, a camera object or pc.*: it reads the semantic model and writes the semantic
// model. The same code runs in the 2D, 2.5D, isometric, low-poly and full 3D variants —
// converting between them changes no line here.
//
//     Input.axis('move')        canonical direction (north is -z in every profile)
//     World.blocked(x, z)       the LOGICAL map answers, not the rendered terrain
//     GameAnimation.play(id, s) sprite frames in 2D, skeletal clips in 3D
//     GameAudio.at(cue, pos)    spatial or not — the profile decides
//     GameModel.remove(id)      a picked-up weapon leaves the model AND the scene (E-8)
//     UI.get(id)                one HUD definition, every profile draws it
//     Save.save()/Save.load()   the save has no profile in it: it loads in any variant
//
// The systems declared in GAME_SPEC are implemented here: the spec says WHAT runs and in
// which order (a conversion preserves that list), this file says HOW.

class Game {
    /** @param {{ location: Location3D, camera: CameraController, runtime: any }} app */
    constructor(app) {
        this.app = app;
        this.robot = GameModel.need(Game.ROBOT_ID);
        this.attackTimer = 0;
        this.hurtTimer = 0;
        this.stepTimer = 0;
        this.fpsTimer = 0;
        this.saveTimer = Game.AUTOSAVE_SEC;
        this.moving = false;
        this.swinging = 0;

        GameModel.system('input', (dt) => this.systemInput(dt), 'input');
        GameModel.system('movement', (dt) => this.systemMovement(dt), 'logic');
        GameModel.system('combat', (dt) => this.systemCombat(dt), 'logic');
        GameModel.system('enemy-ai', (dt) => this.systemEnemyAi(dt), 'logic');
        GameModel.system('pickups', (dt) => this.systemPickups(dt), 'logic');
        GameModel.system('quests', (dt) => this.systemQuests(dt), 'resolve');
        GameModel.system('progression', (dt) => this.systemProgression(dt), 'resolve');
        GameModel.system('animation', (dt) => this.systemAnimation(dt), 'present');
        GameModel.system('hud', (dt) => this.systemHud(dt), 'present');

        GameAnimation.subject(this.robot.id);
        Input.on('variant', () => this.nextVariant());
        Input.on('interact', () => this.interact());
        Input.on('save', () => { Save.save('autosave'); this.toast('saved'); });
        Input.on('load', () => { const d = Save.load('autosave'); this.toast(d ? 'loaded' : 'no save'); });
        const visual = UI.get('visual');
        if (visual) visual.onClick(() => this.nextVariant());
        this.showVariant();
    }

    /** Rules come from GAME_SPEC — the same numbers in every variant. */
    static cfg() {
        return {
            walk: GameModel.param('movement.speed', 'walk', 150),
            run: GameModel.param('movement.speed', 'run', 280),
            runSec: GameModel.param('energy.drain', 'runSec', 6),
            restSec: GameModel.param('energy.drain', 'restSec', 4),
            range: GameModel.param('combat.melee', 'range', 96),
            damage: GameModel.param('combat.melee', 'damage', 12),
            cooldown: GameModel.param('combat.melee', 'cooldownSec', 0.45),
            aggro: GameModel.param('combat.enemy', 'aggro', 460),
            enemyRange: GameModel.param('combat.enemy', 'range', 72),
            enemyDamage: GameModel.param('combat.enemy', 'damage', 8),
            enemyCooldown: GameModel.param('combat.enemy', 'cooldownSec', 1.1),
            enemySpeed: GameModel.param('combat.enemy', 'speed', 95),
            pickup: GameModel.param('pickup.radius', 'px', 72),
            kills: GameModel.param('quest.targets', 'kills', 3),
            xpKill: GameModel.param('progression.xp', 'perKill', 25),
            xpQuest: GameModel.param('progression.xp', 'perQuest', 100),
            perLevel: GameModel.param('progression.xp', 'perLevel', 100)
        };
    }

    // --- systems ------------------------------------------------------------------------

    /** input phase: actions -> intents. No movement here, so the order stays readable. */
    systemInput(dt) {
        const running = Input.isDown('run') && Number(this.robot.get('energy')) > 0.05;
        this.robot.set('running', !!running);
        if (Input.pressed('attack')) this.swinging = Game.cfg().cooldown;
        this.attackTimer = Math.max(0, this.attackTimer - dt);
        this.hurtTimer = Math.max(0, this.hurtTimer - dt);
        this.swinging = Math.max(0, this.swinging - dt);
    }

    /** logic phase: walk the logical map. The terrain is a view; the map is the rule. */
    systemMovement(dt) {
        if (!this.robot.get('alive')) return;
        const c = Game.cfg();
        const dir = Input.axis('move');
        this.moving = !!(dir && (dir.x || dir.z));
        // energy
        let energy = Number(this.robot.get('energy'));
        if (!Number.isFinite(energy)) energy = 1;
        const running = !!this.robot.get('running');
        energy = Math.max(0, Math.min(1, energy + (running ? -dt / c.runSec : dt / c.restSec)));
        this.robot.set('energy', energy);
        if (running && energy <= 0) this.robot.set('running', false);
        if (!this.moving) return;
        const speed = (running && energy > 0 ? c.run : c.walk) * dt;
        const step = Coords.scale(dir, speed);
        const next = Coords.add(this.robot.position, step);
        const world = GameModel.world;
        if (!world || !world.blocked(next.x, next.z)) {
            this.robot.setPosition(next);
        } else {
            // slide along the free axis instead of stopping dead
            const sx = Coords.add(this.robot.position, Coords.vec(step.x, 0, 0));
            const sz = Coords.add(this.robot.position, Coords.vec(0, 0, step.z));
            if (!world.blocked(sx.x, sx.z)) this.robot.setPosition(sx);
            else if (!world.blocked(sz.x, sz.z)) this.robot.setPosition(sz);
        }
        this.robot.setHeading(Coords.headingOf(dir));
        // footsteps and the logical triggers of the world
        this.stepTimer -= running ? dt : this.stepTimer;
        if (running && this.stepTimer <= 0) {
            this.stepTimer = 0.35;
            GameAudio.at('step', this.robot.position, { volume: 0.5 });
        }
        if (world) {
            for (const t of world.triggersAt(this.robot.position.x, this.robot.position.z)) {
                if (t.event === 'reach-exit') this.flag('exit');
            }
        }
    }

    /** logic phase: the robot swings at the nearest enemy in range. */
    systemCombat(dt) {
        if (!this.robot.get('alive')) return;
        const c = Game.cfg();
        if (this.swinging <= 0 || this.attackTimer > 0) return;
        const target = this.nearestEnemy(c.range);
        this.attackTimer = c.cooldown;
        this.swinging = 0;
        if (!target) return;
        const bonus = this.robot.get('weapon') ? 6 : 0;
        const health = Number(target.get('health')) - (c.damage + bonus);
        target.set('health', health);
        GameAudio.at('hit', target.position, { volume: 0.8 });
        if (health <= 0) {
            target.set('alive', false);
            this.robot.inc('kills', 1);
            this.gainXp(c.xpKill);
            GameAudio.play('pickup', { volume: 0.5 });
        }
    }

    /** logic phase: enemies aggro, chase and hit on contact. */
    systemEnemyAi(dt) {
        const c = Game.cfg();
        const world = GameModel.world;
        for (const e of GameModel.find({ tag: 'enemy' })) {
            if (!e.get('alive')) continue;
            e.set('cooldown', Math.max(0, Number(e.get('cooldown')) - dt));
            const d = Coords.distXZ(e.position, this.robot.position);
            const ai = e.component('AI') || e.add('AI', { state: 'idle' });
            if (!this.robot.get('alive') || d > c.aggro) { ai.state = 'idle'; continue; }
            ai.state = 'chase';
            if (d > c.enemyRange * 0.8) {
                const dir = Coords.normalize(Coords.sub(this.robot.position, e.position));
                const next = Coords.add(e.position, Coords.scale(dir, c.enemySpeed * dt));
                if (!world || !world.blocked(next.x, next.z)) e.setPosition(next);
                e.setHeading(Coords.headingOf(dir));
            } else if (Number(e.get('cooldown')) <= 0) {
                e.set('cooldown', c.enemyCooldown);
                ai.state = 'attack';
                const health = Number(this.robot.get('health')) - c.enemyDamage;
                this.robot.set('health', Math.max(0, health));
                this.hurtTimer = 0.3;
                GameAudio.at('hit', this.robot.position, { volume: 0.7 });
                if (health <= 0) { this.robot.set('alive', false); this.toast('robot down — L loads the last save'); }
            }
        }
    }

    /** logic phase: weapons and crates go into the inventory. */
    systemPickups(dt) {
        const c = Game.cfg();
        const inv = this.robot.component('Inventory') || this.robot.add('Inventory', { slots: 8, items: [] });
        inv.items = inv.items || [];
        const pistol = GameModel.entity('weapon_pistol');
        if (pistol && !pistol.get('picked') && Coords.distXZ(pistol.position, this.robot.position) <= c.pickup) {
            pistol.set('picked', true);
            inv.items.push('pistol');
            this.robot.set('weapon', 'pistol');
            // The weapon leaves the MODEL; the presentation follows in the same frame (E-8).
            GameModel.remove(pistol.id);
            GameAudio.play('pickup', { volume: 0.8 });
            this.toast('pistol equipped');
        }
        const crate = GameModel.entity('crate_001');
        if (crate && !crate.get('opened') && Coords.distXZ(crate.position, this.robot.position) <= c.pickup) {
            crate.set('opened', true);
            inv.items.push(String(crate.get('contains') || 'cell'));
            GameAudio.play('pickup', { volume: 0.6 });
            this.toast('supply crate opened');
        }
    }

    /** resolve phase: the three quests of the starter. */
    systemQuests(dt) {
        const c = Game.cfg();
        const quests = this.quests();
        for (const q of quests) {
            if (q.done) continue;
            if (q.kind === 'kills') q.progress = Math.min(q.target, Number(this.robot.get('kills')) || 0);
            else if (q.kind === 'weapons') q.progress = this.robot.get('weapon') ? 1 : 0;
            else if (q.kind === 'exit') q.progress = this.flags.exit ? 1 : 0;
            if (q.progress >= q.target) {
                q.done = true;
                this.gainXp(c.xpQuest);
                GameAudio.play('quest', { volume: 0.9 });
                this.toast('quest done: ' + q.title);
                if (q.kind === 'kills') this.openDoor();
            }
        }
    }

    /** resolve phase: xp -> levels -> unlocks. */
    systemProgression(dt) {
        const p = GameModel.progression;
        const c = Game.cfg();
        const level = 1 + Math.floor((Number(p.xp) || 0) / c.perLevel);
        if (level > p.level) {
            p.level = level;
            p.unlocks = p.unlocks || [];
            if (!p.unlocks.includes('dash')) p.unlocks.push('dash');
            this.toast('level ' + level);
        }
    }

    /** present phase: logical state -> semantic animation states (never clips or frames). */
    systemAnimation(dt) {
        const robotState = !this.robot.get('alive') ? 'death'
            : this.hurtTimer > 0 ? 'hurt'
                : this.attackTimer > Game.cfg().cooldown * 0.6 ? 'attack'
                    : this.robot.get('running') && this.moving ? 'run'
                        : this.moving ? 'walk' : 'idle';
        if (robotState !== this.lastRobotState) {
            this.lastRobotState = robotState;
            GameAnimation.play(this.robot.id, robotState);
        }
        for (const e of GameModel.find({ tag: 'enemy' })) {
            const ai = e.component('AI') || {};
            const st = !e.get('alive') ? 'death' : ai.state === 'attack' ? 'attack' : ai.state === 'chase' ? 'walk' : 'idle';
            if (e.get('lastState') !== st) { e.set('lastState', st); GameAnimation.play(e.id, st); }
        }
        this.moving = false;
    }

    /** present phase: one HUD definition, every profile draws it. */
    systemHud(dt) {
        const c = Game.cfg();
        const health = UI.get('health');
        if (health) health.setValue(Math.max(0, Number(this.robot.get('health')) || 0) / 100);
        const energy = UI.get('energy');
        if (energy) energy.setValue(Number(this.robot.get('energy')) || 0);
        const q = this.quests().find(x => !x.done);
        const quest = UI.get('quest');
        if (quest) quest.setText(q ? q.title + '  ' + q.progress + '/' + q.target : 'all quests done — reach the exit');
        const inv = UI.get('inventory');
        if (inv) {
            const items = (this.robot.component('Inventory') || {}).items || [];
            inv.setText('inventory: ' + (items.length ? items.join(', ') : 'empty'));
        }
        const level = UI.get('level');
        if (level) level.setText('lv ' + GameModel.progression.level + '  ·  xp ' + GameModel.progression.xp + '  ·  kills ' + (Number(this.robot.get('kills')) || 0) + '/' + c.kills);
        this.fpsTimer -= dt;
        if (this.fpsTimer <= 0) {
            this.fpsTimer = 0.5;
            const fps = UI.get('fps');
            if (fps) fps.setText(Math.round(Kit.fps()) + ' fps');
            this.showVariant();
        }
        this.saveTimer -= dt;
        if (this.saveTimer <= 0) { this.saveTimer = Game.AUTOSAVE_SEC; Save.save('autosave'); }
        if (this.toastTimer > 0) {
            this.toastTimer -= dt;
            if (this.toastTimer <= 0) { const t = UI.get('toast'); if (t) t.setText(''); }
        }
    }

    /** main.js calls this every frame; the work lives in the systems above. */
    update(dt) { this.dt = dt; }

    // --- helpers -------------------------------------------------------------------------

    quests() {
        const p = GameModel.progression;
        if (!p.quests) p.quests = [];
        return p.quests;
    }

    get flags() {
        if (!this._flags) this._flags = { exit: false };
        return this._flags;
    }

    flag(name) { this.flags[name] = true; }

    gainXp(n) { GameModel.progression.xp = (Number(GameModel.progression.xp) || 0) + n; }

    /** @returns {ArcEntity | null} */
    nearestEnemy(range) {
        let best = null, bestD = range;
        for (const e of GameModel.find({ tag: 'enemy' })) {
            if (!e.get('alive')) continue;
            const d = Coords.distXZ(e.position, this.robot.position);
            if (d <= bestD) { bestD = d; best = e; }
        }
        return best;
    }

    /** The door opens when the room is cleared: a rule, not a renderer query. */
    openDoor() {
        const door = GameModel.entity('door_001');
        if (!door || door.get('open')) return false;
        door.set('open', true);
        door.set('locked', false);
        const world = GameModel.world;
        if (world) world.setTileWorld(door.position.x, door.position.z, 'floor');
        this.toast('bulkhead door unlocked');
        return true;
    }

    /** E — open the door / the crate near the robot. */
    interact() {
        const door = GameModel.entity('door_001');
        if (door && Coords.distXZ(door.position, this.robot.position) < 140) {
            if (door.get('open')) return 'already open';
            return this.openDoor() ? 'door' : 'locked';
        }
        return null;
    }

    toast(text) {
        const el = UI.get('toast');
        if (el) el.setText(text);
        this.toastTimer = 2.5;
    }

    /** The demo of the whole architecture: the presentation changes, the game does not. */
    nextVariant() {
        const ids = Variant.list().filter(v => v.enabled !== false).map(v => v.id);
        if (ids.length < 2) return null;
        const next = ids[(ids.indexOf(Variant.currentId()) + 1) % ids.length];
        const before = GameModel.contractHash();
        const r = PlayArcRuntime.setVariant(next);
        const after = GameModel.contractHash();
        console.log('RobotQuest: вариант ' + next + ' (профиль ' + r.context.profile + ') — contract ' +
            (before === after ? 'не изменился' : 'ИЗМЕНИЛСЯ (ошибка!)') + ' ' + after);
        this.showVariant();
        return r.context;
    }

    showVariant() {
        const el = UI.get('profile');
        const ctx = PlayArcRuntime.context();
        if (el && ctx) el.setText(ctx.profile + '  ·  ' + ctx.variant);
        const button = UI.get('visual');
        if (button && ctx) button.setText('Visual: ' + ctx.profile);
    }
}

Game.ROBOT_ID = 'robot';
Game.AUTOSAVE_SEC = 20;
