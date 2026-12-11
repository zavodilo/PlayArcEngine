# ArcEngine — roadmap публичного AI-native набора

> **Правила работы с задачами (заявка → готово, аренда 24 ч):**
> 1. **Сначала заявка (claim), потом работа.** До начала работы над задачей отметь её как `[~]` с датой и временем взятия (UTC) и исполнителем отдельным коммитом и запушь в репозиторий, только после этого приступай к её выполнению.
> 2. **Готово = протестировано + отмечено в коммите.** Когда задача выполнена и протестирована (все проверки зелёные), отметь в роадмапе `[x]` с результатом и укажи в сообщении коммита, что задача сделана.
> 3. **Аренда 24 часа.** Задачи, которые взяты в работу (`[~]`), но за сутки не сделаны, нужно брать заново в работу (обновить дату/время и исполнителя), так как задача явно не будет закончена прежним исполнителем и не должна блокировать работу.

Цель: публичный MIT-проект — набор для 3D-игр в браузере, в котором ИИ-агенты (Claude Code, Codex, Cursor и любые, читающие стандартные точки входа) являются первоклассными пользователями: находят скиллы без инструкций, правят сцену через семантический API и проверяют себя headless-рендером.

`ArcEngine (MIT)
├── AI-native semantic API + edit transactions (фаза B)
├── deterministic headless + visual verification (фаза B)
├── agent skills: свои + движковые  (фаза A)
├── CLAUDE.md / AGENTS.md / agent-manifest.json (фаза A)
├── свой editor                   (есть)
├── свой scene format             (есть)
├── свой zero-npm build           (есть)
└── PlayCanvas Engine 2 (MIT)
    └── движковые скиллы @playcanvas/skills (MIT, вендор)
`

