// Generates the Android project with Capacitor (if missing), applies our patches (signing, plugin, icons, permissions) and syncs web assets.
import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const P = (...a) => path.join(root, ...a);
const run = (cmd) => { console.log('> ' + cmd); execSync(cmd, { cwd: root, stdio: 'inherit' }); };
const cfg = JSON.parse(fs.readFileSync(P('capacitor.config.json'), 'utf8'));
const appId = cfg.appId;
if (!fs.existsSync(P('www/index.html'))) throw new Error('www/ is missing: run "npm run build:web" first');
if (!fs.existsSync(P('android'))) run('npx cap add android');
function patch(file, fn, marker) {
  const f = P('android', file); let s = fs.readFileSync(f, 'utf8');
  if (marker && s.includes(marker)) { console.log('  already patched: ' + file); return; }
  const out = fn(s); if (out === s) throw new Error('Patch did not change ' + file + ' (template changed?)'); fs.writeFileSync(f, out); console.log('  patched: ' + file);
}
function must(s, from, to) { if (!s.includes(from)) throw new Error('Expected text not found while patching: ' + from.slice(0, 60)); return s.replace(from, to); }
// 1) app/build.gradle: signing, versioning, lint
patch('app/build.gradle', s => {
  s = must(s, 'versionCode 1', 'versionCode Integer.parseInt(System.getenv("VERSION_CODE") ?: "1")');
  s = must(s, 'versionName "1.0"', 'versionName System.getenv("VERSION_NAME") ?: "1.0"');
  s = must(s, `    buildTypes {
        release {
            minifyEnabled false
            proguardFiles getDefaultProguardFile('proguard-android.txt'), 'proguard-rules.pro'
        }
    }`, `    signingConfigs {
        release {
            def ksPath = System.getenv("KEYSTORE_PATH")
            if (ksPath) {
                storeFile file(ksPath)
                storePassword System.getenv("KEYSTORE_PASSWORD")
                keyAlias System.getenv("KEY_ALIAS")
                keyPassword System.getenv("KEY_PASSWORD")
            }
        }
    }
    lint {
        checkReleaseBuilds false
        abortOnError false
    }
    buildTypes {
        release {
            minifyEnabled false
            proguardFiles getDefaultProguardFile('proguard-android.txt'), 'proguard-rules.pro'
            if (System.getenv("KEYSTORE_PATH")) {
                signingConfig signingConfigs.release
            } else {
                signingConfig signingConfigs.debug
            }
        }
    }`);
  return s;
}, 'KEYSTORE_PATH');
// 2) gradle.properties: more memory for the build
patch('gradle.properties', s => /org\.gradle\.jvmargs=.*/.test(s) ? s.replace(/org\.gradle\.jvmargs=.*/, 'org.gradle.jvmargs=-Xmx3072m -Dfile.encoding=UTF-8') : s + '\norg.gradle.jvmargs=-Xmx3072m -Dfile.encoding=UTF-8\n', 'Xmx3072m');
// 3) manifest: permissions + rotation
patch('app/src/main/AndroidManifest.xml', s => {
  s = must(s, '<uses-permission android:name="android.permission.INTERNET" />', `<uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
    <uses-permission android:name="android.permission.ACCESS_WIFI_STATE" />
    <uses-permission android:name="android.permission.CHANGE_WIFI_MULTICAST_STATE" />
    <uses-permission android:name="android.permission.VIBRATE" />`);
  s = must(s, 'android:exported="true">', 'android:exported="true"\n            android:screenOrientation="fullSensor">');
  return s;
}, 'ACCESS_WIFI_STATE');
// 4) splash theme colors
patch('app/src/main/res/values/styles.xml', s => must(s, '<item name="android:background">@drawable/splash</item>', `<item name="android:background">@drawable/splash</item>
        <item name="windowSplashScreenBackground">#2a1b50</item>
        <item name="windowSplashScreenAnimatedIcon">@mipmap/ic_launcher_foreground</item>`), 'windowSplashScreenBackground');
// 5) Java sources (package name follows appId)
const javaDir = P('android/app/src/main/java', ...appId.split('.'));
fs.mkdirSync(javaDir, { recursive: true });
for (const f of fs.readdirSync(P('native/java'))) {
  const src = fs.readFileSync(P('native/java', f), 'utf8').replace(/^package .*;/m, `package ${appId};`);
  fs.writeFileSync(path.join(javaDir, f), src); console.log('  java: ' + f);
}
// 6) icons / splash / translated app name
function copyTree(src, dst) { for (const e of fs.readdirSync(src, { withFileTypes: true })) { const s = path.join(src, e.name), d = path.join(dst, e.name); if (e.isDirectory()) { fs.mkdirSync(d, { recursive: true }); copyTree(s, d); } else fs.copyFileSync(s, d); } }
copyTree(P('native/res'), P('android/app/src/main/res')); console.log('  resources copied');
// 7) sync web assets + plugins into the Android project
run('npx cap sync android');
console.log('\nAndroid project ready: android/  (build with: cd android && ./gradlew assembleRelease)');
