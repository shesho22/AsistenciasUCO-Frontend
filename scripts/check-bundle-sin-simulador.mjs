#!/usr/bin/env node
// TD-106: el backend simulado (interceptor y datos de src/app/core/mocks) no debe viajar en el bundle de produccion.
// Se sustituye por stubs vacios con `fileReplacements` en angular.json (configuracion `production`); solo la
// configuracion `e2e` y `development` lo incluyen. Este chequeo busca marcadores exclusivos del simulador en la
// salida de `npm run build` y falla si aparece alguno.
//
// Uso: npm run build && node scripts/check-bundle-sin-simulador.mjs [directorio de salida]
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

// Cadenas que solo existen en el simulador (archivo de origen entre parentesis). Si alguien las cambia, el chequeo
// avisa de que el marcador quedo obsoleto en vez de pasar en falso.
const MARCADORES = [
  ['REC-MOCK-1', 'src/app/core/mocks/mock-data-store.ts'],
  ['Semana institucional', 'src/app/core/mocks/mock-data-store.ts'],
  ['Alerta de pérdida por inasistencias', 'src/app/core/mocks/mock-notificaciones.ts'],
  ['Coordinador de Prueba', 'src/app/core/mocks/mock-programas.ts'],
];

const salida = process.argv[2] ?? 'dist/gestio-asistencia-frontend/browser';

function listarJs(dir) {
  const archivos = [];
  for (const entrada of readdirSync(dir)) {
    const ruta = join(dir, entrada);
    if (statSync(ruta).isDirectory()) archivos.push(...listarJs(ruta));
    else if (entrada.endsWith('.js')) archivos.push(ruta);
  }
  return archivos;
}

const obsoletos = MARCADORES.filter(([texto, origen]) => !readFileSync(origen, 'utf8').includes(texto));
if (obsoletos.length > 0) {
  console.error('[bundle-sin-simulador] Marcadores que ya no estan en su origen (actualiza MARCADORES):');
  obsoletos.forEach(([texto, origen]) => console.error(` - "${texto}" en ${origen}`));
  process.exit(1);
}

if (!existsSync(salida)) {
  console.error(`[bundle-sin-simulador] No existe ${salida}. Ejecuta antes \`npm run build\` (produccion).`);
  process.exit(1);
}

const hallazgos = [];
for (const archivo of listarJs(salida)) {
  const contenido = readFileSync(archivo, 'utf8');
  for (const [texto] of MARCADORES) {
    if (contenido.includes(texto)) hallazgos.push(`${archivo}: "${texto}"`);
  }
}

if (hallazgos.length > 0) {
  console.error('[bundle-sin-simulador] FALLO: el bundle contiene datos del backend simulado:');
  hallazgos.forEach((h) => console.error(' - ' + h));
  process.exit(1);
}
console.log(`[bundle-sin-simulador] PASSED: ${MARCADORES.length} marcadores del simulador ausentes en ${salida}.`);
