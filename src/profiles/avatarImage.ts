// Adapted from stablyai/orca @ 74da4904af1e04cdeaad44a70a9176225fd363ba
// Copyright (c) 2026 Lovecast Inc. MIT, see ../orca/LICENSE.txt.
// shared/bots/avatars/bot-avatar-square.ts and renderer/src/lib/bots/avatars/bot-avatar-upload.ts.
// Center-crop locally. Use WebP to keep the inbox snapshot small.
const BOT_AVATAR_SIZE = 512
const MIN_BOT_AVATAR_SOURCE_SIDE = 128
export const ACCEPT_IMAGES = 'image/png,image/jpeg,image/gif,image/webp,image/avif'
export const BOT_AVATAR_TOO_SMALL = 'bot_avatar_too_small'

/** The picture drawn on a new 512 px canvas; throws BOT_AVATAR_TOO_SMALL under 128 px on its short side. */
export function drawSquareBotAvatar(
  source: CanvasImageSource,
  width: number,
  height: number
): CanvasRenderingContext2D {
  const side = Math.min(width, height)
  if (side < MIN_BOT_AVATAR_SOURCE_SIDE) {
    throw new Error(BOT_AVATAR_TOO_SMALL)
  }
  const canvas = document.createElement('canvas')
  canvas.width = BOT_AVATAR_SIZE
  canvas.height = BOT_AVATAR_SIZE
  const context = canvas.getContext('2d')
  if (!context) {
    throw new Error('bot_avatar_invalid')
  }
  context.imageSmoothingQuality = 'high'
  context.drawImage(
    source,
    (width - side) / 2,
    (height - side) / 2,
    side,
    side,
    0,
    0,
    BOT_AVATAR_SIZE,
    BOT_AVATAR_SIZE
  )
  return context
}

async function withSquareAvatar<T>(
  file: Blob,
  consume: (square: CanvasRenderingContext2D) => Promise<T>
): Promise<T> {
  const bitmap = await createImageBitmap(file)
  try {
    const context = drawSquareBotAvatar(bitmap, bitmap.width, bitmap.height)
    try {
      return await consume(context)
    } finally {
      context.canvas.width = 0
      context.canvas.height = 0
    }
  } finally {
    bitmap.close()
  }
}


export async function squareImage(file:Blob){
  if(!ACCEPT_IMAGES.split(',').includes(file.type)||file.size>10*1024*1024)throw Error('invalid')
  return withSquareAvatar(file,async ({canvas})=>{
    const image=canvas.toDataURL('image/webp',.9)
    if(!/^data:image\/(png|webp);base64,/.test(image))throw Error('invalid')
    return image
  })
}

export function imageBlob(data:string){
  const match=/^data:(image\/(?:png|jpeg|webp));base64,/.exec(data)
  if(!match||data.length>14*1024*1024)throw Error('invalid')
  const bytes=Uint8Array.from(atob(data.slice(match[0].length)),c=>c.charCodeAt(0))
  return new Blob([bytes],{type:match[1]})
}
