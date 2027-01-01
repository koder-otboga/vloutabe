const assert = require('node:assert/strict');
const { FightModel, TECHNIQUES, OPPONENTS, defaultProgress } = require('../app/src/main/assets/game.js');

function createGame(options = {}) {
    const game = new FightModel();
    game.start(options);
    game.updateAI = () => {};
    game.enemy.x = game.player.x + 60;
    return game;
}

function step(game, frames) {
    for (let i = 0; i < frames; i += 1) {
        game.update(1 / 60);
    }
}

{
    const game = createGame();
    assert.equal(game.press('punch'), true);
    step(game, 24);
    assert.equal(game.enemy.health, 93);
    assert.ok(game.player.energy < 100);
}

{
    const game = createGame();
    game.aiInput.block = true;
    game.press('punch');
    step(game, 24);
    assert.ok(game.enemy.health > 97 && game.enemy.health < 100);
    assert.ok(game.enemy.energy < 100);
}

{
    const game = createGame();
    game.player.energy = 10;
    assert.equal(game.press('special'), false);
    assert.equal(game.player.action, null);
}

{
    const game = createGame();
    assert.equal(game.press('jump'), true);
    assert.equal(game.player.grounded, false);
    step(game, 60);
    assert.equal(game.player.grounded, true);
    assert.equal(game.player.y, 438);
}

{
    const game = createGame();
    game.enemy.health = 1;
    game.press('punch');
    step(game, 24);
    assert.equal(game.state, 'gameover');
    assert.equal(game.winner, 'player');
}

{
    const game = createGame();
    game.timeLeft = 0.01;
    game.update(0.04);
    assert.equal(game.state, 'gameover');
    assert.equal(game.winner, 'draw');
}

{
    const game = createGame({ weapon: 'neon', armor: 'iron', opponent: 'ronin' });
    assert.equal(game.player.maxHealth, 120);
    assert.equal(game.player.damageMultiplier, 1.2);
    assert.equal(game.player.damageReduction, 0.1);
    assert.equal(game.enemy.maxHealth, 100);
    assert.equal(game.enemy.label, 'Ронин');
    game.press('punch');
    step(game, 24);
    assert.ok(game.enemy.health < 93);
}

{
    const game = createGame({ armor: 'lunar', opponent: 'rookie' });
    assert.equal(game.player.maxHealth, 140);
    assert.equal(game.player.damageReduction, 0.2);
    assert.equal(game.enemy.maxHealth, 80);
}

for (const technique of TECHNIQUES) {
    const game = createGame({ techniques: [technique.id] });
    technique.sequence.forEach(action => game.press(action));
    assert.equal(game.player.technique.id, technique.id);
    step(game, 45);
    assert.ok(game.enemy.health < 100);
}

{
    const game = createGame();
    game.press('punch');
    step(game, 50);
    assert.equal(game.comboSequence.length, 0);
}

{
    const progress = defaultProgress();
    assert.equal(progress.coins, 120);
    assert.equal(progress.unlocked[0], OPPONENTS[0].id);
    assert.equal(OPPONENTS.length, 4);
}

console.log('Game model tests passed');
