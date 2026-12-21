import { readFile, writeFile } from 'node:fs/promises';
const path = 'android/app/src/main/AndroidManifest.xml';
let xml = await readFile(path, 'utf8');
const permissions = [
  'android.permission.INTERNET',
  'android.permission.RECORD_AUDIO',
  'android.permission.POST_NOTIFICATIONS'
];
for (const permission of permissions) {
  const tag = `<uses-permission android:name="${permission}" />`;
  if (!xml.includes(tag)) xml = xml.replace('<application', `${tag}\n    <application`);
}
await writeFile(path, xml);
console.log('Added network, microphone, and notification permissions.');
