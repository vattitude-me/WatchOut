// Entry point.
import { GameManager } from './game/GameManager';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const ui = document.getElementById('ui') as HTMLElement;
const game = new GameManager(canvas, ui);
game.start();

// Handy for debugging in the browser console.
(window as unknown as { game: GameManager }).game = game;
