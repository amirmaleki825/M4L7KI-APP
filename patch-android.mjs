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
// Android 11+ hides other apps' components (e.g. the system speech-recognition
// service) unless the app declares it needs to see them via <queries>.
// Without this, SpeechRecognizer.isRecognitionAvailable() reports false even
// when a recognizer is installed, and the mic feature silently refuses to start.
if (!xml.includes('android.speech.RecognitionService')) {
  const queries = '<queries>\n    <intent>\n      <action android:name="android.speech.RecognitionService" />\n    </intent>\n  </queries>\n  ';
  xml = xml.replace('<application', `${queries}<application`);
}
await writeFile(path, xml);
console.log('Added network, microphone, notification permissions, and speech-recognition queries.');
