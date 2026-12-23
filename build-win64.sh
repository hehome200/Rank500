#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
APP="$ROOT/app"
RUNTIME_ZIP="${1:-/home/hehome200/.local/share/1tistory/video-assets/inbox/tmp/中华工商时报/Rank500-v1.0-Win64.zip}"
BUILD_DIR="$ROOT/build/runtime"
OUT_DIR="$ROOT/dist"
VERSION="$(node -p "require('$APP/package.json').version.split('.').slice(0,2).join('.')")"
OUT="$OUT_DIR/Rank500-v$VERSION-Win64.zip"
PATCH="$OUT_DIR/Rank500-v$VERSION-升级包.zip"

rm -rf "$BUILD_DIR"
mkdir -p "$BUILD_DIR" "$OUT_DIR"
unzip -q "$RUNTIME_ZIP" -d "$BUILD_DIR"

WIN="$BUILD_DIR/win"
rm -rf "$WIN/resources/app"
mkdir -p "$WIN/resources/app"
cp -r "$APP/." "$WIN/resources/app/"
test -f "$WIN/Rank500.exe"

printf '\xef\xbb\xbf' > "$WIN/使用说明.txt"
cat >> "$WIN/使用说明.txt" <<'TXT'
完整解压，双击 win\Rank500.exe。
按 Ctrl + Shift + M 打开节目管理：按年份导入榜单和报告（榜单支持 XLSX / XLS / PDF）。
已上传数据保存在本机 %APPDATA%\Rank500，升级或替换程序文件不会清除。
TXT

rm -f "$OUT" "$PATCH"
python3 - "$BUILD_DIR" "$OUT" <<'PY'
import os, sys, zipfile
root, out = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED, compresslevel=6) as z:
    for base, dirs, files in os.walk(root):
        dirs.sort()
        files.sort()
        for name in files:
            p = os.path.join(base, name)
            z.write(p, os.path.relpath(p, root))
PY

python3 - "$APP" "$PATCH" "$VERSION" <<'PY'
import os, sys, zipfile
app, patch, version = sys.argv[1], sys.argv[2], sys.argv[3]
readme = f'''\ufeffRank500 v{version} 升级包（v1.0 → v{version}）

升级方式（二选一，已上传的数据都会保留）：
1. 轻量升级（推荐）：退出 Rank500，把本压缩包解压到原来包含 win 文件夹的目录（覆盖 win/resources/app 下的 4 个文件）。
2. 完整包：把 Rank500-v{version}-Win64.zip 解压到任意目录，运行 win\\Rank500.exe。

数据说明：
- 已上传的数据保存在本机 %APPDATA%\\Rank500，请不要删除该文件夹。
- 升级只替换程序文件，不会清除已上传的榜单、报告和年份数据。
- 本版新增：三类榜单也可以上传 PDF 查看（仍支持 XLSX / XLS）；分析报告仍支持 PDF。
'''
with zipfile.ZipFile(patch, 'w', zipfile.ZIP_DEFLATED, compresslevel=6) as z:
    z.writestr('升级说明.txt', readme)
    for name in ['view.mjs', 'index.html', 'main.js', 'package.json']:
        z.write(os.path.join(app, name), 'win/resources/app/' + name)
PY

rm -rf "$BUILD_DIR"
ls -lh "$OUT" "$PATCH"
