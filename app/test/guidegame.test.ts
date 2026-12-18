// The tutorial's section on game mode (`dec_game_mode_lesson`, `in_2707`: "we need to include a section in the beginning of the tutorial about how to use game mode. That section should be early after the world
// view manipulation lessons of drag, pan, zoom etc."): where it stands, what its steps say for Space held and Space switched and for the keys as they are set, how a flight is read into facts, and what passes it.
// After review: turning and flying are counted only while their own step is on show, and what must be told stands on the steps that wait for the person. The rules only (no page). Written to be run in a testing session.
import test from "node:test";
import assert from "node:assert/strict";
import { settings } from "../src/shared/settings.ts";
import { ACTIONS, observe, type Facts } from "../src/interaction/guide/facts.ts";
import { GROUNDED, flightDid, flightSet, type Counted } from "../src/interaction/guide/flight.ts";
import { GAME_STEPS, gameAgain, gameKeys, gameSay, letGo, lessonAsSet, lessonsFor, sequencesFor, type GameInput } from "../src/interaction/guide/lessons.ts";
import { did, enter, fresh, isLearned, pick, type PickCtx } from "../src/interaction/guide/progress.ts";
import { needOf } from "../src/interaction/guide/fixtures.ts";

const USUAL: GameInput = { spaceFly: "hold", keys: { dimension: ["d"], flyForward: ["w"], flyBack: ["s"], flyLeft: ["a"], flyRight: ["d"] } };
const TOGGLE: GameInput = { ...USUAL, spaceFly: "toggle" };
const MIN = { turnPx: settings.learn.scrollPx, radPerPx: settings.view.orbitRadPerPx, flySec: settings.learn.flySec };
/** what is counted: with "Look around" on show, with "Fly with the keys" on show, with neither (the second after Space goes down, a "Got it", another lesson), and both (only to show that outside game mode nothing is counted even then) */
const LOOK: Counted = { look: true, fly: false },
  FLY: Counted = { look: false, fly: true },
  NONE: Counted = { look: false, fly: false },
  ALL: Counted = { look: true, fly: true };
/** an empty model with nothing in hand; `game` as given */
const facts = (game: Partial<Facts["game"]> = {}): Facts => ({
  ring: { open: false, level: "root" }, straight: false, sketching: false, tool: null, circles: 0, faceCircles: 0, facePlanes: 0, region: false, arrow: false, pick: { whole: false, faces: 0, edges: 0, flat: 0, side: 0 }, circlesPicked: 0,
  sizes: 0, steps: [], bodies: 0, history: false, pending: false, panel: null, editing: false, cut: false, shown: false, tabs: 0, eyes: 0, offers: 0, cursor: 0, wallPull: false, faceSketching: false, redoable: false, pulled: false, offsets: 0, coaxial: false, pickedCircle: false, joined: false, diameters: 0, locked: 0, busy: false, dragging: false, typing: false, flatPull: false,
  game: { on: false, held: false, looked: false, flew: false, ...game },
});
const ctx: PickCtx = { ran: new Set(), canShow: () => true, active: null };

test("[in_2707] the game mode section stands right after the lessons on moving the view, for a mouse and a trackpad", () => {
  for (const env of ["mouse", "trackpad"] as const) {
    const ids = sequencesFor(env).map((q) => q.id);
    assert.deepEqual(ids.slice(0, 5), ["orbit", "pan", "zoom", "game", "plane"], env);
    const game = sequencesFor(env).find((q) => q.id === "game")!;
    assert.equal(game.name, "Game mode");
    assert.deepEqual(game.steps.map((s) => s.id), [...GAME_STEPS]);
    assert.deepEqual(game.done, ["game.flown"]);
    assert.equal(lessonsFor(env).filter((l) => l.seq === "game").length, 4);
  }
});

