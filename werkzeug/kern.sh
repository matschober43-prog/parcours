#!/bin/sh
# Baut js/kern.js aus werkzeug/kern.c und werkzeug/kern.vorlage.js
cd "$(dirname "$0")" && T=$(mktemp) && clang --target=wasm32 -O3 -msimd128 -mbulk-memory -mnontrapping-fptoint -ffp-contract=off -nostdlib -fno-builtin -Wl,--no-entry -Wl,--strip-all -Wl,-z,stack-size=16384 -o "$T" kern.c && python3 -c "
import base64,sys; b=base64.b64encode(open(sys.argv[1],'rb').read()).decode(); s=open('kern.vorlage.js').read().replace('@@KERN@@',b); open('../js/kern.js','w').write(s); print(len(b),'Zeichen')" "$T"; rm -f "$T"
