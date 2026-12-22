'use strict';
/* Thirty well-known session tunes from Captain Francis O'Neill's "The Dance Music of Ireland" (Chicago, 1907),
   a public-domain book. ABC transcriptions by Frank Nordberg (Musica Viva), as published in John Chambers'
   O'Neill's collection at trillian.mit.edu. Only headers were tidied; one bar line missing in the book was added to
   The woman of the house. These are O'Neill's 1907 settings, which can differ from how the tunes are played today. */

const ONEILL_TUNES = [
 {
  "id": "oneill-203",
  "abc": "X:1\nT:Haste to the wedding\nS:O'Neill's Dance Music of Ireland (1907) no. 203; ABC transcription by Frank Nordberg\nR:Double jig\nM:6/8\nL:1/8\nK:D\nA|AFA Agf|ede fdB|AFA AdF|EFE E2A|AFA Agf|ede fdB|A2g (f<a)f|ded d2:|\n|:a|afa afa|bgb bgb|afa agf|efe efg|a3 f3|ede fdB|A2 g (f<a)d|ded d2:|"
 },
 {
  "id": "oneill-108",
  "abc": "X:2\nT:The rakes of Kildare\nS:O'Neill's Dance Music of Ireland (1907) no. 108; ABC transcription by Frank Nordberg\nR:Double jig\nM:6/8\nL:1/8\nK:G\nD|D2 G {A}GFG|ABc d2e|=fef ded|cAG F2D|DGG {A}GFG|ABc d2e|=fed cA^F|G3 G2:||:d|{a}gfg def|gfg a2g|=fef ded|cAG F2d|{a}gfg def|gfg a2g|=fed cA^F|G3 G2:|"
 },
 {
  "id": "oneill-68",
  "abc": "X:3\nT:Out on the ocean\nS:O'Neill's Dance Music of Ireland (1907) no. 68; ABC transcription by Frank Nordberg\nR:Double jig\nM:6/8\nL:1/8\nK:G\ne|dcB {c}BAG|BdB A2B|GED G2A|{c}BAB GED|dcB {c}BAG|BdB A2B|GED G2A|{c}BGG G2:||:d|efe {f}edB|efe fdB|ded dBd|gfe dBA|{A}GFG {B}AGA|BcB B2A|GED G2A|{c}BGG G2:|"
 },
 {
  "id": "oneill-291",
  "abc": "X:4\nT:The Blarney pilgrim\nS:O'Neill's Dance Music of Ireland (1907) no. 291; ABC transcription by Frank Nordberg\nR:Double jig\nM:6/8\nL:1/8\nK:G\nDED DEG|A2G ABc|BAG AGE|GEA GED|DED DEG|A2G ABc|BAG AGE|GED D2 z:|\n||ded dBG|AGA BGE|ded dBG|AGA G3|Tg2e dBG|AGA BGE|B2G AGE|GAG G2 z:|\n||A2D B2D|A2D ABc|BAG AGE|GEA GED|A2D B2D|A2D ABc|BAG AGE|GED D2 z:|"
 },
 {
  "id": "oneill-53",
  "abc": "X:5\nT:Banish misfortune\nS:O'Neill's Dance Music of Ireland (1907) no. 53; ABC transcription by Frank Nordberg\nR:Double jig\nM:6/8\nL:1/8\nK:D\nA/G/|F2D DED|DEF GFG|A3 cAG|ABc (d/c/A)G|F2D DED|DEF GFG|AdA cde|d3 d2::d/e/|fdd dcd|dfa agf|e2c/c/ cBc|(e/d/)ef gfe|[1f2d/d/ dcd|dfa agf|(g/f/e)d cde|d3 d2:|[2 fga gab|afd ecA|fed cde|d3 d2||d/e/|(f/e/d).f (e/d/c).e|(d/c/A).B cAG|F2D DED|DEF GFG|(A/G/A).B cAG|AdB cde|fed cde|d3 d2:|"
 },
 {
  "id": "oneill-52",
  "abc": "X:6\nT:Tobin's favorite\nS:O'Neill's Dance Music of Ireland (1907) no. 52; ABC transcription by Frank Nordberg\nR:Double jig\nM:6/8\nL:1/8\nK:D\nA/F/|DFA dcd|ecA cde|fdf {a}gfg|ecA GFE|DFA dcd|ecA efg|(f/g/a)f gec|edcd2:||:d|dfa agf|(e/f/g)e efg|fdf {a}gfg|ecA GFE|DFA dcd|ecA efg|(f/g/a)f gec|edc d2:|"
 },
 {
  "id": "oneill-18",
  "abc": "X:7\nT:Saddle the pony\nS:O'Neill's Dance Music of Ireland (1907) no. 18; ABC transcription by Frank Nordberg\nR:Double jig\nM:6/8\nL:1/8\nK:Amix\ng|:fed cAA|eAA cBA|fed cAA|BGB dBG|fed cAA|cAA efg|f<af gfe|dBG Bcd:|\ncee dff|cee ecA|cee dff|dBG Bcd|cee dff|cAA efg|(f<a)f gfe|dBG Bcd:|"
 },
 {
  "id": "oneill-218",
  "abc": "X:8\nT:The Connachtman's rambles\nS:O'Neill's Dance Music of Ireland (1907) no. 218; ABC transcription by Frank Nordberg\nR:Double jig\nM:6/8\nL:1/8\nK:Bm\n(3B/A/G/|FAA dAA|MBAA dAG|FAA dfe|dBB {c}BAG|FAA dAA|MBAB def|gfe dfe|dBB B2:||:f|fbb faa|{g}fef def|fbb faa|fed e2e|fbb afe|dBc def|{a}gfe dfe|dBB B2:|"
 },
 {
  "id": "oneill-240",
  "abc": "X:9\nT:The lark in the morning\nS:O'Neill's Dance Music of Ireland (1907) no. 240; ABC transcription by Frank Nordberg\nR:Double jig\nM:6/8\nL:1/8\nK:Em\nB,|[B,2E2] c BGE|D2d AFD|[B,2E2]c BAF|GFE e2(e/f/|g)fe dcB|(A/B/A).G FED|EFG ABc|BGF E2:||:B|eBe (g<b).f|dAd (f<a).f|eBe (g<b).e|(f<a).f (g<b).e|(f<a).f gfe|(d{e/d/}cd) AFD|EFG ABc|BGF E2:|"
 },
 {
  "id": "oneill-279",
  "abc": "X:10\nT:The geese in the bogs\nS:O'Neill's Dance Music of Ireland (1907) no. 279; ABC transcription by Frank Nordberg\nR:Double jig\nM:6/8\nL:1/8\nK:D\nAdd fdB|AFA AFA|Add fdB|AFA TB2A|Add fdB|AFA DFA|gfe fdB|AFA BdB:|\n||AFE DFE|DFA BdB|AFD DFA|BGA BdB|AFE DFE|DFA Bgf|gfe fdB|[1AFA BdB:|[2AFA B2d|]"
 },
 {
  "id": "oneill-434",
  "abc": "X:11\nT:The kid on the mountain\nS:O'Neill's Dance Music of Ireland (1907) no. 434; ABC transcription by Frank Nordberg\nR:Hop, slip jig\nM:9/8\nL:1/8\nK:Em\nEFE FED G2F|EFE cBA BGE|EFE FED G2(G/A/)|BAG FAG FED::BGB AFA G2D|GAB dfe dBA|BGB AFA G2A|BAG FAG FED::gfe efe e2(e/f/)|gfg efg afd|gfe efe e2(g/a/)|bag fag fed:||:eBB e2f g2f|eBB efg afd|eBB e2f g2(g/a/)|bag fag fed::eBe dBA G2A|Bee dBA BGE|eBe dBA G2A|BAG FAG FED::B,EE eBG E2E|B,EE EFG AFD|B,EE eBG E2(G/A/)|BAGFAG FED:|"
 },
 {
  "id": "oneill-448",
  "abc": "X:12\nT:Drops of brandy\nS:O'Neill's Dance Music of Ireland (1907) no. 448; ABC transcription by Frank Nordberg\nR:Hop, Slip jig\nM:9/8\nL:1/8\nK:G\nded B(GB) BGB|ded BGB c2A| ded B(GB) BGB|cBc AFA c2A|ded B(GB) BGB|ded BGB (cB)A|ded Bcd (gd)B|cBc AFA (cB)A||||GBd g(dB) gdB|GBd gdB c2A|GBd g(dB) gdB|cBc AFA c2A|GBd g(dB) gdB|GBd gdB (cB)A|GBd gb(a g)dB|cBc AFA (cB)A|]"
 },
 {
  "id": "oneill-423",
  "abc": "X:13\nT:The boys of Ballysadare\nS:O'Neill's Dance Music of Ireland (1907) no. 423; ABC transcription by Frank Nordberg\nR:Hop, slip jig\nM:9/8\nL:1/8\nK:G\nD2G ({A}G2)A B2d|ege d2e g3|D2G ({A}G2)A d2B|ABA B2G E2G|D2G ({A}G2)A B2d|ege d2e g2a|b2a g2e d2B|ABA B2G E2G||d2d ({e}d2)B d2B|d2d e2f g3|B2d ({e}d2)B d2B|A2G B2G E2D|d2d ({e}d2)B d2B|d2d e2f g2a|b2a g2e d2B|ABA B2G E2G|]"
 },
 {
  "id": "oneill-411",
  "abc": "X:14\nT:The rocky road to Dublin\nS:O'Neill's Dance Music of Ireland (1907) no. 411; ABC transcription by Frank Nordberg\nR:Hop, slip jig\nM:9/8\nL:1/8\nK:D\nefe d2B A2A|E2A A2A Bcd|efe d2B A2c|B2A G2A Bcd:|e2a {b}a2f g2b|e2a {b2}a2A Bcd|e2a {b}a2f g2e|d2B G2A Bcd|e2a {b}a2f g2d|e2a {b}a2A Bcd|efg fga gfe|d2BG2A Bcd||ecA ecA A2a|ecA ecG Bcd|ecA ecA a2c|d2B G2A Bcd|ecA ecA A2a|ecA ecA Bcd|efg fga gfe|d2B G2A Bcd|]"
 },
 {
  "id": "oneill-662",
  "abc": "X:15\nT:Drowsy Maggie\nS:O'Neill's Dance Music of Ireland (1907) no. 662; ABC transcription by Frank Nordberg\nR:Reel\nM:C|\nL:1/8\nK:Em\nE2(BE dEBE)|E2(BE AFDF)|E2(BE dEBE)|(TBAB)^c dAFD|E2(BE dEBE)|E2(BE AFDF)|E2(BE dEBE)|(TBAB)^c dAFA||\nK: D\nd2(fd) c2(ec)|defg afge|d2(fd) c2(ec)|(TBAB)c dAFA|d2(fd) c2(ec)|defg afge|afge fdec|(TBAB)c dAFD|]"
 },
 {
  "id": "oneill-728",
  "abc": "X:16\nT:The merry blacksmith\nS:O'Neill's Dance Music of Ireland (1907) no. 728; ABC transcription by Frank Nordberg\nR:Reel\nM:C|\nL:1/8\nK:D\nA2|d3A (TBA)FA|ABdA TBAFA|ABde fded|Beed efge|d2dA TBAFA|ABdA TBAFA|ABdefdec|dBAF D2||(fg)|a2ag f2Tfe|d2({e}d)A TBAFA|ABde fded|Beed egfe|abag fgfe|d3A TBAFA|ABde fdec|dBAF D2|]"
 },
 {
  "id": "oneill-655",
  "abc": "X:17\nT:Miss McLeod's reel\nS:O'Neill's Dance Music of Ireland (1907) no. 655; ABC transcription by Frank Nordberg\nR:Reel\nM:C|\nL:1/8\nK:G\nBA|G2BG DGBG|B2BA BcBA|G2BG DGBG|A2AG AcBA|G2BG DGBG|B2BA B2d2|e3f edef|gedB AcBA||G2gf edeg|B2BA BcBA|G2gf edeg|a2ag ac'ba|g2gf edeg|BcBA B2d2|edcB cdef|gedB A2|]"
 },
 {
  "id": "oneill-598",
  "abc": "X:18\nT:The mason's apron\nS:O'Neill's Dance Music of Ireland (1907) no. 598; ABC transcription by Frank Nordberg\nR:Reel\nM:C|\nL:1/8\nK:A\n(ed)|c>A (3AAA ABAF|EFAc dcBA|d>B (3BBB BcBA|Bcde fefg|a>A (3AAA ABAF|EFAc dcBA|Bcde fefa|(3AAA cB A2||e2|cAeA fAeA|cAeA fedc|dBfB bBfB|defg afed|(3cBA eA fAeA|EFAc dcBA|Bcde fefa|(3AAA cB A2|]"
 },
 {
  "id": "oneill-549",
  "abc": "X:19\nT:The musical priest\nS:O'Neill's Dance Music of Ireland (1907) no. 549; ABC transcription by Frank Nordberg\nR:Reel\nM:C|\nL:1/8\nK:Bm\nBA|FBBA BABd|cBAf ecBA|FB ({c}B)A B2(Bd)|cBAc B2 H :|(Bc)|d2(dc) dfed|cAeg faec|d2(dc) defb|afec B2(Bc)|dcdc dfed|cAeg faec|dcBc defb|afec B2||(Bc)|d>B (3(BBB) bafb|afec ABce|d>B (3(BBB) bafb|afec B2(de)|fbbc' bafb|afec ABce|dcBc defb|afec dBcA \"_D.C.\" |]"
 },
 {
  "id": "oneill-502",
  "abc": "X:20\nT:Toss the feathers\nS:O'Neill's Dance Music of Ireland (1907) no. 502; ABC transcription by Frank Nordberg\nR:Reel\nM:C|\nL:1/8\nK:D\nD2(3FED AD (3FED|D2(GF) EFG2|[1 A2(AG) A2(Bc)|dfed ({d}c)AGE:|[2 A2 (de)f>d (3.d.d.d|cAGE D2 \"^1)\"z2||Ad({e}d)c d2(cd)|e>d (3.d.d.d eddc|eaag eaag|e>d (3.d.d.d (ed)d2|eaaf gbag|fgef dcAG|A2(AG) A2(3ABc|dfed cAGE|]"
 },
 {
  "id": "oneill-536",
  "abc": "X:21\nT:The swallow's tail\nS:O'Neill's Dance Music of Ireland (1907) no. 536; ABC transcription by Frank Nordberg\nR:Reel\nM:C\nL:1/8\nK:Ador\n(gf)|eA (3(cBA) eAcA|cdef gedB|G2BG dGBG|cdef g2fg|eA (3(cBA) eAcA|cdef g2fg|afge dBGB|AcBG A2||(cd)|eaag abag|edef gedB|G2BG dGBG|cdef g2fg|eaag abag|edef g2fg|afge dBGB|AcBG A2|]"
 },
 {
  "id": "oneill-565",
  "abc": "X:22\nT:The woman of the house\nS:O'Neill's Dance Music of Ireland (1907) no. 565; ABC transcription by Frank Nordberg\nR:Reel\nM:C|\nL:1/8\nK:G\nG>(B {c}(3BAB) cBAB|GBdg e2d2|[1G>(B {c}(3BAB) cBAB|e>A (3AGA e>A (3AGA:|[2G2(BG)A2(GA)|BcAc (BG)G2:|f2fd e2ed|gfge dBGB|f2fd e2ed|e>A (3AAA e>A (3AAA|f2fd e2ed|gfge dBGB|G2(BG) A2(GA)|BcAc (BG)G2|f2fd e2ed|gfge dBGB|f2fe e2ed|eA (3AAA eA (3AAA|gaba gfed|efge dBAB|G2(BG) A2(GA)|BcAc BGG2|]"
 },
 {
  "id": "oneill-648",
  "abc": "X:23\nT:The pigeon on the gate\nS:O'Neill's Dance Music of Ireland (1907) no. 648; ABC transcription by Frank Nordberg\nR:Reel\nM:C|\nL:1/8\nK:G\ngf|e>A (3AAA egfg|e>A (3AAA e2dB|[1G2(BG) dGBG|Bdef g2(fg):|[2GABd g2ga|bagb a2||(ag)|eaag abag|eaab c'bag|eggf gage|dega bgag|eaag abag|eaab c'bag|edef gage|dBGB A2|]"
 },
 {
  "id": "oneill-532",
  "abc": "X:24\nT:The ships are sailing\nS:O'Neill's Dance Music of Ireland (1907) no. 532; ABC transcription by Frank Nordberg\nR:Reel\nM:C|\nL:1/8\nK:Em\nBeed B^cdB|AD (3(FED) AD (3(FED)|E^DEF GFGA|[1Beef gfed:|[2Bee^d e2||(ef)|gfga bgeg|fefg afdf|gfga bgeg|fe^df e2(ef)|gfga bgeg|fefg afdf|g2(Mge) f2(Mfd)|e^def gfed \"_D.C.\" |]"
 },
 {
  "id": "oneill-898",
  "abc": "X:25\nT:The boys of Bluehill\nS:O'Neill's Dance Music of Ireland (1907) no. 898; ABC transcription by Frank Nordberg\nR:Hornpipe\nM:2/4\nL:1/16\nK:D\n(FG)|BAFA D2(FA)|BABd e2(de)|faaf egfe|dfed B2(dB)|BAFA D2(FA)|BABd e2(de)|faaf egfe|d2dd d2:||:(fg)|afdf a2(gf)|gfga b2(ag)|faaf egfe|dfed B2(dB)|BAFA D2(FA)|BABd e2(de)|faaf egfe|d2ddd2:|"
 },
 {
  "id": "oneill-847",
  "abc": "X:26\nT:The harvest home\nS:O'Neill's Dance Music of Ireland (1907) no. 847; ABC transcription by Frank Nordberg\nR:Hornpipe\nM:C|\nL:1/8\nK:D\n(AF)|DAFA DAFA|defe dcBA|eAfA gAfA|edcB AGFE|\\\nDAFA DAFA|defe dcBA|dAFA fgec|d2 d2 d2:|\n|:(cd)|e>A (3AAA f>A (3AAA|e>A (3AAA f>A (3AAA|eAfA gAfA|\\\n(3efe (3dcB (3ABA (3GFE|\\\nDAFA DAFA|defe dcBA|dAFA fgec|d2 d2 d2:|"
 },
 {
  "id": "oneill-811",
  "abc": "X:27\nT:The rights of man\nS:O'Neill's Dance Music of Ireland (1907) no. 811; ABC transcription by Frank Nordberg\nR:Hornpipe\nM:C|\nL:1/8\nK:Em\n(GA)|(3(Bcd) (AB) GAGF|EFGA B2(ef)|gfed edBd|cBAG A2GA|(3(Bcd) (AB) GAGF|EFGA B2(ef)|gfed Bgfg|e2E2E2|](ga)|babg efga|babg egfe|d2d^c defg|afbf afdf|edef gfga|(3(bag) (af) gfef|gfed Bgfg|e2E2E2|]"
 },
 {
  "id": "oneill-859",
  "abc": "X:28\nT:Off to California\nS:O'Neill's Dance Music of Ireland (1907) no. 859; ABC transcription by Frank Nordberg\nR:Hornpipe\nM:2/4\nL:1/16\nK:G\n(3(DEF)|G>FG>B A>GE>D|G>Bd>g e2(3(def)|g>fg>d e>dB>G|A>BA>G E2(3(DEF)|\nG>FG>B A>GE>D|G>Bd>g e2(3(def)|g>fg>d e>dB>G|A>BA>F G2::(3(def)|g>fe>g f>ed>f|e>de>f e>dB>d|g>fg>d e>dB>G|A>BA>G E2D2|(3(GAG) B>G A>GE>D|G>Bd>g e2(3(def)|g>fg>d e>dB>G|A>BA>F G2:|"
 },
 {
  "id": "oneill-825",
  "abc": "X:29\nT:Fisher's hornpipe\nS:O'Neill's Dance Music of Ireland (1907) no. 825; ABC transcription by Frank Nordberg\nR:hornpipe\nM:C|\nL:1/8\nK:D\n(3ABc | dGFA GBAG | FADF GBAG | FAdf gfed |ce A2 A2 (Bc) |\\\ndGFA GBAG | FADF GBAG | FAdA BGEC | D2 DD D2 :|\n|:(cd) | edcd efge | fdde fgaf | edcB Agfe | dcBc A2 (dc) |\\\nB>G (3.G.G.G BcdB | A>F (3.F.F.F ABcA | BcdA BGEC | D2 DD D2 :|"
 },
 {
  "id": "oneill-858",
  "abc": "X:30\nT:The little stack of barley\nS:O'Neill's Dance Music of Ireland (1907) no. 858; ABC transcription by Frank Nordberg\nR:Hornpipe\nM:C|\nL:1/8\nK:G\n(B>d)|e>fed BedB|AGEG AcBA|GFGA BA (3(Bcd)|e2A2 A2(B>d)|efgf efdB|AGEG AcBA|GFGA BdAB|G2GGG2:||:GA|Bdef g2(fg)|agfg egd2|gfed B>A (3(Bcd)|e2AA A2(Bd)|(3(efg) af g2(fe)|d>BAG AcBA|G>FGA BdAB|G2GG G2:|"
 }
];

if (typeof module !== 'undefined') module.exports = { ONEILL_TUNES };