test("[in_2707] a touch screen and a pen have no game mode section (it needs a keyboard and a held mouse), and the section's first step says game mode needs a keyboard", () => {
  for (const env of ["touch", "pen"] as const) {
    const ids = sequencesFor(env).map((q) => q.id);
    assert.deepEqual(ids.slice(0, 4), ["orbit", "pan", "zoom", "plane"], env);
    assert.ok(!ids.includes("game"), env);
    assert.equal(lessonsFor(env).filter((l) => l.seq === "game").length, 0, env);
  }
  for (const g of [USUAL, TOGGLE]) assert.match(gameSay("gameOn", "mouse", g), /Game mode needs a keyboard: on a touch screen the view is moved with the fingers only\.$/);
});

test("[in_2707] the section stands on an empty model, as the view lessons before it do", () => {
  const order = sequencesFor("mouse").map((q) => q.id);
  assert.equal(needOf(order, "game")?.fixture, "empty");
});

test("[in_2707] every action of the section is found by reading the page", () => {
  for (const a of ["game.on", "game.look", "game.fly", "game.flown"] as const) assert.equal(ACTIONS[a].how, "observed", a);
  const said = new Set(Object.keys(ACTIONS));
  for (const l of lessonsFor("mouse").filter((x) => x.seq === "game")) for (const a of l.done) assert.ok(said.has(a), `${l.id} waits for ${a}`);
});

test("[in_2707] a flight is read from the hands: turning counts after more than a twitch, by the pointer or by the arrow keys; flying after more than a tap", () => {
  let f = flightSet(GROUNDED, true);
  assert.deepEqual([f.on, f.looked, f.flew], [true, false, false]);
  f = flightDid(f, { type: "swivel", dx: MIN.turnPx / 2, dy: 0 }, MIN, LOOK);
  assert.equal(f.looked, false, "half the way is a twitch");
  f = flightDid(f, { type: "swivel", dx: 0, dy: MIN.turnPx / 2 + 1 }, MIN, LOOK);
  assert.equal(f.looked, true);
  // the arrow keys say radians: counted on the pointer's scale
  let k = flightSet(GROUNDED, true);
  k = flightDid(k, { type: "turn", right: (MIN.turnPx + 1) * MIN.radPerPx, up: 0, eye: true }, MIN, LOOK);
  assert.equal(k.looked, true);
  // flying: the time the keys move the view
  f = flightDid(f, { type: "walk", forward: 1, right: 0, dt: MIN.flySec / 2 }, MIN, FLY);
  assert.equal(f.flew, false, "a tap is not flying");
  f = flightDid(f, { type: "walk", forward: 0, right: 0, dt: 10 }, MIN, FLY);
  assert.equal(f.flew, false, "time with the view at rest is not flying");
  f = flightDid(f, { type: "walk", forward: 0, right: -1, dt: MIN.flySec / 2 + 0.01 }, MIN, FLY);
  assert.equal(f.flew, true);
});

