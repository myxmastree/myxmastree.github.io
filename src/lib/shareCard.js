// Generates a 1080x1920 vertical story/status share card featuring the user's
// live 3D Christmas tree snapshot, their name, countdown, and tree link.

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

function canvasHasContent(webgl) {
  if (!webgl || webgl.width < 10 || webgl.height < 10) return false
  try {
    const probe = document.createElement('canvas')
    probe.width = 16
    probe.height = 16
    const pctx = probe.getContext('2d')
    pctx.drawImage(webgl, 0, 0, 16, 16)
    const data = pctx.getImageData(0, 0, 16, 16).data
    let bright = 0
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] > 0 && data[i] + data[i + 1] + data[i + 2] > 25) bright++
    }
    return bright >= 12
  } catch {
    return true
  }
}

async function waitForRenderedCanvas(maxWaitMs = 4500) {
  const start = Date.now()
  while (Date.now() - start < maxWaitMs) {
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
    const webgl = document.querySelector('.canvas-wrap canvas') || document.querySelector('canvas')
    if (canvasHasContent(webgl)) {
      // Give Three.js 250ms extra so lights, ornaments & snow finish first frame
      await new Promise((r) => setTimeout(r, 250))
      return webgl
    }
    await new Promise((r) => setTimeout(r, 180))
  }
  return document.querySelector('.canvas-wrap canvas') || document.querySelector('canvas')
}

export async function generateShareCard({ name, giftCount = 0, letterCount = 0, daysLeft = 0, url }) {
  if (document.fonts?.ready) {
    try {
      await document.fonts.ready
    } catch {
      /* ignore */
    }
  }
  const webgl = await waitForRenderedCanvas()

  const W = 1080
  const H = 1920
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')

  // Warm editorial ivory background
  ctx.fillStyle = '#f2efe9'
  ctx.fillRect(0, 0, W, H)

  // Subtle top-to-bottom vignette
  const bgGrad = ctx.createLinearGradient(0, 0, 0, H)
  bgGrad.addColorStop(0, 'rgba(255,255,255,0.45)')
  bgGrad.addColorStop(1, 'rgba(0,0,0,0.06)')
  ctx.fillStyle = bgGrad
  ctx.fillRect(0, 0, W, H)

  const pad = 84

  // Header row
  ctx.fillStyle = '#181a1f'
  ctx.font = 'italic 600 38px "Playfair Display", Georgia, serif'
  ctx.textBaseline = 'alphabetic'
  ctx.fillText('MyXmasTree', pad, 160)

  ctx.fillStyle = '#5c606a'
  ctx.font = '600 30px "Plus Jakarta Sans", system-ui, sans-serif'
  ctx.textAlign = 'right'
  const dayText = daysLeft > 0 ? `${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} to go` : 'Open now!'
  ctx.fillText(dayText, W - pad, 158)
  ctx.textAlign = 'left'

  // Main title: "{Name}'s tree"
  ctx.fillStyle = '#14161a'
  const titleText = `${name}'s tree`
  let titleSize = 112
  ctx.font = `italic 700 ${titleSize}px "Playfair Display", Georgia, serif`
  while (ctx.measureText(titleText).width > W - pad * 2 && titleSize > 56) {
    titleSize -= 6
    ctx.font = `italic 700 ${titleSize}px "Playfair Display", Georgia, serif`
  }
  ctx.fillText(titleText, pad, 290)

  // Center framed snapshot of the live 3D WebGL canvas
  const boxX = pad
  const boxY = 355
  const boxW = W - pad * 2
  const boxH = 980
  const boxR = 44

  ctx.save()
  ctx.shadowColor = 'rgba(0, 0, 0, 0.16)'
  ctx.shadowBlur = 44
  ctx.shadowOffsetY = 18
  roundRect(ctx, boxX, boxY, boxW, boxH, boxR)
  ctx.fillStyle = '#0d1224'
  ctx.fill()
  ctx.restore()

  if (webgl && webgl.width > 0 && webgl.height > 0) {
    ctx.save()
    roundRect(ctx, boxX, boxY, boxW, boxH, boxR)
    ctx.clip()

    // Cover-crop the 3D canvas cleanly centered on the tree
    const srcRatio = webgl.width / webgl.height
    const dstRatio = boxW / boxH
    let sx = 0, sy = 0, sw = webgl.width, sh = webgl.height
    if (srcRatio > dstRatio) {
      sw = webgl.height * dstRatio
      sx = (webgl.width - sw) / 2
    } else {
      sh = webgl.width / dstRatio
      sy = (webgl.height - sh) * 0.42
    }
    ctx.drawImage(webgl, sx, sy, sw, sh, boxX, boxY, boxW, boxH)
    ctx.restore()
  }

  // Subtle border on frame
  ctx.save()
  roundRect(ctx, boxX, boxY, boxW, boxH, boxR)
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.08)'
  ctx.lineWidth = 3
  ctx.stroke()
  ctx.restore()

  // Bottom editorial copy
  const total = giftCount + letterCount
  const line1 =
    total === 0
      ? 'No gifts yet.'
      : giftCount > 0 && letterCount > 0
      ? `${giftCount} ${giftCount === 1 ? 'gift' : 'gifts'} & ${letterCount} ${letterCount === 1 ? 'letter' : 'letters'} waiting.`
      : giftCount > 0
      ? `${giftCount} ${giftCount === 1 ? 'gift' : 'gifts'} under the tree.`
      : `${letterCount} ${letterCount === 1 ? 'letter' : 'letters'} on the tree.`

  ctx.fillStyle = '#14161a'
  ctx.font = '600 54px "Playfair Display", Georgia, serif'
  ctx.fillText(line1, pad, 1445)

  ctx.fillStyle = '#2c2f36'
  ctx.font = 'italic 600 54px "Playfair Display", Georgia, serif'
  ctx.fillText('They open on December 25.', pad, 1518)

  ctx.fillStyle = '#5c606a'
  ctx.font = '600 30px "Plus Jakarta Sans", system-ui, sans-serif'
  ctx.fillText('Leave me one here:', pad, 1605)

  // Clean dashed link pill
  const cleanLink = url.replace(/^https?:\/\//, '')
  ctx.font = '700 34px "Plus Jakarta Sans", system-ui, sans-serif'
  const linkW = Math.min(W - pad * 2, ctx.measureText(cleanLink).width + 88)
  const pillY = 1635
  const pillH = 88

  ctx.save()
  roundRect(ctx, pad, pillY, linkW, pillH, 44)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)'
  ctx.fill()
  ctx.setLineDash([12, 10])
  ctx.strokeStyle = 'rgba(20, 22, 26, 0.35)'
  ctx.lineWidth = 3.5
  ctx.stroke()
  ctx.restore()

  ctx.fillStyle = '#14161a'
  ctx.font = '700 34px "Plus Jakarta Sans", system-ui, sans-serif'
  ctx.textBaseline = 'middle'
  ctx.fillText(cleanLink, pad + 44, pillY + pillH / 2 + 1)

  // Footer note
  ctx.fillStyle = '#7a7f8a'
  ctx.font = '500 24px "Plus Jakarta Sans", system-ui, sans-serif'
  ctx.textBaseline = 'alphabetic'
  ctx.fillText('100% private. End-to-end encrypted gifts & letters.', pad, 1820)

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png', 0.95))
  const safeName = (name || 'christmas').replace(/[^a-z0-9]+/gi, '-').toLowerCase()
  const file = new File([blob], `${safeName}-tree.png`, { type: 'image/png' })
  const dataUrl = URL.createObjectURL(blob)
  return { blob, file, dataUrl }
}
