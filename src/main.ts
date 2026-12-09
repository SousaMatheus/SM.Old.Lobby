import { OldLobbyApp } from './App';

const canvasHost = document.getElementById('canvas-host');
const uiRoot = document.getElementById('ui-root');

if (!canvasHost || !uiRoot) {
  throw new Error('Missing #canvas-host or #ui-root container in index.html');
}

const app = new OldLobbyApp(canvasHost, uiRoot);
void app.start();