test("[in_2707] [in_2705] turning and flying are counted only while their own step is on show: the mouse moved in the second after Space goes down does not pass Look around", () => {
  // Space is down, and the tag of "Look around" has not come yet: the hand on the mouse turns the view a long way, and the keys fly
  // (`in_2766`: the first step waits for Space held for a moment, which the page says by `held`; so the flight is held here, the second Space goes down being read as a hold)
  const held = { ...flightSet(GROUNDED, true), held: true };
  let f = held;
  f = flightDid(f, { type: "swivel", dx: MIN.turnPx * 20, dy: 0 }, MIN, NONE);
  f = flightDid(f, { type: "turn", right: MIN.turnPx * 20 * MIN.radPerPx, up: 0, eye: true }, MIN, NONE);
  f = flightDid(f, { type: "walk", forward: 1, right: 0, dt: MIN.flySec * 20 }, MIN, NONE);
  assert.deepEqual(f, held, "nothing is counted, and no travel is kept for later");
  // (`in_2766`: the first step is done when Space has been held for a moment, so the facts carry `held` too; here the flight is held, which is what makes Look around the step that comes)
  const game = sequencesFor("mouse").find((q) => q.id === "game")!;
  assert.equal(enter(game, facts({ on: f.on, held: f.held, looked: f.looked, flew: f.flew }), ctx)?.id, "gameLook", "so Look around is the step that comes");
  // Look around is on show: flying is not counted yet, turning is, from nothing
  f = flightDid(f, { type: "walk", forward: 1, right: 0, dt: MIN.flySec * 20 }, MIN, LOOK);
  assert.equal(f.flew, false);
  f = flightDid(f, { type: "swivel", dx: MIN.turnPx - 1, dy: 0 }, MIN, LOOK);
  assert.equal(f.looked, false);
  f = flightDid(f, { type: "swivel", dx: 2, dy: 0 }, MIN, LOOK);
  assert.equal(f.looked, true);
  // its "Got it", and the wait for the next tag: nothing is counted
  f = flightDid(f, { type: "walk", forward: 1, right: 0, dt: MIN.flySec * 20 }, MIN, NONE);
  assert.equal(f.flew, false);
  assert.equal(enter(game, facts({ on: f.on, held: f.held, looked: f.looked, flew: f.flew }), ctx)?.id, "gameFly");
  // Fly with the keys is on show: flying is counted from nothing
  f = flightDid(f, { type: "walk", forward: 1, right: 0, dt: MIN.flySec / 2 }, MIN, FLY);
  assert.equal(f.flew, false);
  f = flightDid(f, { type: "walk", forward: 1, right: 0, dt: MIN.flySec }, MIN, FLY);
  assert.equal(f.flew, true);
});

test("[in_2707] [in_2705] the steps say what is counted while they are on show: Look around the turning, Fly with the keys the flying, the other two nothing; for a mouse and a trackpad, and as the settings make them", () => {
  for (const env of ["mouse", "trackpad"] as const) {
    const of = (id: string) => lessonsFor(env).find((l) => l.id === id)!;
    assert.deepEqual(GAME_STEPS.map((id) => of(id).counts ?? null), [null, "look", "fly", null], env);
    assert.equal(lessonAsSet(of("gameLook"), env, { middleButton: "pan", wheelReversed: false, ...TOGGLE }).counts, "look", env);
    assert.equal(lessonAsSet(of("gameFly"), env, { middleButton: "pan", wheelReversed: false, ...TOGGLE }).counts, "fly", env);
    assert.equal(lessonsFor(env).filter((l) => l.counts && l.seq !== "game").length, 0, "no other lesson counts a flight");
  }
});

test("[in_2707] [in_2705] a flight no step asked for passes nothing: someone who already flies is shown the section too", () => {
  const seqs = sequencesFor("mouse");
  let f = flightSet(GROUNDED, true);
  f = flightDid(f, { type: "swivel", dx: 500, dy: 0 }, MIN, NONE);
  f = flightDid(f, { type: "walk", forward: 1, right: 0, dt: 5 }, MIN, NONE);
  const up = facts({ on: true, held: true, looked: f.looked, flew: f.flew }),
    ended = flightSet(f, false),
    down = facts({ on: false, looked: ended.looked, flew: ended.flew });
  let p = { ...fresh(), learned: ["orbit", "pan", "zoom"] };
  for (const a of observe(up, down)) p = did(p, seqs, a);
  assert.equal(isLearned(p, "game"), false);
  assert.equal(pick(p, seqs, down, ctx)?.step.id, "gameOn");
});

test("[in_2707] outside game mode nothing is counted, and the arrows going round the model are not looking around", () => {
  let f = flightDid(GROUNDED, { type: "swivel", dx: 500, dy: 0 }, MIN, ALL);
  f = flightDid(f, { type: "walk", forward: 1, right: 0, dt: 5 }, MIN, ALL);
  assert.deepEqual(f, GROUNDED);
  const on = flightSet(GROUNDED, true);
  assert.equal(flightDid(on, { type: "turn", right: 3, up: 0, eye: false }, MIN, ALL).looked, false);
  assert.equal(flightDid(on, { type: "orbit", dx: 500, dy: 0, x: 0, y: 0 }, MIN, ALL), on, "a drag of the view is not the section's");
});

