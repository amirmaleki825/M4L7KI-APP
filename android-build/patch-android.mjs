import { readFile, writeFile, mkdir } from 'node:fs/promises';
const path = 'android/app/src/main/AndroidManifest.xml';
let xml = await readFile(path, 'utf8');
const permissions = [
  'android.permission.INTERNET',
  'android.permission.RECORD_AUDIO',
  'android.permission.POST_NOTIFICATIONS',
  'android.permission.READ_SMS'
];
for (const permission of permissions) {
  const tag = `<uses-permission android:name="${permission}" />`;
  if (!xml.includes(tag)) xml = xml.replace('<application', `${tag}\n    <application`);
}
if (!xml.includes('android.speech.RecognitionService')) {
  const queries = '<queries>\n    <intent>\n      <action android:name="android.speech.RecognitionService" />\n    </intent>\n  </queries>\n  ';
  xml = xml.replace('<application', `${queries}<application`);
}
await writeFile(path, xml);
console.log('Added network, microphone, notification permissions, and speech-recognition queries.');

/* خواندن پیامک‌های بانک: فقط وقتی کاربر از داخل برنامه روشنش کنه و اجازه بده */
const dir = 'android/app/src/main/java/ir/m4l7ki/app';
await mkdir(dir, { recursive: true });
await writeFile(dir + '/BankSmsPlugin.java', String.raw`package ir.m4l7ki.app;

import android.Manifest;
import android.database.Cursor;
import android.net.Uri;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

@CapacitorPlugin(name = "BankSms", permissions = { @Permission(strings = { Manifest.permission.READ_SMS }, alias = "sms") })
public class BankSmsPlugin extends Plugin {
    @PluginMethod
    public void enable(PluginCall call) {
        if (getPermissionState("sms") != PermissionState.GRANTED) requestPermissionForAlias("sms", call, "done");
        else done(call);
    }

    @PermissionCallback
    private void done(PluginCall call) {
        JSObject r = new JSObject();
        r.put("granted", getPermissionState("sms") == PermissionState.GRANTED);
        call.resolve(r);
    }

    @PluginMethod
    public void read(PluginCall call) {
        if (getPermissionState("sms") != PermissionState.GRANTED) {
            call.reject("no-permission");
            return;
        }
        long since = call.getData().optLong("since", System.currentTimeMillis());
        JSArray list = new JSArray();
        try (Cursor c = getContext().getContentResolver().query(Uri.parse("content://sms/inbox"),
                new String[] { "body", "date" }, "date > ?", new String[] { String.valueOf(since) }, "date ASC")) {
            while (c != null && c.moveToNext() && list.length() < 300) {
                String body = c.getString(0);
                if (body == null) continue;
                String t = body.replace('\u064a', '\u06cc');
                // only bank balance messages leave the phone's inbox: mandeh, bardasht, variz, mojoodi
                if (t.contains("\u0645\u0627\u0646\u062f\u0647") || t.contains("\u0628\u0631\u062f\u0627\u0634\u062a")
                        || t.contains("\u0648\u0627\u0631\u06cc\u0632") || t.contains("\u0645\u0648\u062c\u0648\u062f\u06cc")) {
                    JSObject o = new JSObject();
                    o.put("body", body);
                    o.put("date", c.getLong(1));
                    list.put(o);
                }
            }
        } catch (Exception e) {
            call.reject("read-failed");
            return;
        }
        JSObject r = new JSObject();
        r.put("items", list);
        call.resolve(r);
    }
}
`);
await writeFile(dir + '/MainActivity.java', `package ir.m4l7ki.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(BankSmsPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
`);
console.log('Added bank SMS plugin.');

/* امضای ثابت: بدون این، هر ساخت کلید تازه می‌گیره و آپدیت روی برنامهٔ قبلی نصب نمی‌شه.
   شمارهٔ نسخه هم با هر ساخت بالا می‌ره. */
const gradle = 'android/app/build.gradle';
let g = await readFile(gradle, 'utf8');
if (!g.includes('m4l7ki-signing')) {
  g += `
// m4l7ki-signing
android {
    signingConfigs {
        debug {
            storeFile file(System.getProperty('user.home') + '/.android/debug.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }
    }
    defaultConfig {
        versionCode((System.getenv('GITHUB_RUN_NUMBER') ?: '1') as Integer)
        versionName '1.' + (System.getenv('GITHUB_RUN_NUMBER') ?: '0')
    }
}
`;
  await writeFile(gradle, g);
}
console.log('Fixed signing key and version number set.');
