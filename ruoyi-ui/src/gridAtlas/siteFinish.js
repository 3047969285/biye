import { silver, iron, dark, ice, Z } from './kit'

// Perimeter service features share the same instanced building kit as the station.
export function siteFinish({box,cyl}) {
  for (const side of [-1,1]) {
    const x = 7.01 + side*1.423
    for (let i=0; i<7; i++) {
      const z=-5.13+i*.55
      for (const h of [.728,1.342]) box(ice,[x,h,z],[.085,.042,.456])
      for (const dx of [-.203,0,.203]) box(silver,[x,1.04,z+dx],[.043,.614,.024])
      box(0x345267,[x,1.175,z],[.029,.278,.378])
    }
    box(0x646e75,[x,.131,-3.45],[.055,.262,4.13])
    for (const z of [-5.39,-1.51]) {
      cyl(silver,[x+side*.06,.916,z],.034,1.832)
      for (const y of [.24,.8,1.57]) cyl(iron,[x+side*.06,y,z],.046,.044)
    }
    const post=4.695+side*.934
    box(iron,[post,.412,6.065],[.067,.646,.079])
    for (let i=0;i<8;i++) box(silver,[post,.414,5.99-i*.109],[.032,.6,.032])
    for (const h of [.114,.716]) box(iron,[post,h,5.603],[.064,.065,.921])
    for (let i=0;i<3;i++){
      const y=.215+i*.234
      box(0xf1ae26,[post,y,6.263],[.152,.116,.014])
      box(dark,[post,y+.058,6.265],[.154,.028,.014])
    }
  }
  for (const x of [-8.51,8.51]) {
    cyl(iron,[x,1.03,5.83],.033,2.06)
    box(iron,[x,2.025,5.72],[.067,.067,.285])
    cyl(ice,[x,2.01,5.558],.078,.236,Z)
    cyl(dark,[x,2.01,5.432],.061,.031,Z)
    box(silver,[x,2.097,5.536],[.173,.021,.326])
  }
  for (const x of [-6.25,4.66]) {
    for (const z of [-4.45,3.95]) {
      for (let i=-2;i<=2;i++) box(0xcfcfc1,[x+i*.217,.041,z],[.123,.01,.41])
    }
  }
}