test("[in_2707] a flight that ends keeps what it did until the next begins, and the next starts clean", () => {
  let f = flightSet(GROUNDED, true);
  f = flightDid(f, { type: "walk", forward: 1, right: 0, dt: MIN.flySec + 1 }, MIN, FLY);
  const ended = flightSet(f, false);
  assert.deepEqual([ended.on, ended.flew], [false, true]);
  assert.equal(flightSet(ended, false), ended, "said again, nothing changes");
  const next = flightSet(ended, true);
  assert.deepEqual([next.on, next.looked, next.flew, next.turnPx, next.flySec], [true, false, false, 0, 0]);
});

test("[in_2707] what a change of the facts shows: game mode on, the view turned, flown, and a flight ended after flying", () => {
  assert.deepEqual(observe(facts(), facts({ on: true })), ["game.on"]);
  assert.deepEqual(observe(facts({ on: true }), facts({ on: true, held: true })), ["game.held"], "Space held for a moment, not tapped (`in_2766`)");
  assert.deepEqual(observe(facts({ on: true }), facts({ on: true, looked: true })), ["game.look"]);
  assert.deepEqual(observe(facts({ on: true, looked: true }), facts({ on: true, looked: true, flew: true })), ["game.fly"]);
  assert.deepEqual(observe(facts({ on: true, looked: true, flew: true }), facts({ on: false, looked: true, flew: true })), ["game.flown"]);
  assert.deepEqual(observe(null, facts({ on: true, flew: true })), [], "the first picture says nothing");
});

test("[in_2707] Space pressed and let go with nothing flown does not pass the section; a flight that flew (counted while its step was on show) does", () => {
  const seqs = sequencesFor("mouse");
  let p = fresh();
  for (const a of [...observe(facts(), facts({ on: true })), ...observe(facts({ on: true }), facts())]) p = did(p, seqs, a);
  assert.equal(isLearned(p, "game"), false, "a tap of Space");
  for (const a of observe(facts({ on: true, looked: true }), facts({ looked: true }))) p = did(p, seqs, a);
  assert.equal(isLearned(p, "game"), false, "looked around only");
  for (const a of observe(facts({ on: true, flew: true }), facts({ flew: true }))) p = did(p, seqs, a);
  assert.equal(isLearned(p, "game"), true, "flown and ended: the person knows game mode");
});

test("[in_2707] the step on show is the one the page calls for: hold Space, look around, fly, let go", () => {
  // (`in_2766`: the first step is done when Space has been held for a moment, so the facts carry `held` too; here the flight is held, which is what makes Look around the step that comes)
  const game = sequencesFor("mouse").find((q) => q.id === "game")!;
  const at = (g: Partial<Facts["game"]>) => enter(game, facts(g), ctx)?.id ?? null;
  assert.equal(at({}), "gameOn");
  assert.equal(at({ on: true }), "gameOn", "Space is down but not held yet: the first step stays (`in_2766`)");
  assert.equal(at({ on: true, held: true }), "gameLook");
  assert.equal(at({ on: true, held: true, looked: true }), "gameFly");
  assert.equal(at({ on: true, held: true, looked: true, flew: true }), "gameEnd");
  // let go before the end: the section begins again from Space
  assert.equal(at({ on: false, looked: true }), "gameOn");
  // Space let go midway, the flight's record kept (`held` outlives a flight): the first step comes back, and says it is a letting go
  for (const g of [{ on: false, held: true }, { on: false, held: true, looked: true }]) { assert.equal(at(g), "gameOn", JSON.stringify(g)); assert.equal(letGo(facts(g)), true, JSON.stringify(g)); }
  assert.equal(letGo(facts({ on: true, held: true })), false);
  assert.equal(letGo(facts({})), false);
  assert.match(gameAgain(USUAL), /HOLD the Space bar down again/);
  assert.match(gameAgain(TOGGLE), /Press Space once/);
  // the first step is a basic one: it waits while a tool is in hand or the ring is open
  assert.equal(enter(game, { ...facts(), tool: "circle" }, ctx), null);
  assert.equal(enter(game, { ...facts(), ring: { open: true, level: "root" } }, ctx), null);
});

