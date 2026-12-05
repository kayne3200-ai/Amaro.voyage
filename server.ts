import http from 'http';
import dotenv from 'dotenv';
import express from 'express';
import type { Express, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { register as registerTsx } from 'tsx/esm/api';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);

function loadFirebaseAppletConfig(): { projectId: string; firestoreDatabaseId: string } {
  const configPath = path.join(__dirname, 'firebase-applet-config.json');
  const raw = fs.readFileSync(configPath, 'utf8');
  const parsed = JSON.parse(raw);
  if (!parsed?.projectId || !parsed?.firestoreDatabaseId) {
    throw new Error('Configuration firebase-applet-config.json incomplète.');
  }
  return {
    projectId: String(parsed.projectId),
    firestoreDatabaseId: String(parsed.firestoreDatabaseId),
  };
}

async function initAmaroExpress(httpServer?: http.Server): Promise<Express> {
  registerTsx();
  const { createAmaroApp } = await import('./src/server/createAmaroApp');
  const { projectId, firestoreDatabaseId } = loadFirebaseAppletConfig();
  const app = createAmaroApp({
    projectId,
    databaseId: firestoreDatabaseId,
    rootDir: __dirname,
  });

  const distPath = path.join(__dirname, 'dist');
  const hasBuiltDist = fs.existsSync(path.join(distPath, 'index.html'));

  if (process.env.NODE_ENV !== 'production' || !hasBuiltDist) {
    if (process.env.DISABLE_HMR === undefined) {
      process.env.DISABLE_HMR = 'true';
    }
    const isHmrDisabled = process.env.DISABLE_HMR === 'true';
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ...(isHmrDisabled
          ? { hmr: false, ws: false }
          : httpServer
            ? { hmr: { server: httpServer } }
            : {}),
      },
      appType: 'spa',
    });
    if (isHmrDisabled) {
      app.get('/@vite/client', async (_req: Request, res: Response, next) => {
        try {
          const result = await vite.transformRequest('/@vite/client');
          if (!result?.code) {
            return next();
          }
          const wsFactorySignature = 'const createWebSocketModuleRunnerTransport = (options) => {';
          const patchedCode = result.code.includes(wsFactorySignature)
            ? result.code.replace(
                wsFactorySignature,
                'const createWebSocketModuleRunnerTransport = () => ({ async connect() {}, disconnect() {}, send() {} }); const _disabledWebSocketTransportFactory = (options) => {'
              )
            : result.code.replace(
                /transport\.connect\([^;]*\);?/g,
                '/* HMR disabled: WebSocket connection skipped */'
              );
          res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
          res.setHeader('Cache-Control', 'no-cache');
          res.send(patchedCode);
        } catch (err) {
          next(err);
        }
      });
    }
    app.use(vite.middlewares);
  } else {
    app.use(
      express.static(distPath, {
        setHeaders: (res, filePath) => {
          const base = path.basename(filePath);
          if (
            base === 'index.html' ||
            base === 'sw.js' ||
            base === 'registerSW.js' ||
            base === 'manifest.webmanifest'
          ) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      })
    );
    app.get('*', (_req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  return app;
}

function startServer() {
  let activeApp: Express | null = null;
  let initError: unknown = null;

  const server = http.createServer((req, res) => {
    if (activeApp) {
      activeApp(req, res);
      return;
    }
    void readyPromise.then((app) => {
      if (app) {
        app(req, res);
        return;
      }
      res.statusCode = 500;
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.end(
        initError instanceof Error
          ? `Erreur de démarrage serveur: ${initError.message}`
          : 'Erreur de démarrage serveur.'
      );
    });
  });

  const readyPromise = initAmaroExpress(server)
    .then((app) => {
      activeApp = app;
      return app;
    })
    .catch((err) => {
      initError = err;
      console.error('Server initialization error:', err);
      return null;
    });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`AMARO.VOYAGE server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
