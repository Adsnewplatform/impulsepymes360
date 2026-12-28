#!/usr/bin/env python3
"""Espera el deploy nuevo buscando el marcador 'dimadoor_search' en los chunks JS de produccion."""
import urllib.request, re, time, sys

BASE = 'https://dimarclub.com'
MARK = 'dimadoor_search'

def get(url):
    return urllib.request.urlopen(url, timeout=20).read().decode('utf-8', 'ignore')

for i in range(15):
    try:
        html = get(BASE)
        chunks = set(re.findall(r'/_next/static/chunks/[^"\'\\]+\.js', html))
        found = False
        for c in chunks:
            try:
                if MARK in get(BASE + c):
                    found = True
                    break
            except Exception:
                continue
        if found:
            print(f'intento {i+1}: DEPLOY VIVO - buscador del popup en produccion ({len(chunks)} chunks revisados)')
            sys.exit(0)
        print(f'intento {i+1}: codigo viejo ({len(chunks)} chunks)')
    except Exception as e:
        print(f'intento {i+1}: error {e}')
    time.sleep(60)
print('TIMEOUT')
sys.exit(1)