test("[in_2707] with the view lessons learned, the game mode section is the next one taught, before the sketch plane", () => {
  const seqs = sequencesFor("mouse");
  const p = { ...fresh(), learned: ["orbit", "pan", "zoom"] };
  assert.equal(pick(p, seqs, facts(), ctx)?.step.id, "gameOn");
  assert.equal(pick({ ...p, learned: [...p.learned, "game"] }, seqs, facts(), ctx)?.step.id, "plane");
  assert.equal(pick({ ...p, skipped: ["game"] }, seqs, facts(), ctx)?.step.id, "plane", "put away with the x: the rest goes on");
});

test("[in_2707] Space held: the words say hold, keep held, and let go; the picture is the Space bar held under the keys", () => {
  const on = gameSay("gameOn", "mouse", USUAL);
  assert.match(on, /^Press the Space bar and HOLD it down: keep your finger on it all the time, and do not let go \(a tap is not enough\)\. Game mode is on only while Space is down/);
  assert.match(on, / If you let go, game mode ends and this step comes back\. /);
  assert.match(on, /In Settings, Keyboard, Space \(game mode\) can be set to Toggle: Space then switches game mode on, and Space again switches it off\./);
  assert.match(gameSay("gameLook", "mouse", USUAL), /^Keep the Space bar held down \(do not let go\) and move the mouse: the view turns from where the eye is, as the pointer moves across the crosshair\. The arrow keys turn it too\.$/);
  assert.match(gameSay("gameFly", "mouse", USUAL), /^Keep holding Space down and press the flying keys: W flies forward, S back, A left and D right\./);
  assert.equal(gameSay("gameEnd", "mouse", USUAL), "LET GO of the Space bar now: lift your finger off it. Game mode ends, and the letter keys are the tools' again.");
  assert.deepEqual(gameKeys("gameOn", USUAL), { keys: ["Space"], press: "held" });
  assert.deepEqual(gameKeys("gameLook", USUAL), { keys: ["Space"], press: "held", look: true }, "the picture of turning the view: a crosshair and a pointer, Space held under it (`in_2766`)");
  assert.deepEqual(gameKeys("gameFly", USUAL), { keys: ["Space", "W", "A", "S", "D"], press: "held" });
  assert.deepEqual(gameKeys("gameEnd", USUAL), { keys: ["Space"], press: "released" });
});

test("[in_2707] Space set to Toggle in Settings: the words say press once and press again, and no key is drawn held", () => {
  const on = gameSay("gameOn", "mouse", TOGGLE);
  assert.match(on, /^Press the Space bar once\..*It stays on until Space is pressed again\. /);
  assert.match(on, /can be set to Hold: game mode is then on only while Space is held down\./);
  assert.match(gameSay("gameLook", "mouse", TOGGLE), /^Move the mouse: /);
  assert.match(gameSay("gameFly", "mouse", TOGGLE), /^Press the flying keys: W flies forward/);
  assert.equal(gameSay("gameEnd", "mouse", TOGGLE), "Press Space again. Game mode ends, and the letter keys are the tools' again.");
  assert.deepEqual(gameKeys("gameOn", TOGGLE), { keys: ["Space"] });
  assert.deepEqual(gameKeys("gameLook", TOGGLE), { keys: [], look: true });
  assert.deepEqual(gameKeys("gameFly", TOGGLE), { keys: ["W", "A", "S", "D"], press: "turns" });
  assert.deepEqual(gameKeys("gameEnd", TOGGLE), { keys: ["Space"] });
});

