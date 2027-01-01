const assert = require('node:assert/strict');
const { FightModel } = require('../app/src/main/assets/game.js');

function createGame() {
    const game = new FightModel();
    game.start();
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

console.log('Game model tests passed');
