// The supplied SVG is the branding source; PNGs are platform fallbacks only.
import fs from 'node:fs/promises';
import sharp from '../../frontend/node_modules/sharp/lib/index.js';
const root=new URL('../../',import.meta.url);
const write=(name,data)=>fs.writeFile(new URL(name,root),data);
const svg=await fs.readFile(new URL('frontend/src/design/assets/finkart-logo.svg',root),'utf8');
const mark=svg.replace(/<text .*?<\/text>/s,'').replace('viewBox="0 0 1254 1254"','viewBox="260 190 760 760"').replace('<path fill="url(#bg)" d="M0 0h1254v1254H0z"/>','');
for(const name of ['frontend/public/logo.svg','mobile/assets/logo.svg'])await write(name,svg);
for(const name of ['frontend/public/favicon.svg','frontend/src/design/assets/finkart-mark.svg','mobile/assets/mark.svg'])await write(name,mark);
await write('mobile/assets/brand.ts','export const logoMark = '+JSON.stringify(mark)+';\n');
const icon=await sharp(Buffer.from(mark)).resize(1024).flatten({background:'#e2efff'}).png().toBuffer();
await write('mobile/assets/icon.png',icon);await write('frontend/public/logo.png',icon);
const foreground=await sharp(Buffer.from(mark)).resize(620,620).extend({top:202,bottom:202,left:202,right:202,background:{r:0,g:0,b:0,alpha:0}}).png().toBuffer();
await write('mobile/assets/android-icon-foreground.png',foreground);
await write('mobile/assets/android-icon-monochrome.png',await sharp({create:{width:1024,height:1024,channels:4,background:'#ffffff'}}).composite([{input:foreground,blend:'dest-in'}]).png().toBuffer());
for(const size of [192,512])await write(`frontend/public/logo-${size}.png`,await sharp(Buffer.from(mark)).resize(size,size).flatten({background:'#e2efff'}).png().toBuffer());
await write('mobile/assets/favicon.png',await sharp(Buffer.from(mark)).resize(64,64).png().toBuffer());
console.log('Generated FinKart branding from the master SVG.');
