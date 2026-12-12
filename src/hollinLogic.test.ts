import test from "node:test";
import assert from "node:assert/strict";
import {
  createWashState,
  getLocationCaption,
  groundHeight,
  pathFactor,
  resolveWalkerConstraints,
  shoreZ,
  stampWash,
  walkSurfaceHeight,
  type BoxCollider,
  type CircleCollider,
} from "./hollinLogic";

test("shore and lake terrain heights transition cleanly across shoreline", () => {
  const sz = shoreZ(0);
  assert.ok(groundHeight(0, sz - 4) < 0, "lakebed is below water level");
  assert.ok(groundHeight(0, sz + 6) > 0.4, "meadow rises above water level");
  assert.ok(
    walkSurfaceHeight(0, -15) > 0.6,
    "jetty deck stays above water out over the lake",
  );
});

test("wash map stamps outward with distance*0.4s and tracks change flag", () => {
  const wash = createWashState();
  const changed1 = stampWash(wash, 0, 5, 10.0, 3.6);
  assert.equal(changed1, true);
  assert.ok(wash.coveredCells > 20, "stamps cells around walker");

  // Re-stamping exact same spot at later time should not overwrite earlier firstTime
  const changedLater = stampWash(wash, 0, 5, 25.0, 3.6);
  assert.equal(changedLater, false, "already-covered cells keep first arrival time");

  // Verify center cell has time ~10.0 and edge cell has time > center cell
  const cx = Math.floor((0 + 64) / 0.5);
  const cz = Math.floor((5 + 64) / 0.5);
  const centerIdx = (cz * 256 + cx) * 4;
  const edgeIdx = (cz * 256 + (cx + 4)) * 4; // 2.0m east
  assert.ok(wash.data[centerIdx] > 0.9);
  assert.ok(wash.data[centerIdx + 1] >= 10.0 && wash.data[centerIdx + 1] < 10.3);
  assert.ok(wash.data[edgeIdx + 1] > wash.data[centerIdx + 1] + 0.5);
});

test("walker cannot enter lake off-jetty, but can walk along jetty to end", () => {
  const circles: CircleCollider[] = [{ x: -28.5, z: 13.5, r: 0.9, kind: "oak" }];
  const boxes: BoxCollider[] = [
    { minX: -24.3, maxX: -17.7, minZ: 15.8, maxZ: 21.2, kind: "cottage" },
  ];

  // Off jetty: trying to walk into lake at x=12, z=-5 clamps to shore
  const shoreClamped = resolveWalkerConstraints(12, 2, 12, -5, circles, boxes);
  assert.ok(shoreClamped.z >= shoreZ(12) + 0.3);

  // On jetty: walking out from z=-2 to z=-20 succeeds
  const onJetty = resolveWalkerConstraints(0, -2, 0.2, -20, circles, boxes);
  assert.equal(onJetty.z, -20);
  assert.ok(Math.abs(onJetty.x) <= 0.85);

  // Colliding with cottage pushes walker outside cottage box
  const outsideCottage = resolveWalkerConstraints(-16, 18, -18.0, 18.0, circles, boxes);
  assert.ok(outsideCottage.x >= -17.7 + 0.35);
});

test("location captions and path factor detect landmarks accurately", () => {
  assert.equal(getLocationCaption(0, -15), "hollin water, the jetty");
  assert.equal(getLocationCaption(-18, 18), "hollin water, the cottage");
  assert.equal(getLocationCaption(25, 18), "hollin water, the orchard");
  assert.equal(getLocationCaption(42, 30), "hollin water, the beehives");
  assert.equal(getLocationCaption(0, 1.5), "hollin water, the shore");
  assert.ok(pathFactor(0, 4) > 0.5);
});
