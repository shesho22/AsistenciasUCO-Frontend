#!/usr/bin/env node
// Convierte specs de Jasmine a Vitest y aplica los ajustes que el esquema oficial de Angular
// (`ng generate @schematics/angular:refactor-jasmine-vitest`) no resuelve.
//
// Uso (desde GestioAsistenciaFrontend, con `npm ci` hecho):
//   node scripts/convertir-specs-vitest.mjs <archivo.spec.ts|carpeta> [...]     convierte lo indicado
//   node scripts/convertir-specs-vitest.mjs --sin-esquema <archivo|carpeta> ... solo aplica los ajustes
//
// Pasos:
//   1. Esquema oficial de Angular sobre cada ruta (solo `*.spec.ts`; no toca e2e/ de Playwright).
//   2. Reloj simulado por prueba: el esquema coloca `vi.useFakeTimers()` en un `beforeEach` de todo el
//      `describe`, lo que cuelga las pruebas que esperan temporizadores reales. Aquí se retira ese
//      `beforeEach/afterEach` y se activa el reloj solo en las pruebas que lo usan (`it` con
//      `vi.advanceTimers...`). `src/test-setup.ts` vuelve al reloj real después de cada prueba.
//   3. Ajustes guiados por `tsc -p tsconfig.spec.json`: objetos parciales asignados a `MockedObject<T>`
//      (Jasmine los admitía), `lastCall` posiblemente indefinido, `mockReturnValue(undefined)`,
//      `mockResolvedValue()` sin argumento y `.withContext('x')` (Vitest: `expect(valor, 'x')`).
//   4. Informa lo que queda por revisar a mano (`jasmine.`, `TODO: vitest-migration`, errores de tsc).
//
// Equivalencias que NO son mecánicas y se revisan a mano:
//   - `toContain([..])` de Jasmine compara en profundidad; en Vitest se usa `toContainEqual`.
//   - `.calls.all()[i].returnValue` pasa a `mock.results[i].value`.
//   - `spy.and.callThrough()` sobre un espía existente pasa a `spy.mockRestore()`.
//   - Las pruebas con `done` quedan `async` sin esperar nada (queda un `;` suelto): se reescriben con `await firstValueFrom(...)`.
import { execSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const args = process.argv.slice(2);
const sinEsquema = args.includes('--sin-esquema');
const rutas = args.filter((a) => !a.startsWith('--'));
if (rutas.length === 0) {
  console.error('Indica al menos un archivo o carpeta con specs de Jasmine.');
  process.exit(2);
}

const normaliza = (p) => p.replace(/\\/g, '/');

function listarSpecs(ruta) {
  const abs = resolve(ruta);
  if (!existsSync(abs)) return [];
  if (statSync(abs).isFile()) return abs.endsWith('.spec.ts') ? [abs] : [];
  const salida = [];
  for (const e of readdirSync(abs)) {
    if (e === 'node_modules') continue;
    salida.push(...listarSpecs(join(abs, e)));
  }
  return salida;
}

const archivos = [...new Set(rutas.flatMap(listarSpecs))];
if (archivos.length === 0) {
  console.error('No hay archivos *.spec.ts en las rutas indicadas.');
  process.exit(2);
}

// ---------------------------------------------------------------- 1. esquema oficial
if (!sinEsquema) {
  for (const archivo of archivos) {
    const rel = normaliza(archivo).replace(normaliza(process.cwd()) + '/', '');
    execSync(
      `npx ng generate @schematics/angular:refactor-jasmine-vitest --include="${rel}" --fake-async=true --no-report`,
      { stdio: 'inherit' }
    );
  }
}

// ---------------------------------------------------------------- 2. reloj simulado por prueba
const PATRON_RELOJ = /vi\.(advanceTimers\w*|runAllTimers\w*|runOnlyPendingTimers\w*|runAllTicks|setSystemTime|getTimerCount|clearAllTimers|advanceTimersToNextTimer\w*)\(/;
const BLOQUE_HOISTED =
  /([ \t]*)beforeEach\(\(\) => \{\r?\n[ \t]*vi\.useFakeTimers\([^)]*\);\r?\n[ \t]*\}\);\r?\n[ \t]*afterEach\(\(\) => \{\r?\n[ \t]*vi\.useRealTimers\(\);\r?\n[ \t]*\}\);\r?\n/g;

/** Devuelve el índice de la llave que cierra la que abre en `inicio`, saltando cadenas y comentarios. */
function cerrarLlave(texto, inicio) {
  let profundidad = 0;
  for (let i = inicio; i < texto.length; i++) {
    const c = texto[i];
    const n = texto[i + 1];
    if (c === '/' && n === '/') {
      while (i < texto.length && texto[i] !== '\n') i++;
    } else if (c === '/' && n === '*') {
      i = texto.indexOf('*/', i + 2) + 1;
    } else if (c === "'" || c === '"') {
      for (i++; i < texto.length && texto[i] !== c; i++) if (texto[i] === '\\') i++;
    } else if (c === '`') {
      for (i++; i < texto.length && texto[i] !== '`'; i++) {
        if (texto[i] === '\\') i++;
        else if (texto[i] === '$' && texto[i + 1] === '{') {
          i = cerrarLlave(texto, i + 1);
        }
      }
    } else if (c === '{') profundidad++;
    else if (c === '}') {
      profundidad--;
      if (profundidad === 0) return i;
    }
  }
  return -1;
}

function avancesFueraDeLasPruebas(texto) {
  const rangos = [];
  const inicioIt = /(^|[^\w.])(it|test)(?:\.\w+)?\(/g;
  let m;
  while ((m = inicioIt.exec(texto))) {
    const flecha = texto.indexOf('=>', m.index);
    const llave = flecha < 0 ? -1 : texto.indexOf('{', flecha);
    if (llave < 0 || !/^=>\s*\{/.test(texto.slice(flecha, llave + 1))) continue;
    const fin = cerrarLlave(texto, llave);
    if (fin < 0) continue;
    rangos.push([llave, fin]);
    inicioIt.lastIndex = fin;
  }
  const patron = new RegExp(PATRON_RELOJ.source, 'g');
  let r;
  while ((r = patron.exec(texto))) {
    if (!rangos.some(([a, b]) => r.index > a && r.index < b)) return true;
  }
  return false;
}

function relojPorPrueba(texto) {
  if (!BLOQUE_HOISTED.test(texto)) return texto;
  BLOQUE_HOISTED.lastIndex = 0;
  let salida = texto.replace(BLOQUE_HOISTED, '');
  // Si hay avances del reloj fuera de un `it` (funciones auxiliares), el reloj simulado debe seguir global.
  if (avancesFueraDeLasPruebas(salida)) return texto;
  const inserciones = [];
  const inicioIt = /(^|[^\w.])(it|test)(?:\.\w+)?\(/g;
  let m;
  while ((m = inicioIt.exec(salida))) {
    const flecha = salida.indexOf('=>', m.index);
    if (flecha < 0) break;
    const llave = salida.indexOf('{', flecha);
    // la primera llave tras la flecha debe ser el cuerpo (flecha seguida de `{`, con o sin espacios)
    if (!/^=>\s*\{/.test(salida.slice(flecha, llave + 1))) continue;
    const fin = cerrarLlave(salida, llave);
    if (fin < 0) continue;
    const cuerpo = salida.slice(llave, fin + 1);
    if (PATRON_RELOJ.test(cuerpo) && !/vi\.useFakeTimers/.test(cuerpo)) {
      const linea = salida.lastIndexOf('\n', m.index) + 1;
      const sangria = (/^[ \t]*/.exec(salida.slice(linea))?.[0] ?? '') + '    ';
      inserciones.push([llave + 1, `\n${sangria}vi.useFakeTimers();`]);
    }
    inicioIt.lastIndex = llave + 1;
  }
  for (const [pos, txt] of inserciones.sort((a, b) => b[0] - a[0])) {
    salida = salida.slice(0, pos) + txt + salida.slice(pos);
  }
  return salida;
}

for (const archivo of archivos) {
  const original = readFileSync(archivo, 'utf8');
  const nuevo = relojPorPrueba(original);
  if (nuevo !== original) writeFileSync(archivo, nuevo, 'utf8');
}

// ---------------------------------------------------------------- 3. ajustes guiados por tsc
function ejecutarTsc() {
  try {
    return execSync('npx tsc -p tsconfig.spec.json --noEmit', { encoding: 'utf8', stdio: 'pipe' });
  } catch (e) {
    return `${e.stdout ?? ''}${e.stderr ?? ''}`;
  }
}

const conjunto = new Set(archivos.map(normaliza));
const enAlcance = (f) => conjunto.has(normaliza(resolve(f)));

function leerErrores(salida) {
  const errores = [];
  for (const linea of salida.split(/\r?\n/)) {
    const m = /^(.+?)\((\d+),(\d+)\): error (TS\d+): (.*)$/.exec(linea);
    if (m && enAlcance(m[1])) errores.push({ archivo: m[1], linea: +m[2], col: +m[3], codigo: m[4], mensaje: m[5] });
  }
  return errores;
}

function agrupar(errores) {
  const porArchivo = new Map();
  for (const e of errores) {
    if (!porArchivo.has(e.archivo)) porArchivo.set(e.archivo, []);
    porArchivo.get(e.archivo).push(e);
  }
  return porArchivo;
}

/** Añade `as <tipo>` justo tras la llave que cierra el literal que abre en la línea `i` (0-based). */
function castearLiteral(lineas, i, tipo) {
  const texto = lineas.join('\n');
  const desde = lineas.slice(0, i).join('\n').length + (i > 0 ? 1 : 0);
  const llave = texto.indexOf('{', desde + lineas[i].lastIndexOf('{'));
  const fin = cerrarLlave(texto, llave);
  if (fin < 0) return false;
  const nuevo = `${texto.slice(0, fin + 1)} as ${tipo}${texto.slice(fin + 1)}`;
  lineas.splice(0, lineas.length, ...nuevo.split('\n'));
  return true;
}

function ajustarSegunTsc() {
  const errores = leerErrores(ejecutarTsc());
  for (const [archivo, lista] of agrupar(errores)) {
    const lineas = readFileSync(archivo, 'utf8').split('\n');
    // de abajo hacia arriba para no desplazar las líneas pendientes
    for (const e of [...lista].sort((a, b) => b.linea - a.linea || b.col - a.col)) {
      const i = e.linea - 1;
      let s = lineas[i];
      if (['TS2532', 'TS18048', 'TS2488'].includes(e.codigo) && /\.lastCall(?!!)/.test(s)) {
        s = s.replace(/\.lastCall(?!!)/g, '.lastCall!');
      } else if (e.codigo === 'TS2345' && /parameter of type/.test(e.mensaje) && /Argument of type 'undefined'/.test(e.mensaje)) {
        s = s.replace(/mockReturnValue\(undefined\)/, 'mockReturnValue(undefined as never)');
        s = s.replace(/mockResolvedValue\(undefined\)/, 'mockResolvedValue(undefined as never)');
      } else if (e.codigo === 'TS2554') {
        s = s.replace('mockResolvedValue()', 'mockResolvedValue(undefined)');
      } else if (e.codigo === 'TS2339' && /withContext/.test(e.mensaje)) {
        s = s.replace(/expect\((.+?)\)\.withContext\(([^)]*)\)/, 'expect($1, $2)');
      } else if (e.codigo === 'TS2322') {
        const tipo = /type '(MockedObject<[^']*?>)(?: & [^']*)?'/.exec(e.mensaje)?.[1];
        const abreLiteral = /=\s*\{\s*$/.test(s);
        if (abreLiteral && tipo && !tipo.includes('...')) {
          lineas[i] = s;
          castearLiteral(lineas, i, `unknown as ${tipo}`);
          continue;
        }
        // propiedad de un literal (señales, espías de propiedades): se castea el literal que la contiene
        const sangria = s.length - s.trimStart().length;
        let j = i;
        while (j >= 0 && !(lineas[j].trim() && lineas[j].length - lineas[j].trimStart().length < sangria && /\{\s*$/.test(lineas[j]))) j--;
        if (j >= 0) {
          castearLiteral(lineas, j, 'never');
          continue;
        }
      }
      lineas[i] = s;
    }
    writeFileSync(archivo, lineas.join('\n'), 'utf8');
  }
}

ajustarSegunTsc();
ajustarSegunTsc(); // segunda pasada: algunos errores aparecen al resolver los anteriores

// ---------------------------------------------------------------- 4. pendientes
const pendientes = [];
for (const archivo of archivos) {
  readFileSync(archivo, 'utf8').split('\n').forEach((linea, i) => {
    if (/^\s*;\s*$/.test(linea)) pendientes.push(`${normaliza(archivo)}:${i + 1}: resto de un done() de Jasmine: la prueba ya no espera su callback; reescribirla con async/await (firstValueFrom)`);
    if (/jasmine\.|TODO: vitest-migration/.test(linea)) pendientes.push(`${normaliza(archivo)}:${i + 1}: ${linea.trim().slice(0, 140)}`);
  });
}
for (const e of leerErrores(ejecutarTsc())) pendientes.push(`${normaliza(e.archivo)}:${e.linea}: ${e.codigo} ${e.mensaje.slice(0, 140)}`);

try {
  execSync(`npx eslint ${archivos.map((a) => `"${a}"`).join(' ')}`, { stdio: 'pipe', encoding: 'utf8' });
} catch (e) {
  pendientes.push(`eslint (p. ej. imports que el esquema dejó sin uso):
${`${e.stdout ?? ''}`.trim()}`);
}

if (pendientes.length > 0) {
  console.log(`\nQuedan ${pendientes.length} puntos para revisar a mano:`);
  pendientes.forEach((p) => console.log(' - ' + p));
  process.exitCode = 1;
} else {
  console.log(`\nConversion terminada: ${archivos.length} specs sin pendientes de tipos.`);
}
