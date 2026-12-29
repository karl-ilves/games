import { defineConfig } from 'vite';
import { resolve } from 'path';

export default defineConfig({
  base: '/',
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        metro: resolve(__dirname, 'games/metro/index.html'),
        breakout: resolve(__dirname, 'games/breakout/index.html'),
        snake: resolve(__dirname, 'games/snake/index.html'),
        tetris: resolve(__dirname, 'games/tetris/index.html'),
        gungame: resolve(__dirname, 'games/gungame/index.html'),
        floorislava: resolve(__dirname, 'games/floorislava/index.html'),
        creator: resolve(__dirname, 'games/creator/index.html'),
        play: resolve(__dirname, 'games/play/index.html'),
        emergency911: resolve(__dirname, 'games/911simulator/index.html'),
        treehouse: resolve(__dirname, 'games/treehouse/index.html')
      },
      output: {
        entryFileNames: 'assets/[name]-v5-[hash].js',
        chunkFileNames: 'assets/[name]-v5-[hash].js'
      }
    }
  }
});
