import ZAI from 'z-ai-web-dev-sdk'
import fs from 'fs'

async function main() {
  const zai = await ZAI.create()
  const buf = fs.readFileSync('/home/z/my-project/upload/image.png')
  const dataUrl = `data:image/png;base64,${buf.toString('base64')}`

  const prompt = [
    'Extract only the cute cartoon robot mascot from the right side of this poster:',
    'a friendly white and blue robot with blue headphones holding a silver microphone,',
    'smiling with big blue eyes. Show the robot HALF BODY (from the waist up),',
    'same pose and expression, centered in frame.',
    'Replace the entire background with a plain flat solid very dark navy blue color (#0B1120).',
    'Remove all text, letters, city, moon, lightning, waveform and neon elements.',
    'Only the robot character on the flat dark navy background.',
  ].join(' ')

  const response = await zai.images.generations.edit({
    prompt,
    images: [{ url: dataUrl }],
    size: '768x1344',
  })

  const b64 = response.data?.[0]?.base64
  if (!b64) throw new Error('respuesta sin base64')
  fs.writeFileSync('/home/z/my-project/download/dima-medio-cuerpo.png', Buffer.from(b64, 'base64'))
  console.log('OK: dima-medio-cuerpo.png')
}

main().catch((e) => { console.error('FALLO:', e.message); process.exit(1) })
