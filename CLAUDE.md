# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is an Electron desktop application built with Vite, created using Electron Forge. The project follows a standard Electron architecture with separate main, renderer, and preload processes.

## Development Commands

```bash
# Start development server with hot reload
npm start

# Package the application
npm run package

# Build distributable packages
npm run make

# Publish the application
npm run publish

# Lint (currently not configured)
npm run lint
```

## Architecture

### Core Structure
- **Main Process** (`src/main.js`): Electron main process, creates browser windows and handles app lifecycle
- **Renderer Process** (`src/renderer.js`): Frontend code that runs in the browser window context
- **Preload Script** (`src/preload.js`): Currently minimal, bridges main and renderer processes securely
- **HTML Entry** (`index.html`): Main window template loaded by the renderer

### Build Configuration
- **Electron Forge**: Uses `forge.config.js` for packaging and distribution configuration
- **Vite Integration**: Three separate Vite configurations:
  - `vite.main.config.mjs`: Main process build
  - `vite.preload.config.mjs`: Preload script build  
  - `vite.renderer.config.mjs`: Renderer process build
- **Security Fuses**: Configured in forge.config.js with security-focused settings (ASAR integrity, cookie encryption, etc.)

### Current State
- Basic "Hello World" application with development server integration
- DevTools automatically opened in development
- Standard Electron window management (800x600 default size)
- Squirrel startup handling for Windows installations

## Key Files
- `src/main.js`: Main Electron process and window creation
- `forge.config.js`: Electron Forge configuration with security fuses
- `package.json`: Dependencies and npm scripts
- `index.html`: Main window template