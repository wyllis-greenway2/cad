// The tutorial's section on game mode (`dec_game_mode_lesson`, `in_2707`: "we need to include a section in the beginning of the tutorial about how to use game mode. That section should be early after the world
// view manipulation lessons of drag, pan, zoom etc."): where it stands, what its steps say for Space held and Space switched and for the keys as they are set, how a flight is read into facts, and what passes it.
// After review: turning and flying are counted only while their own step is on show, and what must be told stands on the steps that wait for the person. The rules only (no page). Written to be run in a testing session.
import test from "node:test";
import assert from "node:assert/strict";
import { settings } from "../src/shared/settings.ts";
import { ACTIONS, observe, type Facts } from "../src/interaction/guide/facts.ts";
import { GROUNDED, flightDid, flightSet, type Counted, type Flight } from "../src/interaction/guide/flight.ts";
import { ARROWS, GAME_STEPS, gameAgain, gameKeys, gameSay, letGo, lessonAsSet, lessonsFor, sequencesFor, type GameInput } from "../src/interaction/guide/lessons.ts";
import { did, enter, fresh, isLearned, learnedCount, markStands, pick, setMark, type PickCtx } from "../src/interaction/guide/progress.ts";
import { noticeFor } from "../src/interaction/guide/notice.ts";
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
  ring: { open: false, level: "root" }, straight: false, sketching: false, tool: null, circles: 0, faceCircles: 0, facePlanes: 0, region: false, arrow: false, pick: { whole: false, faces: 0, edges: 0, flat: 0, side: 0 }, circlesPicked: 0, mover: "none", rim: { fillet: false, chamfer: false },
  sizes: 0, steps: [], bodies: 0, history: false, pending: false, panel: null, editing: false, cut: false, shown: false, tabs: 0, eyes: 0, offers: 0, hiddenBodies: 0, bodyEyes: 0, bar: null, picked: 0, toolPoints: 0, linesChosen: false, asking: false, curvesPicked: 0, bodiesPicked: 0, relations: [], pass: { sketchSeen: false, sketchPutAway: false, bodyShownAgain: false }, cursor: 0, wallPull: false, faceSketching: false, redoable: false, pulled: false, offsets: 0, coaxial: false, pickedCircle: false, joined: false, diameters: 0, locked: 0, busy: false, dragging: false, typing: false, flatPull: false,
  game: { on: false, held: false, looked: false, arrows: [false, false, false, false], keys: [false, false, false, false], flew: false, ...game },
});
/** every arrow key, or every flying key, pressed long enough to count: each is counted by itself (`in_2897`, `in_2902`) */
const ARROW_TURNS = [{ right: -1, up: 0 }, { right: 0, up: 1 }, { right: 0, up: -1 }, { right: 1, up: 0 }]; // (left, up, down, right)
const FLY_WALKS = [{ forward: 1, right: 0 }, { forward: 0, right: -1 }, { forward: -1, right: 0 }, { forward: 0, right: 1 }]; // (forward, left, back, right)
const arrow = (f: Flight, k: number, count = ALL): Flight => flightDid(f, { type: "turn", right: ARROW_TURNS[k]!.right * MIN.turnPx * MIN.radPerPx, up: ARROW_TURNS[k]!.up * MIN.turnPx * MIN.radPerPx, eye: true }, MIN, count);
const walk = (f: Flight, k: number, count = ALL, dt = MIN.flySec * 1.1): Flight => flightDid(f, { type: "walk", ...FLY_WALKS[k]!, dt }, MIN, count);
const flyAll = (f: Flight, count = ALL): Flight => [0, 1, 2, 3].reduce((g, k) => walk(g, k, count), f);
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

