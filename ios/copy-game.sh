#!/bin/sh
# 저장소 맨 위의 게임 파일을 앱 안의 www 폴더에 담는다
set -e
to="$TARGET_BUILD_DIR/$UNLOCALIZED_RESOURCES_FOLDER_PATH/www"
rm -rf "$to"; mkdir -p "$to"
cd "$SRCROOT/.."
cp -X index.html privacy.html support.html style.css sets.js engine.js art.js sound.js app.js jua.woff2 jua-LICENSE.txt icon-192.png "$to/"
mkdir "$to/sounds"
cp -X sounds/*.mp3 sounds/LICENSE.txt "$to/sounds/"
