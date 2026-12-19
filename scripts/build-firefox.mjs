import {mkdir, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {buildMapketplaceExtensionZipBytes} from '../src/utils/extensionBundle.ts';

const output = resolve(process.argv[2] || 'dist-firefox/Bazaar-firefox.zip');
await mkdir(resolve(output, '..'), {recursive: true});
await writeFile(output, buildMapketplaceExtensionZipBytes());
console.log('Built ' + output);
