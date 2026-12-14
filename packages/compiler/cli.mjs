#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadExtension, writeEntry, writeSceneEntry } from './index.mjs';

const usage =
  'Usage: expo-widget-ui <Kind> ios|android <output.tsx> [--document] [--check] [--extensions <file>] [--icons <json>]';
const args = process.argv.slice(2);
if (args.includes('--help') || args.includes('-h')) {
  console.log(usage);
  process.exit(0);
}
const positional = [];
let check = false;
let documentMode = false;
let extensionFile;
let iconsFile;
for (let index = 0; index < args.length; index++) {
  const argument = args[index];
  if (argument === '--check') check = true;
  else if (argument === '--document') documentMode = true;
  else if (argument === '--extensions') {
    extensionFile = args[++index];
    if (!extensionFile) {
      console.error('Missing value for --extensions');
      process.exit(1);
    }
  } else if (argument === '--icons') {
    iconsFile = args[++index];
    if (!iconsFile) {
      console.error('Missing value for --icons');
      process.exit(1);
    }
  } else if (argument.startsWith('--')) {
    console.error('Unknown option: ' + argument);
    process.exit(1);
  } else positional.push(argument);
}
const [kind, platform, output] = positional;
if (!kind || !platform || !output || positional.length !== 3) {
  console.error(usage);
  process.exit(1);
}
if (!documentMode && (extensionFile || iconsFile)) {
  console.error('--extensions and --icons require --document');
  process.exit(1);
}
try {
  if (documentMode) {
    const extension = extensionFile
      ? loadExtension(pathToFileURL(resolve(extensionFile)))
      : undefined;
    const icons = iconsFile
      ? JSON.parse(readFileSync(resolve(iconsFile), 'utf8'))
      : undefined;
    writeEntry(output, { kind, platform, extension, icons }, check);
  } else {
    writeSceneEntry(output, { kind, platform }, check);
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}