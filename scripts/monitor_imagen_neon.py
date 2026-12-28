#!/usr/bin/env python3
"""Sondea hasta que la imagen nueva de Dima (649x1000, 141068 bytes) esté viva en producción."""
import urllib.request, time, sys

URL = 'https://dimarclub.com/images/dima/dima-card.jpg'
TARGET_SIZE = 141068

for i in range(20):
    try:
        r = urllib.request.urlopen(URL, timeout=15)
        size = len(r.read())
        if size == TARGET_SIZE:
            print(f'intento {i+1}: IMAGEN NEON VIVA en produccion ({size} bytes)')
            sys.exit(0)
        print(f'intento {i+1}: aun la vieja ({size} bytes)')
    except Exception as e:
        print(f'intento {i+1}: error {e}')
    time.sleep(45)
print('TIMEOUT: imagen no cambio en 15 min')
sys.exit(1)