test("[in_2707] [in_2702] the flying step says what a flying key is outside game mode: D is Fly right while it is on and Dimension while it is off", () => {
  assert.match(gameSay("gameFly", "mouse", USUAL), / D is Fly right while game mode is on and Dimension while it is off\.$/);
  // no key is both: nothing is said of it
  const apart: GameInput = { ...USUAL, keys: { ...USUAL.keys, dimension: [] } };
  assert.doesNotMatch(gameSay("gameFly", "mouse", apart), /while game mode is on/);
});

test("[in_2707] [in_2705] what must be told stands on the steps that wait for the person, not on the last one, which goes the moment Space is let go", () => {
  for (const g of [USUAL, TOGGLE]) {
    const told = gameSay("gameOn", "mouse", g) + " " + gameSay("gameFly", "mouse", g),
      end = gameSay("gameEnd", "mouse", g);
    for (const must of [/Space \(game mode\) can be set to/, /needs a keyboard/, /Dimension while it is off/, g.spaceFly === "hold" ? /If you let go, game mode ends/ : /until Space is pressed again/]) {
      assert.match(told, must);
      assert.doesNotMatch(end, must);
    }
    assert.ok(end.length < gameSay("gameOn", "mouse", g).length);
  }
});

test("[in_2707] the flying keys are said and drawn as the person has set them, and a flying with no key is said so", () => {
  const set: GameInput = { spaceFly: "hold", keys: { flyForward: ["i"], flyBack: ["k"], flyLeft: ["j"], flyRight: [] } };
  assert.equal(gameSay("gameFly", "mouse", set), "Keep holding Space down and press the flying keys: I flies forward, K back, J left and no key right.");
  assert.deepEqual(gameKeys("gameFly", set), { keys: ["Space", "I", "J", "K"], press: "held" });
});

test("[in_2707] [in_2696] a trackpad is taught the arrow keys for looking around", () => {
  assert.match(gameSay("gameLook", "trackpad", USUAL), /^Keep the Space bar held down \(do not let go\) and slide a finger on the trackpad: the view turns from where the eye is, as the pointer moves across the crosshair\./);
  assert.match(gameSay("gameLook", "trackpad", TOGGLE), /^Slide a finger on the trackpad: /);
  const look = lessonsFor("trackpad").find((l) => l.id === "gameLook")!;
  assert.match(look.say, /The arrow keys turn it too/);
});

test("[in_2707] a step of the section is given as the settings have game mode, for a mouse and a trackpad; the other lessons are left as they are", () => {
  const input = { middleButton: "pan" as const, wheelReversed: false, ...TOGGLE };
  for (const env of ["mouse", "trackpad"] as const) {
    const on = lessonAsSet(lessonsFor(env).find((l) => l.id === "gameOn")!, env, input);
    assert.equal(on.say, gameSay("gameOn", env, TOGGLE));
    assert.deepEqual(on.demo.scene, { kind: "keys", keys: ["Space"] });
    assert.deepEqual(on.world, { kind: "keys", keys: ["Space"] });
    const fly = lessonAsSet(lessonsFor(env).find((l) => l.id === "gameFly")!, env, { ...input, spaceFly: "hold" });
    assert.deepEqual(fly.demo.scene, { kind: "keys", keys: ["Space", "W", "A", "S", "D"], press: "held" });
    const orbit = lessonsFor(env).find((l) => l.id === "orbit")!;
    assert.equal(lessonAsSet(orbit, env, input), orbit);
  }
});

test("[in_2707] as the app starts (Space held, W A S D, D for Dimension), the lessons in the list say the same as the settings make", () => {
  assert.equal(settings.input.spaceFly, "hold");
  for (const id of GAME_STEPS) {
    const l = lessonsFor("mouse").find((x) => x.id === id)!;
    assert.equal(l.say, gameSay(id, "mouse", settings.input), id);
    assert.ok(l.say.length > 0, id);
    assert.equal(l.demo.scene.kind, "keys", id);
    assert.equal(l.world?.kind, "keys", id);
  }
});
