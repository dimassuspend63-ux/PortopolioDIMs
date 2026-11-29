#!/bin/bash
# jalankan dari folder repo: bash pasang-cv.sh
D=$(dirname "$0")
mkdir -p assets/docs
cp "$D/assets/docs/CV_Dimas_Abdurahman.pdf" assets/docs/
cp "$D/tentang.html" tentang.html
git status --short
