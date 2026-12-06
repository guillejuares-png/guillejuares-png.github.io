from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.transformPen import TransformPen
f=TTFont('package/files/manrope-latin-800-normal.woff')
gs=f.getGlyphSet(); cmap=f.getBestCmap(); upm=f['head'].unitsPerEm; hm=f['hmtx']
s=100/upm; TRACK=-2.5
def bounds(g,x,base):
    bp=BoundsPen(gs); gs[g].draw(TransformPen(bp,(s,0,0,-s,x,base))); return bp.bounds
DOTLESS=cmap.get(0x131)
def build(tc,ac,fname):
    PAD=14; base=100; x=PAD; paths=[]; tri=''
    for ch in 'Rinde':
        g=cmap[ord(ch)]
        if ch=='i':
            full=bounds(g,x,base); stem=bounds(DOTLESS,x,base)
            pen=SVGPathPen(gs); gs[DOTLESS].draw(TransformPen(pen,(s,0,0,-s,x,base))); paths.append(pen.getCommands())
            cx=(stem[0]+stem[2])/2; sw=stem[2]-stem[0]
            gap_bottom=stem[1]-5; h=sw*1.25; w=sw*1.5
            r=sw*0.18
            tri=f'<path d="M{cx:.1f} {gap_bottom-h:.1f} L{cx+w/2:.1f} {gap_bottom:.1f} L{cx-w/2:.1f} {gap_bottom:.1f} Z" fill="{ac}" stroke="{ac}" stroke-width="{r*2:.1f}" stroke-linejoin="round"/>'
            top=gap_bottom-h-r
        else:
            pen=SVGPathPen(gs); gs[g].draw(TransformPen(pen,(s,0,0,-s,x,base))); paths.append(pen.getCommands())
        last=x+hm[g][0]*s; x+=hm[g][0]*s+TRACK
    Rb=bounds(cmap[ord('R')],0,base)
    vt=min(top,Rb[1])-PAD; W=last+PAD; H=base+PAD
    open(fname,'w').write(f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 {vt:.0f} {W:.0f} {H-vt:.0f}" width="{W:.0f}" height="{H-vt:.0f}">
<title>Rinde</title>
<path d="{' '.join(paths)}" fill="{tc}"/>
{tri}
</svg>''')
build('#0f5e6e','#22a06b','i1/rinde.svg')
build('#ffffff','#7ee2b0','i1/rinde-blanco.svg')
build('#0f5e6e','#0f5e6e','i1/rinde-mono.svg')
