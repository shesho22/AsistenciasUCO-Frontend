#!/usr/bin/env node
// TD-112: extrae las rutas HTTP que el frontend llama directamente (`http.<metodo>(`${environment.apiUrl}/...`)`, con
// alias de clase `private readonly base = `${environment.apiUrl}/x``) y las normaliza (`${...}` -> `{p}`).
// Lo usan check-simulador-rutas.mjs (divergencia contra el access-catalog del backend) y la prueba del simulador.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

function listar(dir) {
  const salida = [];
  for (const nombre of readdirSync(dir)) {
    const ruta = join(dir, nombre);
    if (statSync(ruta).isDirectory()) salida.push(...listar(ruta));
    else if (ruta.endsWith('.ts') && !ruta.endsWith('.spec.ts')) salida.push(ruta);
  }
  return salida;
}

const BASES = { 'environment.apiUrl': '/api/v1', 'environment.apiV2Url': '/api/v2' };

/** Devuelve [{ metodo, ruta, archivo }] con la ruta sin query y con `{p}` en cada interpolacion. */
export function rutasDelFrontend(raiz = process.cwd()) {
  const resultado = [];
  const src = join(raiz, 'src', 'app');
  for (const archivo of listar(src)) {
    if (archivo.includes(`${sep}mocks${sep}`) || archivo.includes(`${sep}testing${sep}`)) continue;
    const texto = readFileSync(archivo, 'utf8');
    if (!/environment\.(apiUrl|apiV2Url)/.test(texto)) continue;
    // Alias de clase: `x = `${environment.apiUrl}/algo`` o `x = environment.apiUrl`.
    const alias = new Map();
    for (const m of texto.matchAll(/(?:private|protected|public)?\s*(?:readonly\s+)?(\w+)\s*=\s*(?:`\$\{(environment\.api(?:V2)?Url)\}([^`]*)`|(environment\.api(?:V2)?Url))\s*;/g)) {
      const base = m[2] ?? m[4];
      alias.set(m[1], BASES[base] + (m[3] ?? ''));
    }
    const genericos = '<[^()<>]*(?:<[^()<>]*(?:<[^()<>]*>[^()<>]*)*>[^()<>]*)*>';
    const patron = new RegExp(String.raw`\.(get|post|put|patch|delete)\s*(?:${genericos})?\(\s*(?:` + '`([^`]*)`' + String.raw`|'([^']*)')`, 'g');
    for (const m of texto.matchAll(patron)) {
      let literal = m[2] ?? m[3];
      let ruta = null;
      const directo = literal.match(/^\$\{(environment\.api(?:V2)?Url)\}(.*)$/s);
      const porAlias = literal.match(/^\$\{(?:this\.)?(\w+)\}(.*)$/s);
      if (directo) ruta = BASES[directo[1]] + directo[2];
      else if (porAlias && alias.has(porAlias[1])) ruta = alias.get(porAlias[1]) + porAlias[2];
      if (!ruta) continue;
      ruta = ruta.split('?')[0].replace(/\$\{[^}]*\}/g, '{p}');
      resultado.push({ metodo: m[1].toUpperCase(), ruta, archivo: relative(raiz, archivo).split(sep).join('/') });
    }
  }
  const unicas = new Map();
  for (const r of resultado) unicas.set(`${r.metodo} ${r.ruta}`, r);
  return [...unicas.values()].sort((a, b) => `${a.ruta} ${a.metodo}`.localeCompare(`${b.ruta} ${b.metodo}`));
}

if (import.meta.url === `file:///${process.argv[1].split(sep).join('/')}` || process.argv[1]?.endsWith('rutas-frontend.mjs')) {
  const rutas = rutasDelFrontend();
  console.log(rutas.map((r) => `${r.metodo} ${r.ruta}  (${r.archivo})`).join('\n'));
  console.log(`\n${rutas.length} rutas`);
}
