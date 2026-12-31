// Optional offline bake. The viewer uses the checked-in WebP, with no runtime canvas work.
const { chromium } = require('playwright')
const fs = require('node:fs')

function bake() {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 512
  const c = canvas.getContext('2d')
  let seed = 14235
  const random = () => (seed = seed*16807%2147483647)/2147483647
  function branch(x,y,u,v,width) {
    c.beginPath()
    c.moveTo(x,y)
    c.lineTo(u,v)
    c.strokeStyle = '#594732'
    c.lineWidth = width
    c.stroke()
  }
  function tuft(x,y,r,light) {
    for (let i=0;i<110;i++) {
      const a = random()*6.283
      const d = r*Math.sqrt(random())
      const l = light + 21*random()-10 - Math.sin(a)*d*.44
      c.fillStyle = 'hsl('+(70+random()*24)+',26%,'+l+'%)'
      c.beginPath()
      c.ellipse(x+Math.cos(a)*d,y+Math.sin(a)*d*.77,1+random()*3,1+random(),a,0,6.283)
      c.fill()
    }
  }
  for (let tree=0;tree<2;tree++) {
    const x = 256+tree*512
    branch(x,512,x,60,7)
    for (let i=0;i<155;i++) {
      const t = random(), side = i%2 ? 1 : -1
      const reach = (tree ? 164*(1-t)+14 : 188*Math.sqrt(1-(t-.32)**2))*(.2+.8*random())
      const h = 400-293*t
      const y = h-(tree ? 9 : 40)-random()*25
      branch(x,h,x+side*reach,y,1+2*random())
      for (let j=0;j<6;j++) {
        const f = .12+.88*random()
        tuft(x+side*reach*f,h+(y-h)*f+random()*26-12,tree ? 12 : 22,18+13*t+random()*11)
      }
    }
  }
  return canvas.toDataURL('image/webp',.92).split(',')[1]
}

async function generate() {
  const browser = await chromium.launch({channel:'chrome',headless:true})
  try {
    const page = await browser.newPage()
    fs.writeFileSync('public/atlas/treeline.webp',Buffer.from(await page.evaluate(bake),'base64'))
  } finally { await browser.close() }
}
generate()
