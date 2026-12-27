import {rmSync,cpSync,copyFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const dest=fileURLToPath(new URL("../public/",import.meta.url));
rmSync(dest,{recursive:true,force:true});
cpSync(new URL("out/",import.meta.url),dest,{recursive:true});
copyFileSync(new URL("THIRD_PARTY_NOTICES.txt",import.meta.url),dest+"THIRD_PARTY_NOTICES.txt");
