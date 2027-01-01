const assert = require('node:assert/strict');
const art = require('../app/src/main/assets/art.js');
const { FightModel } = require('../app/src/main/assets/game.js');

const model = new FightModel();
model.start();
model.press('punch');
model.player.actionTime = 0.08;
const strikePose = art.getPose(model.player, 0.08);
model.player.actionTime = 0.16;
const followPose = art.getPose(model.player, 0.16);
assert.notDeepEqual(strikePose.frontHand, art.POSES.idle.frontHand);
assert.notDeepEqual(followPose.frontHand, strikePose.frontHand);
const halfway = art.blendPose(art.POSES.idle, art.POSES.specialHit, 0.5);
assert.equal(halfway.frontHand[0], (art.POSES.idle.frontHand[0] + art.POSES.specialHit.frontHand[0]) / 2);
assert.equal(halfway.weaponAngle, (art.POSES.idle.weaponAngle + art.POSES.specialHit.weaponAngle) / 2);
console.log('Art pose tests passed');