## Текущее состояние (после PR #1–#5, main)
  * Движок перенесён с Babylon.js 9.26 на PlayCanvas 2.22 (`libs/playcanvas.min.js`, UMD, WebGL2): toon-чанки `StandardMaterial` (цветные тени, полосы, rim), чернильные рёбра, inverted-hull контур, слои WORLD/OVERLAY/ACTOR, тени directional light.
  * Координатное соглашение: мир движка — зеркало карты по X (левосторонний PlayCanvas против правосторонней карты); игровая математика осталась в координатах карты (скилл `world3d`).
  * Фаза A (база, PR #3): sync-skills и точки входа агентов (`.claude/skills/`, `.agents/skills/`, `.cursor/rules/`, `AGENTS.md`), вендор `@playcanvas/skills` **v0.3.0**, NOTICE/README.
  * Фаза B (база, PR #4): `Scene.spawn/move/remove/query/inspect/follow/manifest` + `js/core/SceneSchema.js` (GENERATED), контрактные тесты, headless-сессия агента.
  * Фаза C (база, PR #5): `create-arcengine` (стартеры kit/empty/survival, npm bin, zero deps).
  * Ниже — ДЕЛЬТА к базе: фаза A+ (`agent-manifest.json`), фаза B+ (транзакции `Edit.*`, `Kit.*`/`UI.*`/`Asset.*`, `Scene.seed`, профили check `--render/--visual/--all`, visual gate).

## Лицензии и атрибуция
Компонент  | Лицензия  | Использование
--- | --- | ---
ArcEngine (этот репозиторий)  | MIT (`LICENSE`)  | основа
PlayCanvas Engine 2  | MIT  | `libs/playcanvas.min.js`, бинарно в репозитории
create-playcanvas  | MIT  | образец упаковки скиллов и скаффолда (фаза A/C), код не копируется
@playcanvas/skills  | MIT  | вендор engine-скиллов (фаза A), версия пинится
Вендоренные части сохраняют свои LICENSE-файлы рядом (`libs/PLAYCANVAS_LICENSE`, `claude/skills/vendor/playcanvas/LICENSE`); упоминания — в NOTICE (фаза A). Ничего GPL/proprietary в цепочке нет; публичная публикация набора совместима со всеми тремя лицензиями при сохранении copyright-строк и текста лицензий.

## Фаза A — мульти-агентная упаковка скиллов
Перед упаковкой скиллов фиксируется машинный контракт агента: `agent-manifest.json` содержит версию API, карту скиллов, точки входа и команды проверки. `CLAUDE.md` остаётся человекочитаемой картой, а `agent-manifest.json` — источником машиночитаемых возможностей.
Канон скиллов остаётся в `claude/skills/` (имена без точки: веб-загрузка GitHub не пропускает dot-папки). Появляется генерация копий для агентов:
  * `tools/sync-skills.mjs`: из канона + вендора собирает `.claude/skills/` (Claude Code, нативный Skill-tool), `.agents/skills/` (Codex, Cursor, прочие по emerging-конвенции create-playcanvas), `.cursor/rules/arcengine.mdc`, корневой `AGENTS.md` (кросс-агентная точка входа: инварианты, проверки, карта скиллов).
  * Вендор `@playcanvas/skills` v0.3.0 (MIT, уже в main) — engine-слой дополняет скиллы набора (графика, эффекты, соглашения движка); свои скиллы приоритетнее при коллизиях имён.
  * `tools/check.mjs`: шаг «копии синхронны канону» (по образцу CI create-playcanvas); правка канона без regen — провал проверки.
  * Инвариант 9 уточняется: «Skill-инструмент теперь видит скиллы; CLAUDE.md остаётся картой для человека и агентов без нативной поддержки скиллов».
  * NOTICE + раздел «AI-native» в README/CLAUDE.md.
Критерий готовности: `node tools/check.mjs --all` зелёный; Claude Code обнаруживает скилл через Skill-tool; Codex-совместимый агент находит `AGENTS.md` и `.agents/skills`; headless-рендер игры и редактора без ошибок; `agent-manifest.json` соответствует канону скиллов и API.

## Фаза B — семантический AI-API, манифест сцены и проверяемый агентский цикл
Агент не должен знать `pc.*`: поверх кита появляется тонкий декларативный слой (`js/AgentAPI.js` или подобное):
  * `Scene.spawn(model, opts)` (контракт из main: model — литерал `assets/…`, opts — kind/x/y/h/heading/rot/scale/clip), `Scene.move/remove/query`, `Scene.inspect()` — диагностика (обёртки Debug3D.lint/bench + состояние объектов). `Scene.inspect()` поддерживает фильтры по id/kind/области и возвращает состояние, предупреждения и ошибки.
  * Операции сцены и игры идемпотентны и сериализуемы в журнал правок. Для составных AI-правок появляется `Edit.begin/add/update/remove/commit/rollback`, чтобы частично применённая правка никогда не оставляла сцену в неопределённом состоянии.
  * Помимо `Scene.*` появляется минимальный generic API игрового цикла, UI и ассетов без обращения к `pc.*`: `Kit.*` (state, frame-хуки, time/dt/fps — имя `Game.*` сознательно не используется: каждая скаффолднутая игра определяет собственный `class Game` в `js/Game.js`, глобальный `Game` столкнулся бы с ней), `UI.query/patch/add/remove/get` (расширение канонического `UI`), `Asset.preload/list/loaded`.
  * Машинно-читаемый манифест сцены: JSON-схема поверх `Objects.js`/`UILayout.js`/`Constants.js` (имена, типы, диапазоны из `_utils/editor/schema.js`), чтобы агент валидировал правки до рендера; редактор и игра читают тот же канон.
  * Детерминированность: `Scene.seed(n)` задаёт PRNG агентских операций (`Scene.random()`); стартеры пользуют только его, не `Math.random`. Рельеф сеется константой `TERRAIN_NOISE_SEED` (правится редактором) и от `Scene.seed` не зависит — visual-тесты фиксируют viewport 1280x720 и seed сценария.
  * Проверка строится в несколько уровней: unit/contract tests без 3D + headless-сценарий «агент правит сцену → запуск → console/errors → Debug3D.lint» + screenshot/visual smoke checks для камеры, видимости и критичных UI.
  * `tools/check.mjs` получает профили `--types`, `--tests`, `--skills`, `--render`, `--visual`, `--all`; базовый `check` остаётся быстрым, а `--all` является обязательным релизным gate. `--render`/`--visual` вызывают `tools/headless-gate.mjs`, которому нужен puppeteer: это dev-only зависимость окружения проверки (node_modules/NODE_PATH), а не рантайма набора; без неё gate возвращает код 2 с инструкцией, и `--all` в релизном окружении обязан упасть.
Критерий готовности: пример сессии агента (spawn 10 врагов, поставить клип, изменить UI, прогнать lint и visual smoke) проходит headless без ручных правок `js/`; в случае ошибки составная правка откатывается.

## Фаза C — публичный скаффолд `create-arcengine`
  * CLI по образцу create-playcanvas, но без Vite/npm в рантайме набора: копия набора + скиллы + стартеры (пустая сцена, top-down survival-заготовка из примера Game.js); флаги `--no-skills`, `--starter`.
  * Рантайм-инвариант не меняется: ноль runtime npm-зависимостей, классические `<script>`, `libs/playcanvas.min.js` локально; npm допустим только в инструментарии скаффолда. Инструментарий может использовать npm cache/`npx`, если это явно задокументировано.
  * Релиз-канал: zip-архив сборки (есть) + npm-пакет скаффолда (опционально).

## Не-цели (осознанные отказы)
  * Не переезжаем на Vite/TypeScript-шаблоны create-playcanvas: ниша набора — vanilla JS без сборки; TS остаётся проверкой по JSDoc.
  * Не поддерживаем WebGL1: PlayCanvas 2 — WebGL2-only.
  * Не форкаем движок: только вендоринг релизных файлов (`libs/`), апгрейд = новая пара файлов
    * прогон check/рендера.
  * Не дублируем редактор PlayCanvas Editor: свой редактор — часть ДНК набора (пишет код-файлы, а не бинарные сцены).

## Риски и их страховки
Риск  | Страховка
--- | ---
апстрим PlayCanvas ломает якорь чанков toon-шейдера  | `ArcToon.register` молча деградирует до обычных теней + тест-маркер в check; версия движка пинится файлами в `libs/`
расходимость канона и копий скиллов  | шаг sync-проверки в `tools/check.mjs` + `agent-manifest.json`
агент ломает сцену через прямой `pc.*`  | API gate: игровой код не требует `pc.*`; lint/grep/check и контрактные тесты ловят обход semantic API
частично применённая AI-правка  | транзакции `Edit.commit/rollback` + журнал операций
недетерминированный headless/visual test  | фиксированный seed, viewport и набор ассетов; шум/процедурность привязаны к seed
ошибка, незаметная по lint  | screenshot/visual smoke + console/error gate
лицензионная чистота вендора  | LICENSE-файлы рядом с вендором + NOTICE; версии пинятся коммитом

## Порядок работы
Каждая фаза — отдельная ветка и PR в `main`; до мерджа: для обычной разработки `node tools/check.mjs`, для release/PR gate `node tools/check.mjs --all`; headless-рендер игры и редактора без ошибок консоли, visual smoke зелёный, скиллы/CLAUDE.md/`agent-manifest.json` обновлены в том же PR. В PR должен быть приложен краткий evidence: команды, seed/viewport и результаты проверок.

## Сверка внешнего ревью (2026-09-19) и фазы D/E

Ревью писалось без свежего checkout, поэтому часть «отсутствующего» уже была в main или в
PR #6–#8. Статусы пунктов ревью:

| Пункт ревью | Статус |
|---|---|
| 2, 3, 4, 6 (semantic API, transactions, inspect, seed) | в main/PR #4, #7: `Scene.*`, `Edit.*`, `Scene.journal()`, `Scene.seed/random` |
| 4 расширенный (фильтры inspect: kind/name/area, entities/camera/warnings) | PR #9 |
| 5 (schema contract) | в main: `js/core/SceneSchema.js` + валидация до кадра (PR #4, #7) |
| 7 (headless gate + машинный отчёт) | PR #7 (gate), PR #9 (`--json=FILE` + скриншоты в отчёте) |
| 8 (visual assertions: assertVisible/assertInFrame/assertPosition/capture) | PR #9 (`Debug3D.assert*`, `capture()`) |
| 17 (agent-manifest.json) | PR #6 |
| 18 (cross-platform CLI) | PR #8 (`tools/arc.mjs`, `.bat`/`.sh`) |
| 10 (map/render coordinates) | **сделано**: `World3D.mapToRender/renderToMap` (алиасы над `Coords.toEngine(toMap)`) + scope-гейт `tests/coords-mirror.test.mjs` — зеркало выводится только в `Coords.js`/`World3D.js`, ручное `-x` в игре валят тесты (apigate тоже запрещает) |
| 19 (security editor server) | PR #9: аудит + hardening (dot-paths 403, 400 bad JSON, 413 везде, drain без обрыва соединения) + `tests/editor-security.test.mjs` |
| 20 (операционный журнал) | в main/PR #7: `Scene.journal()` |
| 1, 9, 11, 12, 13, 14, 22, 23, 24 (split World3D, editor-as-client, FBX→GLB, ECS, physics, input, perf budget, license scanner) | фазы D/E ниже; perf budget (23) — **сделано**, см. «Фаза D» |

Порядок ревью («semantic до упаковки») принят ретроспективно как принцип: упаковка (A/C)
ушла первой только потому, что semantic-база (B) была следом; все будущие фазы идут в
порядке API → verification → AI → scaffold.

### Фаза D — semantic extensions и machine-ops
  * `Input.*`: `isDown(action)`, `mousePosition()`, `pointerWorld()` — единый контракт ввода
    для игр и агентов вместо `addEventListener` в каждой игре.
  * ✅ `js/core/Physics.js`: пространственные запросы без pc.* — `raycast()`, `lineOfSight()`,
    `overlap(area)`, `near()`, `distance(a, b)` / `distance3()`, `blocked(x, z)`
    (сделано 2026-09-29 @arena-playtest; `tests/physics.test.mjs`, 9 случаев).
    Слой читает только `WorldMap` — тот же источник, на котором настаивает
    `WorldMap.heightAt` («3D — это вид, логика не спрашивает высоту у рендерера»), поэтому
    запросы ведут себя одинаково во всех трёх профилях. Точечные запросы карта уже давала
    (`blocked`, `heightAt`, `zonesAt`, `triggersAt`), а `findPath` отвечал «как дойти»;
    не хватало ровно луча и области — того, что нужно выстрелу, видимости и подбору.
    Шаг марша по умолчанию — ПОЛТАЙЛА, и это не мелочь: два соседних отсчёта не могут
    перешагнуть стену в один тайл, поэтому тонкая стена на пологой диагонали не
    пропускается, а точка попадания приходится на её ближний край, а не на середину
    (тест краснеет, если шаг сделать полным тайлом). Отсутствующая карта бросает
    исключение вместо «не заблокировано» — иначе ИИ молча проходил бы сквозь стену;
    элемент без читаемой позиции попадает в `skipped`, а не считается «снаружи».
    Файл внесён в `CODE_FILES`, `PIPELINE` и `AGENT_FACING`, поэтому его покрывают и гейт
    совпадения списков, и запрет `pc.*` в агентском коде.
  * `World3D.mapToRender/renderToMap` как публичный API + тест, что engine-слой — единственное
    место с зеркалированием. — **сделано**: `mapToRender(m)`→`[px,py,pz]`, `renderToMap(px,py,pz)`→`{x,y,h}` (алиасы
    над `Coords`, тот же ответ по построению); `tests/coords-mirror.test.mjs` (консистентность + scope-гейт).
  * `Debug3D.stats()` машинно: fps, frame time, draw calls, triangles, materials, entities,
    textures; `node tools/check.mjs --performance` с budget-файлом
(`{ maxDrawCalls, maxTextureMB, maxTriangles }`) — агент видит цену своих 300 деревьев. — **сделано**:
    `Debug3D.stats(view?, {frame?})` (бюджетные строки drawCalls/textureMB + triangles из цензи; fps/frameMs
    только репортятся — software GL), `Debug3D.budgetBreaches(stats, budget)` (чистый вердикт «drawCalls N > M»),
    `tools/perf-budget.json` (калиброван по замеру сэмпла: 235 draws/кадр, 163390 triangles, 5.4 MB → лимиты
    700/400000/64, ~1.5x), гейт `check.mjs --performance` (в `--all`, JSON-отчёт `performance`); юниты
    `tests/debug3d.test.mjs`, каноны `claude/skills/{world3d,verify}`.
  * ✅ `tools/notices.mjs`: сканер цепочки лицензий → генерация `THIRD_PARTY_NOTICES.md`;
    проверка в `check.mjs` (сделано 2026-09-28 @arena-playtest). Канон — `NOTICE`; сканер
    обходит вендоримые корни `libs/` и `claude/vendor/`, требует, чтобы каждый файл был покрыт
    объявленным путём (точным или каталогом — `claude/vendor/playcanvas/` накрывает поддерево),
    проверяет существование лицензионных файлов и свежесть сводки. Шаг `цепочка лицензий (drift)`
    живёт во флаге `--skills`, то есть в дефолтном прогоне `check.mjs`. Первая же находка
    сканера: `libs/simplex-noise.d.ts` лежал в репозитории, но в `NOTICE` объявлен не был.

### Фаза E — архитектурная глубина
  * Разделение `World3D` на Renderer / Scene / Camera / Lighting / Picking + RenderStyle
    (Toon / Outline / Shadows): агент меняет lighting, не трогая lifecycle рендера.
  * Editor как API-клиент Arc API: человеческие, AI- и редакторские правки идут через один
    semantic layer (сейчас редактор правит записи напрямую — это его канон, но контракт
    должен стать общим).
  * FBX → GLB: конвертация ассетов набора, затем деградация собственного FBX-парсера до
    тонкого adapter'а glTF (Model3D: load/instantiate/animation/dispose).
  * Минимальная semantic ECS-модель поверх компонентов: `Entity.add('Health'|'EnemyAI', …)`
    без копирования ECS движка; аудио и навигация — по потребности игр.

## Фаза F — Unified Visual Pipeline: Profile + Variant (реализовано)

Цель фазы: разработчик создаёт игру ОДНОЙ семантической моделью, не привязанной к способу
визуализации, и переключает её между пятью визуальными профилями без переписывания.

```
ONE GAME MODEL (js/GameSpec.js)
   ├── PROFILE   тип представления (manifest/render-profiles.json -> RenderProfiles.js)
   │             2d | 2.5d | isometric3d | lowpoly3d | full3d
   └── VARIANT   конкретное представление проекта (presentation/variants/<id>.json)
```

Сделано (PR «Unified visual pipeline» + «Verification»):
  * Физическое разделение слоёв: `js/engine/` (единственное место с `pc.*`), `js/core/`
    (семантика: Coords x/y/z, Entity со стабильными id, World/WorldMap с клетками/зонами/
    триггерами/навигацией, GameModel с правилами/системами/`gameplayHash`, Input с каноническими
    осями, GameAudio-кью, Save без профиля внутри), `js/presentation/` (AssetRegistry ролей с
    фолбэк-цепочками и генерируемыми заглушками, Variant, RenderProfile, Migration, Camera,
    Lighting, GameAnimation, VisualEntity, PlayArcRuntime), `js/profiles/<id>/profile.js`.
  * Машинные контракты: `manifest/render-profiles.json` (+ game/asset/migration/variant-schema),
    генераторы `tools/render-profiles.mjs` и `tools/variants.mjs` (project.json, Variants.js,
    presentation/profiles/*.json) с drift-проверками в `check.mjs`.
  * Миграции: транзакция из 16 шагов со снапшотом, `Migration.verify` (id/координаты/правила/
    мир/схема сохранений), rollback, `VisualMigrationJournal`; конверсия НЕдеструктивна.
  * Движок: ортографическая проекция в CameraController, Sprite2D (экранно-ориентированные
    квады, свой слой с SORTMODE_CUSTOM, атлас-фреймы, canvas-заглушки), Camera3D, Lighting3D
    (оверрайды World3D.cfg), Visual3D (бэкенд: биндинги -> спрайты/модели/примитивы, мир),
    капсула в Procedural3D, presentation-only suppress у Location3D.
  * Один рантайм — много инстансов: `arc run --all`, `/?project=…&variant=…`, пять вкладок над
    одним деревом исходников; `PlayArcRuntime.context()` несёт project/variant/profile/хеши.
  * Редактор: вкладка Profile (проект/профиль/вариант раздельно, живой предпросмотр варианта,
    Preview/Apply миграции, Create all variants; сервер: /api/save-variant(s), /api/save-journal,
    /api/regenerate-variants).
  * Проверки: `tools/profile-matrix.mjs` (матрица профилей и конверсий без браузера),
    `headless-gate.mjs --variants` (пять инстансов в настоящем браузере, скриншот на профиль),
    тесты `core-model`, `variants`, `pipeline-layers` (гейт на `pc.*` вне `js/engine/`).
  * AI-слой: скиллы `render-profile` (оркестрация), `visual-migration`, `visual-variants`,
    `2d`, `2.5d`, `isometric3d`, `lowpoly3d`, `full3d`, `asset-representation`, `camera`,
    `lighting`, `materials`, `animation`; фундаментальный принцип в генерируемом `AGENTS.md`
    и `.cursor/rules`; `renderProfiles` + новый API в `agent-manifest.json`.

Критерий готовности фазы выполнен: сценарии A–F (создать 2D → 2.5D → isometric → lowpoly →
full3d → снова 2D без бэкапа) и «критический архитектурный тест» (создать игру, три варианта,
запустить одновременно, изменить gameplay — все варианты получили изменение, изменить один
вариант — остальные не изменились, конвертировать вариант — исходный жив) прогоняются командами
`node tools/check.mjs --profiles` и `node tools/arc.mjs run --all`.

## Дельта-задачи (агентские сессии; правила заявок — в шапке)

- [x] E-9 RuntimeContext обязан отражать активный вариант после конверсии: `Variant.activate` меняет сцену, но контекст инстанса остаётся прежним. — взято: 2026-12-11 19:22 UTC @zavodilo-agent4 (arena.ai).
  Обоснование (замер живым браузером на стартере robot, E-7): `Migration.convert({source:'robot-quest-2d', profile:'full3d', target:'probe-cinematic'})` коммитится, сцена перепрезентуется (`bindings {model:1, primitive:5}`, камера `perspective/thirdPerson`, свет `realistic`), НО `PlayArcRuntime.context()` продолжает отдавать `{variant:'robot-quest-2d', profile:'2d', url:'/?…variant=robot-quest-2d'}`. Причина: контекст обновляет только `PlayArcRuntime.setVariant()`, а `Variant.activate()` (его зовут Migration, редактор и `RenderProfile.set`) — нет. Контекст — это то, чем агент, CLI, редактор и HUD (`Game.showVariant`) узнают, что именно показывает инстанс; после конверсии он врал бы о профиле и ссылке.
  План: (1) `js/presentation/Runtime.js` — `_noteVariant(id)`: обновляет поля контекста (variant, profile, url, gameplayHash, contractHash) БЕЗ повторной активации; `setVariant` использует его; (2) `js/presentation/Variant.js` — `activate()` зовёт `PlayArcRuntime._noteVariant(id)`, когда рантайм запущен (guarded typeof, чтобы headless-модель без рантайма не падала); (3) тесты: после `Migration.convert` контекст равен целевому варианту/профилю/URL, после `Variant.activate` — тоже, `setVariant` не регрессировал, headless без старта рантайма не падает.
  ЗОНА ПРАВОК: `js/presentation/Runtime.js`, `js/presentation/Variant.js`, `tests/runtime-launch.test.mjs`, `ROADMAP.md`. НЕ трогаю: `libs/`, движок, профили/варианты/скиллы, редактор, стартеры.
  **СДЕЛАНО 2026-12-11 19:29 UTC @zavodilo-agent4.** Реализовано по плану, все 3 пункта.
  (1) `PlayArcRuntime._noteVariant(id)` — только буккипинг контекста (variant, profile, url,
  gameplayHash, contractHash, requestedVariant, warnings), без повторной активации;
  `setVariant()` теперь использует его (дублирование убрано).
  (2) `Variant.activate()` зовёт `_noteVariant`, когда рантайм запущен (guarded `typeof` +
  `started`): конверсия (`Migration.convert`), выбор варианта в редакторе и
  `RenderProfile.set` больше не оставляют контекст с прежним профилем/ссылкой.
  (3) `tests/runtime-launch.test.mjs` +2 теста: после `Migration.convert` контекст равен
  целевому варианту/профилю/URL и contractHash не изменился; `Variant.activate` и
  `setVariant` тоже обновляют контекст; активация без запущенного рантайма безопасна
  (headless-модель, context() === null, без падения).
  ЗАМЕР ЖИВЬЁМ (стартер robot, swiftshader 1280×720): до фикса после конверсии 2d→full3d
  контекст отдавал `robot-quest-2d / 2d`; после — `probe-cinematic / full3d`,
  url `/?project=robot-quest&variant=probe-cinematic`, сцена `{model:1, primitive:5}`,
  камера perspective/thirdPerson, свет realistic, консоль чистая.
  ГЕЙТЫ: `node tools/check.mjs --all` — EXIT 0, «Всё прошло.», **209 tests**, матрица
  профилей, 5 вариантов в живом браузере, сторож камеры редактора, перф breaches=[].

- [x] E-8 Презентация обязана следовать за моделью в кадре: динамические сущности (спавн, подбор, смерть) сейчас не появляются и не исчезают. — взято: 2026-12-11 19:33 UTC @zavodilo-agent4 (arena.ai).
  Обоснование: `VisualEntity.sync()` вызывается РОВНО из одного места — `RenderProfile.apply()` (шаг 'visuals'). `Visual3D.update(dt)` каждый кадр только переставляет уже созданные объекты (`_place`), а `GameModel.add/remove` меняют модель молча. Следствие: игра, которая спавнит врагов, поднимает оружие или убирает подобранное, получает рассинхрон — логическая сущность есть, визуала нет (и наоборот). Обходные путиtoday: дёрнуть `RenderProfile.apply()` целиком (камера/свет/мир заново — дорого и крадёт камеру) или лезть в `VisualEntity.bind/unbind` из геймплея (нарушение слоя). Стартер `survival` поэтому спавнит волны через `Scene.spawn` мимо семантической модели. Без этого фикса любая динамическая игра на семантическом слое (включая стартер robot из E-7 и DoD §52) не может работать честно.
  План: (1) `js/core/GameModel.js` — счётчик `revision` (инкремент в `add`/`remove`, сброс в `boot`/`reset`): дешёвый признак «состав модели изменился»; (2) `js/presentation/VisualEntity.js` — `syncIfChanged(opts)`: сравнивает `GameModel.revision` и активный профиль/вариант с последним синком, при изменении вызывает `sync()` и возвращает отчёт, иначе null (два сравнения на кадр); (3) `js/engine/Visual3D.js` — в `update(dt)` звать `VisualEntity.syncIfChanged()` ДО перестановки объектов, чтобы и игра (`main.js`), и редактор (`Lab.tick`) получали это автоматически; (4) тесты: новая сущность появляется в биндингах после кадра без `RenderProfile.apply`, удалённая — исчезает, ревизия не растёт от чтения, повторный кадр без изменений не пересинхронизирует (счётчик синков).
  ЗОНА ПРАВОК: `js/core/GameModel.js`, `js/presentation/VisualEntity.js`, `js/engine/Visual3D.js`, `tests/core-model.test.mjs` (или новый `tests/visual-sync.test.mjs`), `ROADMAP.md`. НЕ трогаю: `libs/`, профили/варианты/скиллы, редактор, стартеры (E-7 отдельно).
  **СДЕЛАНО 2026-12-11 19:44 UTC @zavodilo-agent4.** Реализовано по плану, все 4 пункта.
  (1) `GameModel.revision` — счётчик состава модели: инкремент в `boot`, `reset`, `add`,
  `remove`; чтение, запись `logic` и `gameplayHash()` его не трогают (проверено тестом).
  (2) `VisualEntity.syncIfChanged(opts)` — сравнивает revision + профиль + вариант + число
  сущностей с `_lastSync`; при изменении зовёт `sync()` и возвращает отчёт, иначе null.
  `sync()` запоминает `_lastSync` и считает `syncs` (счётчик реальных синков).
  (3) `Visual3D.update(dt)` зовёт `VisualEntity.syncIfChanged()` ДО цикла `_place` — и игра
  (`main.js`), и редактор (`Lab.tick`) получают это автоматически, без правок их циклов.
  (4) `tests/visual-sync.test.mjs` — 5 тестов: ревизия только от add/remove; спавн доходит до
  биндингов без `RenderProfile.apply()` и не пересинхронизируется на тихом кадре; удаление
  (подобранный предмет) убирает биндинг; переключение варианта презентует один раз, кадровый
  хук не дублирует; статический сторож порядка «follow → place» в `Visual3D.update`.
  ЗАМЕР ЖИВЬЁМ (swiftshader 1280×720, вариант 2d): до кадра `{bindings:2, objects:2, syncs:1,
  rev:1}`; `GameModel.add(probe_spawn)` → через кадр `{bindings:3, objects:3, syncs:2, rev:2,
  engineObj:true}`; `GameModel.remove(probe_spawn)` → `{bindings:2, objects:2, engineObj:false}`;
  консоль чистая. То есть сущность появляется и исчезает и в модели, и в сцене PlayCanvas.
  ГЕЙТЫ: `node tools/check.mjs --all` — EXIT 0, «Всё прошло.», **207 tests**, types игры и
  редактора, матрица профилей и 9 конверсий, headless render/visual/variants/performance,
  сторож камеры редактора зелёный, перф-бюджет breaches=[].

- [x] E-7 Стартер `robot` — игра из Definition of Done (§52 ТЗ): робот, враги, оружие, квесты, инвентарь, прогрессия и сейв на ОДНОМ Game Model с пятью вариантами. — взято: 2026-12-11 19:24 UTC @zavodilo-agent4 (arena.ai).
  Обоснование: пайплайн собран и доказан (proof 12/12, матрица, 5 вариантов в браузере), но sample-проект набора — витрина из двух сущностей (character + mill), а стартеры `empty`/`survival` несут либо пустую модель (`entities: []`), либо волны на Scene-записях. Definition of Done ТЗ требует ровно другого: «Create a game about a robot fighting enemies, collecting weapons and completing quests … create all five visual variants … one Master Project, one shared Game Model … validate and launch all five». Сейчас такой игры в наборе нет: агенту нечего показать пользователю как готовый результат §52, а проверка «квесты/бой/инвентарь/прогрессия переживают конверсию» гоняется на модели без этих систем.
  План: (1) `scaffold/starters/robot/js/GameSpec.js` — id `robot-quest`: сущности со стабильными id (`robot`, `enemy_001..003`, `weapon_pistol`, `door_001`, `crate_001`), мир с комнатами/стенами/лутом/триггером/спавнами, правила (бой, дальность, квесты, энергия, подбор, опыт), системы (input, movement, combat, enemy-ai, pickups, quests, progression, animation, hud), сцены (gameplay, main-menu 2d, map isometric3d, inventory 2d), реестр ролей с вариантами на все 5 профилей, UI-определение, audio cues, input actions, progression, saveState; (2) `js/Game.js` стартера — только семантический слой (Input.axis/World.blocked/GameAnimation/GameAudio/Save/UI/GameModel.system), бой/ИИ/подбор/квесты/опыт/автосейв; (3) `js/UILayout.js` + `js/Objects.js` стартера; (4) `tools/create-arcengine.mjs` — оверлей стартера копирует и `assets/` (если есть), список стартеров пополняется `robot`, STARTER.md описывает его; (5) сгенерированные 2D-плейсхолдеры `scaffold/starters/robot/assets/visual/2d/*.png` (`tools/placeholder.mjs`, node:zlib, ноль зависимостей); (6) `tests/scaffold.test.mjs` — скаффолд robot проходит СВОЙ check.mjs, `validate --all` даёт 5 ok, proof проходит, квест/бой/инвентарь переживают конверсию 2d→full3d (ids/contract/saveSchema те же); (7) README/USER_GUIDE — стартер упомянут.
  ЗОНА ПРАВОК: `scaffold/starters/robot/**`, `tools/create-arcengine.mjs`, `tests/scaffold.test.mjs`, `README.md`, `USER_GUIDE.md`, `ROADMAP.md`. НЕ трогаю: `js/` кита, `libs/`, движок, профили/варианты sample, скиллы (regen не нужен), редактор.
  **СДЕЛАНО 2026-12-11 19:47 UTC @zavodilo-agent4.** Реализовано по плану; зона правок
  расширена двумя пунктами, без которых стартер не был бы честным: `tests/apigate.test.mjs`
  (новый стартер обязан проходить тот же API-гейт) и `claude/skills/visual-variants/SKILL.md`
  (+ regen копий) — агент должен находить готовый DoD-пример, а не изобретать layout.
  (1) `scaffold/starters/robot/js/GameSpec.js` — id `robot-quest`: 7 сущностей со стабильными id
  (`robot`, `enemy_001..003`, `weapon_pistol`, `door_001`, `crate_001`), логическая карта
  32×32 (комнаты, стена-разделитель с дверным проёмом, лут, вода, триггер выхода, 4 спавна,
  2 зоны), 7 правил, 9 систем, 4 сцены (gameplay; main-menu 2d; map isometric3d; inventory 2d),
  реестр из 8 ролей с вариантами на все 5 профилей, одно UI-определение (7 элементов),
  4 audio cue, 7 input actions, прогрессия с 3 квестами, save schema v1.
  (2) `js/Game.js` — только семантический слой: Input.axis/pressed/on, World.blocked/
  triggersAt/setTileWorld, GameModel.system/need/find/param/remove/progression,
  GameAnimation.play, GameAudio.at/play, Save.save/load, UI.get, Coords. Бой с кулдауном и
  уроном от оружия, ИИ (aggro/chase/contact), подбор (пистолет исчезает из модели И из сцены —
  E-8), квесты (kills/weapons/exit), опыт/уровни/unlocks, дверь открывается по квесту,
  автосейв, тосты, переключение варианта клавишей V с проверкой contractHash.
  (3) `js/UILayout.js` и `js/Objects.js` записаны ФОРМАТТЕРАМИ РЕДАКтора (`formatUI`/
  `formatObjects` из `_utils/editor/save.mjs`) — байт-в-байт как сохраняет редактор (тесты
  формата иначе падают в скаффолде); Objects.js пуст намеренно: сущностями владеет модель.
  (4) `tools/create-arcengine.mjs`: стартер `robot` в списке, оверлей копирует и `assets/`
  стартера (рекурсивно), STARTER.md описывает игру и управление.
  (5) 2D-арт: 5 PNG-заглушек (`robot.png` 4 кадра, `enemy.png` 2 кадра, weapon-pistol/door/
  crate) сгенерированы `tools/placeholder.mjs` (node:zlib, ноль зависимостей).
  (6) Тесты: `tests/robot-starter.test.mjs` (6) грузует НАСТОЯЩИЙ Game.js стартера в headless-
  пайплайн и играет: загрузка 7 сущностей/9 систем/5 вариантов, подбор (инвентарь + исчезновение
  из модели и сцены), бой (смерть дрона, kills, xp, прогресс квеста, ответный урон), зачистка
  комнаты (3 kills → квест → дверь открыта → логическая карта пропускает), DoD-конверсия
  2d→full3d (новый вариант, исходный выжил, ids/contract/saveSchema/kills/xp/quests/inventory
  байт-в-байт, спрайты сменились на model/primitive, сейв из 2D читается в 3D, бой работает
  после конверсии), статический гейт (нет pc.*, нет Math.random, нет ветвлений по профилю).
  `tests/scaffold.test.mjs` +1: скаффолд robot проходит СВОЙ check.mjs, `validate --all` даёт
  5 ok, `proof --json` ok с conversionNonDestructive и gameplayFilesChanged 0, арт на месте.
  `tests/apigate.test.mjs`: Game.js/GameSpec.js/Objects.js стартера в списке гейта.
  (7) README + USER_GUIDE: стартер описан, команды run --all / validate --all / proof,
  управление, объяснение «одна модель — пять картинок» и замена заглушек без правок gameplay.
  ЗАМЕРЫ ЖИВЬЁМ (swiftshader 1280×720, скаффолд robot-quest): все 5 вариантов в браузере —
  2d `{sprite:7}` orthographic/topdown flat (100 цветов) · 2.5d `{billboard:5,model:1,
  primitive:1}` orthographic/isometric stylized (151) · isometric3d `{model:1,primitive:6}`
  orthographic/isometric (112) · lowpoly3d perspective/thirdPerson lowpoly (119) · full3d
  perspective/thirdPerson realistic (130); HUD 12 элементов, консоль чистая, сторож камеры
  редактора ok. Игровая сессия: подбор пистолета (инвентарь pistol+cell, сущность и биндинг
  исчезли), убийство дрона (kills 1, xp 125, level 2, квест 1/3), сейв в 2D → конверсия в
  full3d (`probe-cinematic`) → состояние и contract/saveSchema идентичны, сейв загрузился,
  кадр живой (125 цветов), консоль чистая.
  ГЕЙТЫ: `node tools/check.mjs --all` — EXIT 0, «Всё прошло.», **216 tests**, types игры и
  редактора, skills-sync 36, манифест, drift профилей/вариантов, лицензии, матрица профилей и
  9 конверсий, headless render/visual/variants/performance (breaches=[]). В скаффолде robot:
  свой `check.mjs` зелёный, `headless-gate --render --visual --variants` зелёный.

- [x] E-6 «Игровая камера» редактора обязана показывать камеру ВАРИАНТА, а не констант: превью 2D/изометрии в редакторе сейчас перспективное. — взято: 2026-12-11 19:02 UTC @zavodilo-agent4 (arena.ai).
  Обоснование (замер живым браузером, редактор, swiftshader 1280×720): `ProfilePanel.setVariant('arcengine-sample-2d')` меняет профиль (`RenderProfile.id() === '2d'`), свет (`flat`) и биндинги (`{sprite: 2}`), но `Camera.params()` остаётся `perspective/thirdPerson` — и для 2d, и для isometric3d, и для full3d. Причина: редактор намеренно не крадёт камеру (`RenderProfile.apply({skipCamera: true})` — правильно для свободной камеры), однако режим «Game camera» (`Lab.setCameraMode('game')`) обещает «ровно стартовый кадр игры» и делает только `camera.home()` по КОНСТАНТАМ `CAMERA_*`, минуя конфиг варианта. Итог: §28/§29/§36 ТЗ (редактор показывает Profile/Variant и даёт живое превью) выполнены наполовну — пользователь выбирает 2D-вариант и видит перспективу, то есть превью врёт о том, что запустится в игре.
  План: (1) `_utils/editor/lab.js` — `setCameraMode('game')`: `camera.home()` (сброс цели/зума по константам) затем НОВЫЙ `applyVariantCamera()` (семантический `Camera.applyConfig(Variant.effective(current).camera)` → backend → `Camera3D.apply`: проекция, орто-высота, ориентация, лимиты, follow); `setCameraMode('free')` возвращает редакторскую перспективу (`projection='perspective'`, `applyConstants()`, `_applyProjection()`, `home()`); (2) `_utils/editor/profile-panel.js` — `setVariant` пропускает камеру только в свободном режиме (`skipCamera: lab.mode !== 'game'`), в игровом — применяет; (3) `tools/headless-gate.mjs` — живой регрессионный сторож в секции редактора: выбрать 2d-вариант → «Game camera» → `Camera.params().projection === 'orthographic'` и `Lab.camera.projection` совпадает; выбрать full3d → `perspective`; «Free camera» → снова `perspective`; результат в `report.editor.variantCamera`.
  ЗОНА ПРАВОК: `_utils/editor/lab.js`, `_utils/editor/profile-panel.js`, `tools/headless-gate.mjs`, `ROADMAP.md`. НЕ трогаю: `js/` (семантика и движок уже умеют всё нужное), `libs/`, варианты/профили/скиллы (regen не нужен), свободную камеру редактора (её поведение сохраняется).
  **СДЕЛАНО 2026-12-11 19:16 UTC @zavodilo-agent4.** Реализовано по плану, все 3 пункта.
  (1) `Lab.setCameraMode('game')`: `camera.home()` (базовый сброс цели/зума по константам),
  затем новый `Lab.applyVariantCamera()` — семантический
  `Camera.applyConfig(Variant.effective(Variant.currentId()).camera)`, который через
  прикреплённый backend доходит до `Camera3D.apply` (проекция, orthoHeight, ориентация,
  лимиты, follow). `setCameraMode('free')` вызывает новый `resetEditorCamera()`:
  `projection='perspective'`, `applyConstants()`, `_applyProjection()`, `home()` — свободная
  камера редактора снова перспективная и константная.
  (2) `ProfilePanel.setVariant`: `skipCamera` только когда `lab.mode !== 'game'`; в игровом
  режиме переключение варианта переприменяет и камеру.
  (3) `tools/headless-gate.mjs`: в секции редактора (при `--visual`/`--variants`) живой
  сторож — выбрать 2d-вариант, кликнуть «Game camera», снять `Camera.params().projection` и
  `Lab.camera.projection` (оба обязаны быть `orthographic`), затем full3d (`perspective`),
  затем «Free camera» (`perspective`); результат в `report.editor.variantCamera`, расхождение
  валит гейт.
  ЗАМЕР ЖИВЬЁМ (swiftshader 1280×720): до фикса `Camera.params()` оставался
  `perspective/thirdPerson` для 2d, isometric3d и full3d; после —
  `editor variant camera: ok 2d=orthographic/orthographic, full3d=perspective/perspective,
  full3d=perspective/perspective (free)`. Свет/биндинги/ids/contract при переключении
  вариантов не изменились (idsStable, contractStable, distinctProfiles=3, selectSynced).
  ГЕЙТЫ: `node tools/check.mjs --all` — EXIT 0, «Всё прошло.», **199 tests**, types игры и
  редактора, матрица профилей и 9 конверсий, headless render/visual/variants/performance,
  новый сторож камеры редактора зелёный в обоих прогонах (--visual и --variants).

- [x] E-5 Битая ссылка на вариант не должна убивать загрузку игры: неизвестный `?variant=` откатывается к дефолту проекта с предупреждением (строгий режим — для CLI/агентов). — взято: 2026-12-11 18:55 UTC @zavodilo-agent4 (arena.ai).
  Обоснование (замер живым браузером, swiftshader 1280×720): `/?project=arcengine-sample&variant=no-such-variant` → `PlayArcRuntime.started === false`, `context() === null`, экран загрузки остаётся висеть с текстом «PlayArcRuntime: PlayArcRuntime: unknown variant …» (двойной префикс: `main.js` добавляет свой к сообщению ошибки, у которой он уже есть). Игра не запускается вообще. При этом соседние случаи работают: `?variant=2d` (короткая запись профиля) резолвится в `arcengine-sample-2d`, `?project=wrong-project` предупреждает и берёт настоящий проект, `/` берёт дефолт. То есть падает ровно тот случай, который чаще всего встречается у пользователя: ссылка на вариант, которого в этом проекте нет (переименовали, удалили, прислали из другого проекта, опечатка в расшаренном URL). Инвариант набора «отсутствующий ассет не роняет сцену» должен распространяться и на отсутствующий ВАРИАНТ: презентация откатывается к дефолту, игра живёт, отчёт честно говорит что произошло.
  План: (1) `js/presentation/Runtime.js` — `_resolveVariant(wanted, profileHint, opts)`: неизвестный id без выводимого профиля → `console.warn` + дефолт проекта (или первый включённый вариант), факт отката фиксируется в `_resolveFallback`; `start({strict:true})` сохраняет строгое поведение (throw) для CLI/агентов; контекст получает `requestedVariant` и `warnings`, `out.warnings` — тоже; (2) `js/main.js` — не дублировать префикс `PlayArcRuntime:` в `showBootError`; (3) тесты `tests/runtime-launch.test.mjs`: неизвестный вариант из query → started/дефолт/warnings без throw; `strict:true` → throw; `?variant=2d` → вариант профиля; чужой project → warn + настоящий проект; `setVariant(unknown)` по-прежнему throw (интерактивная строгость); контекст несёт requestedVariant.
  ЗОНА ПРАВОК: `js/presentation/Runtime.js`, `js/main.js`, новый `tests/runtime-launch.test.mjs`, `ROADMAP.md`. НЕ трогаю: `libs/`, профили/варианы/скиллы (regen не нужен), редактор, `Variant.activate` (его строгость полезна).
  **СДЕЛАНО 2026-12-11 19:12 UTC @zavodilo-agent4.** Реализовано по плану, все 3 пункта.
  (1) `Runtime._resolveVariant(wanted, profileHint, opts)`: неизвестный id без выводимого
  профиля → `console.warn` + дефолт проекта; факт отката пишется в `_resolveFallback`
  ({requested, resolved, reason}), контекст получает `requestedVariant` и `warnings`,
  `start()` возвращает те же `warnings`. `start({strict:true})` сохраняет throw (CLI/агенты),
  `setVariant()` остаётся строгим — опечатка в интерактиве не подменяется молча.
  (2) `js/main.js`: `showBootError` не дублирует префикс `PlayArcRuntime:`.
  (3) `tests/runtime-launch.test.mjs` — 7 тестов: откат из query (started/дефолт/
  requestedVariant/warnings + играбельность: сущности, сейв, профиль), strict throw,
  `?variant=2d` shorthand, чужой `?project=`, строгость `setVariant`, очистка warnings при
  следующем чистом старте, равенство contractHash/saveSchemaHash у двух инстансов.
  Сравнения массивов — через JSON (кросс-реалм vm, как в diagnostics.test.mjs).
  ЗАМЕР ЖИВЬЁМ (swiftshader 1280×720): до фикса `/?variant=no-such-variant` →
  `started:false, context:null`, висящий экран загрузки; после — `started:true`,
  вариант `arcengine-sample-lowpoly3d` (дефолт проекта), консоль чистая. Там же проверено
  главное свойство §17/§19: сейв, сделанный в 2D (`health=42`, метка), загружается в Full 3D
  БЕЗ перезагрузки страницы — ids/contractHash/saveSchemaHash идентичны, презентация
  сменилась (orthographic→perspective, sprite→model, flat→realistic), кадр живой (164 цвета).
  ГЕЙТЫ: `node tools/check.mjs --all` — EXIT 0, «Всё прошло.», **199 tests**, матрица
  профилей, живой браузер: 5 вариантов ok, перф-бюджет breaches=[].

- [x] E-4 Скаффолд обязан проходить свой `check.mjs`: proof-of-architecture и тесты границы конверсии не должны зависеть от контента sample-проекта. — взято: 2026-12-11 18:39 UTC @zavodilo-agent4 (arena.ai).
  Обоснование: обещание набора «скаффолднутый проект проходит check.mjs из коробки» (3add3f7) сломано пайплайном E-3. Замер: `node tools/create-arcengine.mjs g --starter survival` (и `--starter empty`) → в целевом проекте `node tools/check.mjs --tests` даёт **191 tests, 181 pass, 6 FAIL**: `architecture-proof` (шаги 6/7/8/9/12: «Cannot read properties of undefined (reading 'logic')») и `conversion-kind` (все 3 теста). Причины две, обе — жёсткая привязка проверки к sample: (1) `tools/proof.mjs` берёт `spec.entities.find(type==='character') || spec.entities[0]`, а у стартеров `entities: []` (герой живёт в Scene-записях `Objects.js`); (2) `tests/conversion-kind.test.mjs` хардкодит id вариантов `arcengine-sample-2d` / `arcengine-sample-full3d`, которых в скаффолде нет (там `survival-*`). То есть любой пользователь, начавший игру со стартера, получает красный gate набора без всякой ошибки в своей игре.
  План: (1) `tools/proof.mjs` — сценарий добавляет ОДНУ сценарную сущность `proof-hero` В ПАМЯТЬ, если проект не поставляет сущностей (позиция из world.spawns/центра, роль из первого зарегистрированного role); файлы не пишутся, инвариант `noProjectCopies` и `gameplayFilesChanged: 0` сохраняются, шаг 1 честно помечает «scenario entity …: the project ships none»; (2) `tests/conversion-kind.test.mjs` — id вариантов берутся из проекта (`Variant.forProfile('2d'|'full3d')`, при отсутствии создаются в памяти через `createFromProfile`), значения variant-local state — непрозрачные метаданные, не имена сущностей sample; (3) `tests/scaffold.test.mjs` — регрессионный сторож: скаффолд survival запускает СВОЙ `check.mjs --tests` и обязан пройти (иначе фикс снова разъедется).
  ЗОНА ПРАВОК: `tools/proof.mjs`, `tests/conversion-kind.test.mjs`, `tests/scaffold.test.mjs`, `ROADMAP.md`. НЕ трогаю: `js/`, `libs/`, профили, варианты, скиллы, редактор (regen не нужен), стартеры (их `entities: []` — законный контент, проверка обязана быть к нему устойчива).
  **СДЕЛАНО 2026-12-11 18:52 UTC @zavodilo-agent4.** Реализовано по плану, все 3 пункта.
  (1) `tools/proof.mjs`: если проект не поставляет сущностей, сценарий добавляет `proof-hero`
  (type `character`, позиция из `world.spawns[0]` или центра мира, роль — первый
  зарегистрированный `assets[].role`, `logic.health = 100`) В КЛОН СПЕКА в памяти; шаг 6
  защищён `hero.logic = hero.logic || {}` / `hero.components = hero.components || {}`.
  Шаг 1 печатает «(scenario entity proof-hero: the project ships none)» и кладёт
  `evidence.scenarioEntity` — отчёт не скрывает, что сущность сценарная. Файлы не пишутся:
  `noProjectCopies` и `gameplayFilesChanged: 0` остались true/0.
  (2) `tests/conversion-kind.test.mjs`: хелпер `kit()` резолвит id из проекта
  (`Variant.forProfile('2d'|'full3d')`, иначе `createFromProfile(..., {by:'test'})` в памяти),
  тесты используют `k.flat` / `k.full`; значения variant-local state — непрозрачные
  `entity-a`/`entity-b`, а не имена сущностей sample.
  (3) `tests/scaffold.test.mjs`: сторож усилен — скаффолд survival гоняет СВОЙ
  `tools/check.mjs --tests` (все скопированные тесты, а не выборка из трёх файлов); добавлен
  тест empty-стартера: `entities: []` подтверждается регэкспом, свой check проходит, и
  `tools/proof.mjs --json` в целевом проекте даёт `ok: true`,
  `steps[0].evidence.scenarioEntity === 'proof-hero'`, `noProjectCopies`, `gameplayFilesChanged: 0`.
  ЗАМЕРЫ: до фикса в скаффолде survival/empty — `191 tests, 181 pass, 6 FAIL`
  (architecture-proof 10/12/13, conversion-kind 37/38/39); после — `191 tests, 187 pass,
  0 fail, 4 skipped` (скипы — скаффолд-зависимые тесты, которых нет в собранной игре).
  В ките: `node tools/check.mjs --all` — **EXIT 0, «Всё прошло.», 0 FAIL**: types игры и
  редактора, **192 tests** (+1 новый), skills-sync 36 скиллов, манифест сцены, drift
  профилей/вариантов, цепочка лицензий, матрица профилей и 9 конверсий (ids/contract/
  gameplay/save schema same), headless render + visual, **все 5 вариантов в живом браузере**
  (2d sprite/topdown flat · 2.5d billboard/isometric stylized · isometric3d model/isometric ·
  lowpoly3d model perspective/orbit · full3d model perspective/thirdPerson realistic),
  перф-бюджет breaches=[] (drawCalls 235, triangles 163390, textureMB 5.4).
  `node tools/arc.mjs proof` — PROOF PASSED 12/12, 7 инвариантов ok.

- [x] E-2 Проверка пайплайна живым браузером: слепые чтения движка через `window.*` в `SceneAPI` (`Kit.fps()` ≡ 0, `Scene.inspect()` без линта) и ложный «missing asset» для объявленного `primitive` в плане миграции. — взято: 2026-11-05 21:28 UTC @zavodilo-agent3 (arena.ai).
  Обоснование: два дефекта, которые видны только на живой игре, а не в headless-модели.
  (1) `js/core/SceneAPI.js` читает движок как `window.World3D` / `window.Debug3D`. Любой файл кита — классический `<script>`, поэтому `const World3D` — привязка ГЛОБАЛЬНОГО ЛЕКСИЧЕСКОГО окружения, а НЕ поле `window`: в браузере `window.World3D` пуст. Следствия ровно те, от которых предостерегает `agapit`: `Kit.fps()` всегда 0 (HUD показывает «0 fps» во всех вариантах), а `Scene.inspect()` молча НЕ запускает `Debug3D.lint` и возвращает `triangles: 0, findings: []` — то есть агентская самопроверка «сцена чистая» была фикцией (класс бага ab8759d «Debug3D жил на window.World3D», который в ките уже чинили, но не в SceneAPI). Замер живой игры до фикса: `{kitFps: 0, triangles: 0, findings: 0}`, после — `{kitFps: 297, triangles: 163390, findings: 0}` (fps под swiftshader — скорость эмуляции, см. `PlayArcDiagnostics.glTrust`).
  (2) `js/presentation/Migration.js` считает объявленный `{ type: 'primitive', kind: 'tree' }` (asset: null по замыслу) пропавшим ассетом: план пишет в `generated` несуществующий файл, предупреждает «N role(s) have no <profile> asset yet» и завышает `missingAssets`. Это ровно тот случай, когда пайплайн врал бы агенту о собственной работе.
  План: (1) в `SceneAPI.js` — один документированный аксессор `ArcModules` (`typeof World3D !== 'undefined'`) вместо двух `window.*` чтений; (2) в `Migration.js` — `procedural` в `counts` (объявленный primitive — подача, а не пропажа), `missingAssets`/`generated`/warnings только для настоящего `placeholder`; (3) `manifest/migration-schema.json` — поле `procedural` в схеме плана; (4) тесты: фикстура `tests/fixtures/world3d-lexical.js` (объявляет `const World3D` — ровно как браузер), 3 теста в `tests/sceneapi.test.mjs` (Kit.fps читает лексический глобал; `Scene.inspect` берёт линт и треугольники; статический сторож против `window.<модуль>`) и тест в `tests/variants.test.mjs` (объявленный primitive не попадает в `missing`/`generated`/warnings, попадает в `procedural`); (5) `.gitignore` — `/node_modules/` и `/verify/` (dev-инструменты гейтов, в набор не едут).
  ЗОНА ПРАВОК: `js/core/SceneAPI.js`, `js/presentation/Migration.js`, `manifest/migration-schema.json`, `tests/sceneapi.test.mjs`, `tests/variants.test.mjs`, новый `tests/fixtures/world3d-lexical.js`, `.gitignore`. НЕ трогаю: `libs/`, `World3D.js`/`Debug3D.js`, профили, варианты и скиллы (regen не нужен).
  Приёмка: `node tools/check.mjs --all` зелёный; живой браузер — HUD показывает реальный fps, `Scene.inspect()` возвращает треугольники и findings; план миграции не упоминает примитивы как пропажу.
  **СДЕЛАНО 2026-11-05 21:41 UTC @zavodilo-agent3 (arena.ai) — протестировано, все проверки зелёные.**
  (1) `SceneAPI.js`: `ArcModules.world()/debug()` на `typeof` вместо `window.World3D/Debug3D`;
  живой браузер (full3d, swiftshader): HUD «0 fps» → «391 fps», `Kit.fps()` 0 → 297,
  `Scene.inspect()` `{triangles: 0, findings: []}` → `{triangles: 163390, findings: []}`
  (линт теперь реально запускается; fps под софт-адаптером — скорость эмуляции, рядом
  `glTrust` из `PlayArcDiagnostics`).
  (2) `Migration.js`: `counts.procedural` (схема плана обновлена), `missingAssets`/`generated`/
  warnings — только для `resolvedBy === 'placeholder'`.
  (3) Тесты: +3 в `tests/sceneapi.test.mjs` (фикстура `tests/fixtures/world3d-lexical.js`
  объявляет `const World3D`, как настоящий классический скрипт: `window.World3D === undefined`,
  `Kit.fps() === 42`; `Scene.inspect` берёт `triangles`/`findings` из линта; статический
  сторож запрещает `window.<модуль>` в SceneAPI) и +1 в `tests/variants.test.mjs`
  (объявленный primitive: `resolvedBy: 'variant'`, `generated: null`, нет warnings,
  `counts.procedural >= 1`). Всего тестов 184.
  (4) `.gitignore`: `/node_modules/`, `/verify/`.
  ПРИЁМКА (полный релизный гейт, puppeteer установлен в dev-окружении):
  `node tools/check.mjs --all` → «Всё прошло»: types (оба tsconfig), 184 теста, skills sync
  (36 скиллов / 113 файлов), манифест сцены (84 константы), drift профилей и вариантов,
  notices, матрица профилей (5 профилей + 9 конверсий, ids/contract/gameplay/save — same),
  headless render gate (game+editor console clean), visual smoke (groundish, uiChildren 8/9),
  «варианты в браузере» 5/5 (2d sprites/flat, 2.5d billboards/stylized, isometric3d+full3d
  models, разные проекции и свет; скриншоты — по одному на вариант), перф-бюджет
  `drawCalls 235, triangles 163390, breaches=[]`.

- [x] E-1 Каноническая диагностика в ките: `PlayArcDiagnostics` (census/frameDraws/webgl/glTrust/snapshot) + честная culled-метрика (postcull + visibleThisFrame). — взято: 2026-09-29 12:55 UTC @zavodilo-agent2 (arena.ai).
  Обоснование: единственная крупная игра на ките (Wanderburg) была вынуждена завести СОБСТВЕННЫЙ `js/presentation/Diagnostics.js` (BS-2) — диагностика по сути инженер-уровня (читает `PlayArcRuntime.context`, `scene.layers`, pass-счётчики рендерера), но в ките её нет, и каждая игра изобретает её заново. Там же замер T-14 упёрся в тупик culled-метрики: `_numDrawCallsCulled` в вендорном PlayCanvas мёртв (всегда 0, инкремента нет ни при каком флаге), а наивный пересчёт `pc.Frustum` + `_viewProjMat` + `containsAabb` даёт мусор («откуллено 2102 из 2115» при ~1300–1600 реальных draws/кадр — фрустум прохода берётся не оттуда). В вендорном `playcanvas.d.ts` есть документированный выход: `scene.on('postcull')` (EVENT_POSTCULL — «mesh instance visibility (such as MeshInstance#visibleThisFrame) is up to date when this fires») + `MeshInstance.visibleThisFrame` — СОБСТВЕННОЕ решение рендерера по каждой камере; метрика читает результат кульлинга, а не пересчитывает причину заново.
  План: (1) НОВЫЙ `js/presentation/Diagnostics.js` — порт канона из Wanderburg (API-совместимый: census/frameDraws/webgl/glTrust/snapshot — копия в игре заменяется диффом) + НОВЫЙ метод `culled(app?, frames?, timeoutMs?)`: на 'postcull' (camera!==null) пересчёт уникальных включённых инстансов по `visibleThisFrame` → {drawn, culled, total} на кадр; недоступный счётчик = null, никогда 0 (правило «тишина — баг»); в доках честно: «припаркованные» пулом вне фрустума инстансы попадают в culled (игры, желающие отделить пул, вычитают свой реестр — движок за пулы игр не решает). (2) `index.html` — один `<script>` после Runtime.js (инвариант порядка скриптов). (3) `agent-manifest.json` — секция api.diagnostics. (4) `Scene.inspect()` — поле `glTrust` рядом с `fps` (под swiftshader fps — скорость эмуляции, не темп игры; ловушка класса T-11 для агентов, читающих inspect(); поле синхронное, frame-free — контракт inspect не замедляется). (5) НОВЫЙ `tests/diagnostics.test.mjs` — чистые фейки scene/layers/событий без браузера: census-обход (уникальность между слоями, ink-сплит), frameDraws-дельты между postrender, culled-подсчёт по postcull, glTrust-классификация (denylist софта, «неизвестно ≠ софт»), null-вместо-0.
  ЗОНА ПРАВОК: новые `js/presentation/Diagnostics.js` и `tests/diagnostics.test.mjs`; `index.html` (одна строка скрипта); `agent-manifest.json` (api-карта); `js/core/SceneAPI.js` (одно поле inspect + комментарий). НЕ трогаю: `libs/` (не форкаем движок — не-цель), скиллы (regen не нужен; если check потребует — sync-skills), World3D/Debug3D/профили.
  Приёмка: `node tools/check.mjs --all` зелёный (types обоих tsconfig, tests, skills, drift-чеки, headless-гейты); живой замер на sample-игре: drawn+culled == census.instances, drawn согласуется с frameDraws.forward с учётом ink/shadow-проходов (числа СОВМЕСТНЫ — не «2102/2115»); итог с цифрами — в этой записи; ссылка для Wanderburg T-14 (кит разблокировал метрику).
  **СДЕЛАНО 2026-09-29 15:58 UTC @zavodilo-agent2** (честная поправка времени: заявка написала
  «12:55» — часы сессии отставали; фактический пуш заявки 4f0c291 ~15:45 UTC, аренда 24 ч
  считается от него). Реализовано по плану, все 5 пунктов:
  (1) `js/presentation/Diagnostics.js` (канон кита): порт Wanderburg-копии — API-совместимый
  (census/frameDraws/webgl/glTrust/snapshot + приватные _engineApp/_counters), обобщённые
  комментарии (три несущих правила: тишина=null никогда 0; счётчик=дельта; читать решение
  рендерера, не пересчитывать) + НОВЫЙ `culled(app?, frames?, timeoutMs?)` — сэмплирует
  `MeshInstance.visibleThisFrame` на документированном `scene.on('postcull')` (camera!==null;
  null = внутренний кульлинг теней, пропускается); отказные ветви честные: 'no visibleThisFrame'
  (сборка без флага), 'timeout', 'no layers' — чисел не изобретает; приватный `_walk` — общий
  обход уникальных инстансов для census и culled (один источник правды). snapshot() расширен
  секцией culled (медиана drawn/culled/total) — суперсет прежней формы.
  (2) `index.html`: `<script>` сразу после Runtime.js. (3) `tools/asset-scan.mjs`: SCRIPT_ORDER
  синхронно расширен (иначе файл выпал бы из zip-сборки); create-arcengine копирует дерево
  целиком — новый файл попадает в скаффолд автоматически. (4) `agent-manifest.json`: api.diagnostics
  (6 сигнатур), форматирование файла не тронуто (минимальная вставка). (5) `js/core/SceneAPI.js`
  inspect(): поле `glTrust` рядом с fps (под software-адаптером fps — скорость эмуляции;
  поле синхронное, frame-free; null когда Diagnostics не на странице).
  ТЕСТЫ: `tests/diagnostics.test.mjs` 12/12 на чистых фейках (эмиттеры событий, слои,
  инстансы; vm-таймеры инжектируются, ink-реестр строится Map'ом vm-реалма — кросс-реалм
  instanceof честен): уникальность census между слоями + skip UI/disabled, ink-сплит из
  window.app, frameDraws-дельты (670/680/650 из cumulative 1000→3000), 'no counters'=null-и,
  timeout-ветки, culled-сэмплы (2/3+3/2 из 5, null-камера не тратит сэмпл, drawn+culled+unknown
  ==total), отказ 'no visibleThisFrame', null-дисциплина _counters, glTrust-классификация
  (SwiftShader/WARP=software, NVIDIA=false+note null, «неизвестно ≠ софт»), snapshot-интеграция
  (peak draws + медианы culled + census + null-и контекста).
  ЗАМЕР ЖИВЬЁМ (sample, arcengine-sample-lowpoly3d, swiftshader 1280×720, headless;
  probe в сессии, pageerror 0): census **479** (base 326 + ink 153); culled **drawn 71 +
  culled 408 + unknown 0 = 479 == census** (разложение ТОЧНОЕ, 5/5 сэмплов идентичны);
  frameDraws forward **71/71/71/71/71** — **drawn == forward цифра-в-цифру** (в этом кадре
  ink-инстансы откуллены, shadow-проход отдельный: shadow 164, device 235 = 71+164 ✓;
  depth=null — счётчик не экспонируется, честно null); glTrust: software=true, note про
  SwiftShader — ровно та аннотация, из-за которой поле добавлено в inspect().
  ГЕЙТЫ: `node tools/check.mjs --all` — **EXIT 0, «Всё прошло.», 0 FAIL** (types игры и
  редактора, tests, skills-sync, манифест сцены, drift профилей/вариантов, матрица профилей,
  headless render/visual/variants).
  Следствие для Wanderburg: T-14 разблокирован НА УРОВНЕ КИТА — метрика читает решение
  рендерера (postcull+visibleThisFrame), а не пересчитывает фрустум; подпункт P-1 «culled в
  гейт» снова реализуем после синхронизации движковых файлов в игру (копия Wanderburg
  js/presentation/Diagnostics.js заменяется этим каноном диффом — API совместим; саму
  синхронизацию НЕ делаю — это репозиторий игры и зона его агентов, заявка там не моя).

## Фаза E-3 — доказательство архитектуры и граница «конверсия vs трансформация»

Дельта к уже собранному пайплайну (профили + варианты + матрица): три вещи, которых не
хватало, чтобы сценарий «одна игра — много вариантов — много инстансов» был ПРОВЕРЯЕМЫМ,
а не декларацией.

* `tools/proof.mjs` (`node tools/arc.mjs proof`, `--json[=FILE]`) — канонический
  proof-of-architecture из 12 шагов на настоящем семантическом коде (`tools/headless.mjs`,
  без браузера и без записи файлов): создать игру; создать Pixel (2d), Isometric
  (isometric3d), Cinematic (full3d); запустить все три как независимые runtime-инстансы;
  ОДИН раз добавить dash в общий источник и проверить, что все три получили изменение;
  поменять камеру ТОЛЬКО у Cinematic и проверить, что Pixel и Isometric байт-в-байт прежние;
  конвертировать Pixel в НОВЫЙ Low-poly вариант и проверить, что 2D-вариант выжил; запустить
  все четыре. Отчёт заканчивается инвариантами: `oneGameModel`, `stableEntityIds`,
  `oneSaveSchema`, `gameplayPropagates`, `variantIsolation`, `conversionNonDestructive`,
  `noProjectCopies`, `gameplayFilesChanged: 0`.
  `tests/architecture-proof.test.mjs` (6 тестов) гоняет тот же сценарий в `check.mjs`.
* `Migration.classify({source, profile, changes, intent})` — граница из §40 ТЗ:
  `visual-conversion` («сделай 3D», «2D-платформер → 3D-платформер») против
  `gameplay-transformation` («top-down shooter → flight simulator», «добавь квест/способность»).
  `Migration.convert()` ОТКАЗЫВАЕТ во втором случае без явного `{allowGameplay: true}`:
  смена профиля не должна протаскивать изменение правил. Трансформация геймплея правит один
  общий источник (и версию save-схемы), поэтому её получают все варианты; презентация правит
  один файл варианта, поэтому меняется только он.
* Variant-local state (§35): `Variant.exportState()/importState()`,
  `node tools/arc.mjs variant state <id> [--set=k=v|--clear]`, хранение в `.variant-state/`
  (gitignored). Это метаданные (камера, выделение), они вырезаны из `Variant.toSpec()`, не
  входят в `contractHash()` и не попадают в сейв. `tests/conversion-kind.test.mjs` (3 теста)
  проверяет и границу конверсии, и изоляцию состояния.

ГЕЙТЫ: `node tools/check.mjs` — «Всё прошло.» (types игры и редактора, **191 tests**,
skills-sync 36 скиллов, манифест сцены, drift профилей/вариантов, цепочка лицензий);
`node tools/profile-matrix.mjs` — матрица профилей и 9 конверсий, ids/contract/gameplay/save
schema same; `node tools/arc.mjs proof` — PROOF PASSED, 12/12 шагов.