test("[in_2707] [in_2962] a touch screen and a pen have no game mode section (it needs a keyboard and a held mouse); a touch screen has no Zoom step either", () => {
  for (const [env, first] of [["touch", ["orbit", "pan", "plane"]], ["pen", ["orbit", "pan", "zoom", "plane"]]] as const) {
    const ids = sequencesFor(env).map((q) => q.id);
    assert.deepEqual(ids.slice(0, first.length), first, env);
    assert.ok(!ids.includes("game"), env);
    assert.equal(lessonsFor(env).filter((l) => l.seq === "game").length, 0, env);
  }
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

test("[in_2707] [in_2897] [in_2902] a flight is read from the hands: turning counts after more than a twitch of the pointer, or once all four arrow keys have turned; flying once all four flying keys have moved the view, each for more than a tap", () => {
  let f = flightSet(GROUNDED, true);
  assert.deepEqual([f.on, f.looked, f.flew], [true, false, false]);
  f = flightDid(f, { type: "swivel", dx: MIN.turnPx / 2, dy: 0 }, MIN, LOOK);
  assert.equal(f.looked, false, "half the way is a twitch");
  f = flightDid(f, { type: "swivel", dx: 0, dy: MIN.turnPx / 2 + 1 }, MIN, LOOK);
  assert.equal(f.looked, true);
  // the arrow keys: each counted by itself
  let k = flightSet(GROUNDED, true);
  for (const n of [0, 1, 2]) {
    k = arrow(k, n, LOOK);
    assert.equal(k.arrows[n], true);
    assert.equal(k.looked, false, `${n + 1} of four arrow keys`);
  }
  k = arrow(k, 3, LOOK);
  assert.equal(k.looked, true);
  // flying: the time each key moves the view
  f = walk(f, 0, FLY, MIN.flySec / 2);
  assert.equal(f.keys[0], false, "a tap is not flying");
  f = flightDid(f, { type: "walk", forward: 0, right: 0, dt: 10 }, MIN, FLY);
  assert.equal(f.keys[0], false, "time with the view at rest is not flying");
  for (const n of [0, 1, 2]) f = walk(f, n, FLY);
  assert.deepEqual([...f.keys], [true, true, true, false]);
  assert.equal(f.flew, false, "one flying key is not yet used");
  f = walk(f, 3, FLY);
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
  f = flyAll(f, LOOK);
  assert.equal(f.flew, false);
  f = flightDid(f, { type: "swivel", dx: MIN.turnPx - 1, dy: 0 }, MIN, LOOK);
  assert.equal(f.looked, false);
  f = flightDid(f, { type: "swivel", dx: 2, dy: 0 }, MIN, LOOK);
  assert.equal(f.looked, true);
  // its "Got it", and the wait for the next tag: nothing is counted
  f = flyAll(f, NONE);
  assert.equal(f.flew, false);
  assert.equal(enter(game, facts({ on: f.on, held: f.held, looked: f.looked, flew: f.flew }), ctx)?.id, "gameFly");
  // Fly with the keys is on show: flying is counted from nothing
  f = walk(f, 0, FLY);
  assert.equal(f.flew, false);
  f = flyAll(f, FLY);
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
  f = flyAll(f, NONE);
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
  const ended = flightSet(flyAll(flightSet(GROUNDED, true), FLY), false);
  assert.deepEqual([ended.on, ended.flew], [false, true]);
  assert.equal(flightSet(ended, false), ended, "said again, nothing changes");
  assert.deepEqual(flightSet(ended, true), { ...GROUNDED, on: true });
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
  assert.equal(gameAgain(USUAL), "Game mode ended. ");
  assert.match(gameAgain(TOGGLE), /^Game mode is off\. Press Space once/);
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

test("[in_2707] [in_2895] Space held: the words say hold and let go, in a few words; the picture is the Space bar held under the keys", () => {
  assert.equal(gameSay("gameOn", "mouse", USUAL), "Hold Space down to enter game mode.");
  assert.equal(gameSay("gameLook", "mouse", USUAL), "Move the mouse or press the arrow keys while holding Space.");
  assert.equal(gameSay("gameFly", "mouse", USUAL), "Press each of W, A, S and D while holding Space. (D is Dimension outside game mode.)");
  assert.equal(gameSay("gameEnd", "mouse", USUAL), "Let go of Space.");
  assert.deepEqual(gameKeys("gameOn", USUAL), { keys: ["Space"], press: "held" });
  assert.deepEqual(gameKeys("gameLook", USUAL), { keys: ["Space", ...ARROWS], press: "held", look: true }, "the arrow keys, and the pointer's sweep for a mouse (`in_2902`)");
  assert.deepEqual(gameKeys("gameLook", USUAL, "trackpad"), { keys: ["Space", ...ARROWS], press: "held" }, "no sweep for a trackpad");
  assert.deepEqual(gameKeys("gameFly", USUAL), { keys: ["Space", "W", "A", "S", "D"], press: "held" });
  assert.deepEqual(gameKeys("gameEnd", USUAL), { keys: ["Space"], press: "released" });
});

test("[in_2707] [in_2895] Space set to Toggle in Settings: the words say press and press again, and no key is drawn held", () => {
  assert.equal(gameSay("gameOn", "mouse", TOGGLE), "Press Space to enter game mode.");
  assert.equal(gameSay("gameLook", "mouse", TOGGLE), "Move the mouse or press the arrow keys to look around.");
  assert.equal(gameSay("gameFly", "mouse", TOGGLE), "Press each of W, A, S and D to move. (D is Dimension outside game mode.)");
  assert.equal(gameSay("gameEnd", "mouse", TOGGLE), "Press Space again.");
  assert.deepEqual(gameKeys("gameOn", TOGGLE), { keys: ["Space"] });
  assert.deepEqual(gameKeys("gameLook", TOGGLE), { keys: [...ARROWS], press: "turns", look: true });
  assert.deepEqual(gameKeys("gameFly", TOGGLE), { keys: ["W", "A", "S", "D"], press: "turns" });
  assert.deepEqual(gameKeys("gameEnd", TOGGLE), { keys: ["Space"] });
});

test("[in_2707] [in_2702] the flying step says what a flying key is outside game mode: D is Dimension", () => {
  assert.match(gameSay("gameFly", "mouse", USUAL), / \(D is Dimension outside game mode\.\)$/);
  // no key is both: nothing is said of it
  const apart: GameInput = { ...USUAL, keys: { ...USUAL.keys, dimension: [] } };
  assert.doesNotMatch(gameSay("gameFly", "mouse", apart), /outside game mode/);
});

test("[in_2897] [in_2902] as keys are used, the step asks only for the ones left", () => {
  assert.equal(gameSay("gameFly", "mouse", { ...USUAL, flown: [true, false, false, false] }), "Press A, S and D too while holding Space. (D is Dimension outside game mode.)");
  assert.equal(gameSay("gameFly", "mouse", { ...USUAL, flown: [true, true, true, false] }), "Press D too while holding Space. (D is Dimension outside game mode.)");
  assert.equal(gameSay("gameLook", "mouse", { ...USUAL, arrowed: [true, false, false, false] }), "Press ↑, ↓ and → too while holding Space.");
  assert.equal(gameSay("gameLook", "mouse", { ...TOGGLE, arrowed: [true, true, true, false] }), "Press → too.");
});

test("[in_2707] the flying keys are said and drawn as the person has set them, and a flying with no key is said so", () => {
  const set: GameInput = { spaceFly: "hold", keys: { flyForward: ["i"], flyBack: ["k"], flyLeft: ["j"], flyRight: [] } };
  assert.equal(gameSay("gameFly", "mouse", set), "Press each of I, J, K and no key while holding Space.");
  assert.deepEqual(gameKeys("gameFly", set), { keys: ["Space", "I", "J", "K"], press: "held" });
});

test("[in_2707] [in_2696] a trackpad is taught the arrow keys for looking around, not the pointer", () => {
  assert.equal(gameSay("gameLook", "trackpad", USUAL), "Press each arrow key while holding Space.");
  assert.equal(gameSay("gameLook", "trackpad", TOGGLE), "Press each arrow key to look around.");
  const look = lessonsFor("trackpad").find((l) => l.id === "gameLook")!;
  assert.equal(look.say, gameSay("gameLook", "trackpad", settings.input));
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
    assert.equal(lessonAsSet(orbit, env, input).say, orbit.say); // (a view gesture is made again from the list of controls, `dec_controls_one_list`: its words are the same)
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

test("[in_4151] the bar's mark pressed where it stands, with lessons learned out of order, is told from a move of the mark", () => {
  const seqs = sequencesFor("mouse"),
    p = { ...fresh(), learned: ["orbit", "pan", "zoom", "plane", "undo", "redo"] }, // (game mode not done; Undo and Redo learned by their keys, early)
    k = learnedCount(p, seqs);
  assert.equal(k, 6);
  assert.equal(markStands(p, seqs, k), true, "the mark stands at a count: a press there must not rewrite what is learned");
  assert.notDeepEqual([...setMark(p, seqs, k).learned].sort(), [...p.learned].sort(), "which setMark would do");
  assert.equal(markStands(p, seqs, k - 1), false, "a mark moved is a move");
  const inOrder = { ...fresh(), learned: seqs.slice(0, 4).map((q) => q.id) };
  assert.equal(markStands(inOrder, seqs, 4), false, "learned in order: the press is the old reset of the lesson there");
  assert.deepEqual(setMark(inOrder, seqs, 4).learned, inOrder.learned);
});

test("[in_4151] \"Bring the part into view\" is said only of a part that is there", () => {
  const seqs = sequencesFor("mouse"),
    left = seqs.slice(seqs.findIndex((q) => q.id === "solid")),
    order = seqs.map((q) => q.id),
    f: Facts = { ...facts(), circles: 1 }; // (a circle drawn, nothing picked: the step "pick the circle" holds)
  assert.equal(noticeFor(f, "mouse", left, order)?.id, "notice:hidden", "as before when nothing says otherwise");
  assert.equal(noticeFor(f, "mouse", left, order, () => true)?.id, "notice:hidden", "the part is there and out of sight");
  const gone = noticeFor(f, "mouse", left, order, () => false);
  assert.ok(gone && gone.id !== "notice:hidden" && gone.id !== "notice:hiddenEmpty", `a part that is not there is not out of sight: ${gone?.id}`);
});
