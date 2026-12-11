#!/usr/bin/env node
// TD-112: divergencia entre el frontend y el backend real, medida contra el access-catalog del backend (copia byte a byte en
// docs/contracts/external/backend/access-catalog.json, ver PROVENANCE.md).
// Falla (exit 1) si:
//   1. la copia del catalogo no coincide con su .sha256;
//   2. el frontend llama (metodo + ruta) algo que el backend no publica en el catalogo (ni como excepcion publica).
// Las rutas que el frontend llama a proposito aunque el backend no las publique van en SIN_BACKEND, con su motivo.
// La parte dinamica (el simulador atiende cada GET que el frontend usa) esta en mock-backend-rutas.spec.ts.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { rutasDelFrontend } from './rutas-frontend.mjs';

const raiz = process.cwd();
const dir = join(raiz, 'docs', 'contracts', 'external', 'backend');
const bytes = readFileSync(join(dir, 'access-catalog.json'));
const esperado = readFileSync(join(dir, 'access-catalog.sha256'), 'utf8').trim().split(/\s+/)[0];
const real = createHash('sha256').update(bytes).digest('hex');
const fallas = [];
if (real !== esperado) fallas.push(`access-catalog.json no coincide con su .sha256 (esperado ${esperado}, real ${real}).`);

const catalogo = JSON.parse(bytes.toString('utf8'));
const publicadas = [...catalogo.endpoints, ...(catalogo.exempt ?? [])].map((e) => ({ metodo: e.method, segmentos: e.path.split('/') }));

/** Rutas que el frontend llama y el backend no publica, con el motivo (vacio por ahora: cada una es divergencia real). */
const SIN_BACKEND = new Map([]);

for (const llamada of rutasDelFrontend(raiz)) {
  const clave = `${llamada.metodo} ${llamada.ruta}`;
  if (SIN_BACKEND.has(clave)) continue;
  // El primer segmento tras /api/vN puede ser un rol dinamico (`${segmento}/sesiones/calendario`): casa con cualquier literal.
  const segmentos = llamada.ruta.split('/');
  const existe = publicadas.some(
    (p) => p.metodo === llamada.metodo && p.segmentos.length === segmentos.length &&
      p.segmentos.every((s, i) => s === segmentos[i] || (/^\{.+\}$/.test(s) && segmentos[i] === '{p}') || (i === 3 && segmentos[i] === '{p}')),
  );
  if (!existe) fallas.push(`${clave} (${llamada.archivo}): el backend no la publica en access-catalog.json.`);
}

// 3. Lista generada de los GET del frontend que consume mock-backend-rutas.spec.ts (el simulador debe atender cada uno).
const getsFrontend = [...new Set(rutasDelFrontend(raiz).filter((r) => r.metodo === 'GET').map((r) => r.ruta))];
const archivoGet = join(raiz, 'src', 'app', 'core', 'interceptors', 'rutas-get-frontend.generated.ts');
const contenido = [
  '// Generado por scripts/check-simulador-rutas.mjs --write (npm run sync:simulador-rutas); no editar a mano.',
  '// GET que el frontend llama al backend (`{p}` = identificador). mock-backend-rutas.spec.ts exige que el simulador los atienda.',
  'export const RUTAS_GET_FRONTEND: readonly string[] = [',
  ...getsFrontend.map((r) => `  '${r}',`),
  '];',
  '',
].join('\n');
if (process.argv.includes('--write')) {
  writeFileSync(archivoGet, contenido);
} else {
  let actual = '';
  try { actual = readFileSync(archivoGet, 'utf8').replace(/\r\n/g, '\n'); } catch { /* ausente */ }
  if (actual !== contenido) fallas.push('rutas-get-frontend.generated.ts esta desactualizado: ejecuta `npm run sync:simulador-rutas`.');
}

if (fallas.length) {
  console.error('check-simulador-rutas: FALLA');
  for (const f of fallas) console.error(`  - ${f}`);
  process.exit(1);
}
console.log(`check-simulador-rutas: OK (${rutasDelFrontend(raiz).length} rutas del frontend publicadas por el backend).`);
