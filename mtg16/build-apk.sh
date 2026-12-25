#!/usr/bin/env bash
# Construit MTG.apk dans GitHub Codespaces. Relancer la commande ne pose aucun problème.
set -e
cd "$(dirname "$0")"
essai() { for i in 1 2 3 4; do "$@" && return 0; echo "⚠️  Échec, nouvel essai ($i)…"; sleep $((i * 15)); done; return 1; }

echo "1/5 — Node"
if ! node -e 'process.exit(+process.versions.node.split(".")[0] >= 20 ? 0 : 1)' 2>/dev/null; then
  source "${NVM_DIR:-/usr/local/share/nvm}/nvm.sh"; nvm install 22; nvm use 22
fi

echo "2/5 — Java 21"
export JAVA_HOME="$HOME/jdk21"
if [ ! -x "$JAVA_HOME/bin/javac" ]; then
  mkdir -p "$JAVA_HOME"
  essai curl -fL -o /tmp/jdk.tar.gz https://api.adoptium.net/v3/binary/latest/21/ga/linux/x64/jdk/hotspot/normal/eclipse
  tar -xzf /tmp/jdk.tar.gz -C "$JAVA_HOME" --strip-components=1
fi
export PATH="$JAVA_HOME/bin:$PATH"

echo "3/5 — Android SDK"
export ANDROID_HOME="$HOME/android-sdk"
SDKM="$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager"
if [ ! -x "$SDKM" ]; then
  mkdir -p "$ANDROID_HOME/cmdline-tools"
  essai curl -fL -o /tmp/cmd.zip https://dl.google.com/android/repository/commandlinetools-linux-11076708_latest.zip
  rm -rf /tmp/cmd && unzip -q /tmp/cmd.zip -d /tmp/cmd
  mv /tmp/cmd/cmdline-tools "$ANDROID_HOME/cmdline-tools/latest"
fi
yes | "$SDKM" --licenses >/dev/null || true
essai "$SDKM" "platform-tools" "platforms;android-35" "build-tools;35.0.0" >/dev/null

echo "4/5 — Le jeu"
essai npm install --no-audit --no-fund
node preparer.mjs
[ -d android ] || npx cap add android
npx cap sync android

echo "5/5 — APK"
echo "sdk.dir=$ANDROID_HOME" > android/local.properties
( cd android && chmod +x gradlew && essai ./gradlew assembleDebug --no-daemon )
cp android/app/build/outputs/apk/debug/app-debug.apk ../MTG.apk
echo "✅ Terminé : MTG.apk est dans le dossier MtG-"
