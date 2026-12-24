#!/usr/bin/env python3
"""Rough yearly value of each niche group and of each reusable tool (in_3452).
Every size and rate here is a guess; see niche_scores.md. Run from the repo root:
python3 docs/business/niche_value.py  (rewrites docs/business/niche_scores.md)"""
from itertools import combinations

# niche number, tools needed, buyer type, people or shops with the problem
TAGS = """
0 FT b 50000 ;1 PM b 15000 ;2 PD b 150000 ;3 PSD h 300000 ;4 PUC h 150000 ;5 FC h 400000 ;6 FU h 1000000 ;7 F i 100000 ;8 PD i 100000 ;9 FC i 5000
10 PM o 500000 ;11 PF o 1000000 ;12 MT h 50000 ;13 FX h 50000 ;14 PD b 200000 ;15 PC b 100000 ;16 FCX h 500000 ;17 PF h 1000000 ;18 PCU h 400000 ;19 F b 500000
20 F b 100000 ;21 PS i 20000 ;22 F h 500000 ;23 F h 300000 ;24 P h 1000000 ;25 F o 200000 ;26 P h 30000 ;27 FD h 200000 ;28 S i 5000 ;29 SF b 50000
30 PF o 3000000 ;31 FP o 100000 ;32 F h 300000 ;33 FTK h 300000 ;34 P h 1000000 ;35 UC b 300000 ;36 UC b 200000 ;37 PU b 100000 ;38 FC h 300000 ;39 UC b 1000000
40 F o 100000 ;41 F o 20000 ;42 PF o 100000 ;43 F o 100000 ;44 F o 500000 ;45 PF o 300000 ;46 PF o 100000 ;47 PF o 500000 ;48 PM o 500000 ;49 F o 200000
50 FC o 500000 ;51 F h 200000 ;52 FC h 300000 ;53 PF o 100000 ;54 P b 100000 ;55 P b 100000 ;56 PD b 30000 ;57 FP b 300000 ;58 P b 20000 ;59 P h 500000
60 FP h 100000 ;61 F b 8000 ;62 F i 200000 ;63 FC b 10000 ;64 PF b 100000 ;65 PM h 30000 ;66 FM h 100000 ;67 PM h 20000 ;68 F h 100000 ;69 FP h 50000
70 FT h 100000 ;71 FT h 30000 ;72 FP h 50000 ;73 FM h 10000 ;74 M h 5000 ;75 P h 3000 ;76 PFT h 30000 ;77 FT h 100000 ;78 FU h 200000 ;79 XMT h 10000
80 MC h 50000 ;81 FC h 30000 ;82 F h 50000 ;83 FU b 200000 ;84 PC h 30000 ;85 F h 200000 ;86 F h 100000 ;87 FC h 5000 ;88 F h 30000 ;89 UC h 50000
90 F h 100000 ;91 F h 30000 ;92 FM h 20000 ;93 LUM h 100000 ;94 FX h 30000 ;95 F h 200000 ;96 FC o 200000 ;97 F i 200000 ;98 F i 50000 ;99 MC b 10000
100 MK b 3000 ;101 F i 20000 ;102 FK h 3000 ;103 PF h 100000 ;104 F i 20000 ;105 FC h 100000 ;106 F h 30000 ;107 PF o 500000 ;108 FT i 20000 ;109 PF o 50000
110 FC h 50000 ;111 FC i 30000 ;112 PD b 5000 ;113 PSD b 30000 ;114 LFC b 2000 ;115 FC b 2000 ;116 UC i 2000 ;117 F o 1000000 ;118 F o 1000000 ;119 FCU b 500
120 UF b 3000 ;121 PSC b 2000 ;122 F h 200 ;123 FU b 2000 ;124 UC b 500000 ;125 PF o 3000000 ;126 PC b 5000 ;127 F b 2000 ;128 PD h 100000 ;129 UC b 30000
130 LC b 3000 ;131 FC h 100000 ;132 PD b 10000 ;133 F o 1000000 ;134 PL b 2000 ;135 PD b 20000 ;136 PMC b 500 ;137 MC h 2000 ;138 FM l 500000 ;139 MKC i 10000
140 UC l 2000 ;141 FC l 10000 ;142 F l 1000 ;143 PL b 10000 ;144 UC l 500000 ;145 FC o 500000 ;146 PF l 500000 ;147 F l 10000 ;148 PFM l 200000 ;149 FU l 200000
150 FU b 2000 ;151 PC l 10000 ;152 FCK l 20000 ;153 F l 100000 ;154 FCK l 20000 ;155 PF b 20000 ;156 LC h 10000 ;157 FU b 10000 ;158 FM l 200000 ;159 FUC l 20000
160 FCK l 10000 ;161 FU l 50000 ;162 FC h 100000 ;163 FUD l 20000 ;164 MK b 2000 ;165 FU b 10000 ;166 PUC l 50000 ;167 PD b 3000 ;168 LD b 3000 ;169 FC l 20000
170 FD l 3000 ;171 FC l 200000 ;172 FMK b 20000 ;173 PF l 300000 ;174 SF l 100000 ;175 FC i 1000 ;176 F b 5000 ;177 UF l 100000 ;178 PF h 200000 ;179 F l 5000
180 FC o 500000 ;181 PSC b 500 ;182 LC b 2000 ;183 PC h 30000 ;184 FC h 100000 ;185 FC h 80000 ;186 UC h 2000 ;187 SD o 100000 ;188 PF o 500000 ;189 F o 1000000
190 P b 10000 ;191 UC h 5000 ;192 M i 1000 ;193 M i 2000 ;194 LM h 3000 ;195 FC h 100000 ;196 P h 100000 ;197 F o 2000000 ;198 PF h 300000 ;199 UF b 30000
200 F h 20000 ;201 SD h 10000 ;202 MK i 1000 ;203 K i 500 ;204 UF l 100000 ;205 PL b 500 ;206 F b 1000 ;207 UF b 1000 ;208 PL b 200000 ;209 LU b 3000
210 LPC l 10000 ;211 F b 200 ;212 FC l 100000 ;213 UD l 5000 ;214 FC o 0 ;215 FCU l 500000 ;216 FM l 50000 ;217 F l 20000 ;218 FK l 50000 ;219 SUC b 200
220 PSC b 2000 ;221 SU l 20000 ;222 F o 100000 ;223 FCK l 500000 ;224 FU l 1000 ;225 FU b 5000 ;226 PU o 300000 ;227 FC b 100000 ;228 FU h 5000
"""
# sizes moved after a search for counts (two agents, 2026-12-24; ranges, not counts)
SIZE = {39:500000,19:80000,124:50000,35:70000,57:120000,83:45000,14:25000,36:140000,208:16000,2:55000,15:67000,
        20:120000,6:1200000,17:4000000,24:2200000,34:2000000,16:450000,22:670000,59:450000,5:200000,18:2200000}
TYPE = {18:"o"}
FREE_RIVAL = {16,17,22,23,57}   # a good free tool exists: half as many pay
BUYER = {"b":("earns from it",.04,10),"h":("hobby",.015,6),"o":("one-off need",.004,1.5),
         "i":("school, lab, volunteers",.02,9),"l":("low-income trade",.002,4)}   # share paying, months a year
PRICE = 5
TOOLS = {"F":"Shareable fill-in forms","P":"Photo to sketch","U":"Flatten and unfold","C":"Cut lists and layout",
         "D":"Mold maker","L":"Lattice and repeat patterns","S":"3D from photos or scan","M":"Gears and motion",
         "T":"Fits and threads","X":"Part splitter","K":"Load and balance check"}

def rows():
    out=[]
    for name in ("idea_list","niches","niches_global"):
        section=False
        for l in open(f"docs/business/{name}.md"):
            section = section or l.startswith("## ")
            if not l.startswith("|") or (name=="idea_list" and not section): continue
            c=[x.strip() for x in l.strip().strip("|").split("|")]
            if set(c[0])<=set("-: ") or c[0] in ("Group","Country","Idea"): continue
            out.append(f"{c[0]}: {c[1]}" if name=="niches_global" else c[0])
    return out

g=rows()
d={}
for x in TAGS.replace("\n",";").split(";"):
    if x.strip():
        i,t,k,n=x.split(); i=int(i)
        d[i]=(set(t),TYPE.get(i,k),SIZE.get(i,int(n)))
assert set(d)==set(range(len(g))), (len(d),len(g))

def payers(i):
    _,k,n=d[i]; return n*BUYER[k][1]*(.5 if i in FREE_RIVAL else 1)
def val(i): return payers(i)*BUYER[d[i][1]][2]*PRICE
def total(ids): return sum(map(val,ids))
def money(v): return f"${v/1e6:.1f}M" if v>=1e6 else f"${v/1e3:.0f}k"

def order():
    have=set(); left=set(TOOLS); steps=[]
    while left:
        best=max((c for r in (1,2) for c in combinations(sorted(left),r)),
                 key=lambda c: total(i for i in d if d[i][0]<=have|set(c) and not d[i][0]<=have)/len(c))
        new=[i for i in d if d[i][0]<=have|set(best) and not d[i][0]<=have]
        have|=set(best); left-=set(best)
        done=[i for i in d if d[i][0]<=have]
        steps.append((best,new,done))
    return steps

def report():
    everyone=total(d)
    exists={"F":"named parameters exist; a form someone else fills in does not","P":"SVG and DXF import only; photo trace planned",
            "U":"not found","C":"outline files for laser exist; cut list and nesting not found","D":"not found",
            "L":"repeat exists; fitting a pattern to an opening not found","S":"mesh import and file repair only",
            "M":"gears and motion exist","T":"clearance fits exist; threads not found","X":"first step built","K":"not found"}
    out=["# Niches ranked by tool and by value (in_3452)","",
      "Written by `niche_value.py`; change the guesses there and rerun. **The AI's estimate, not a decision.**","",
      "## How it is worked out","",
      "- Each niche is tagged with the reusable tools it needs, beyond ordinary modelling. A niche counts only when all of them exist. The tags are the AI's judgment.",
      f"- Yearly value = people or shops with the problem x share who pay x months paid x ${PRICE}. Sizes are guesses; two search passes found **no real worldwide count for any group**, only loose stand-ins.",
      "", "| Buyer | Share who pay | Months a year |","|---|---|---|"]
    out+=[f"| {n} | {s*100:g}% | {m:g} |" for n,s,m in BUYER.values()]
    out+=["",f"A good free rival halves the share. **All {len(d)} rows together: {money(everyone)} a year, about {round(sum(map(payers,d)),-4):,.0f} payers.** That is a ceiling for a product every group has heard of, not a forecast, and it could easily be 5 times off either way. Rows overlap (sheet metal appears in several countries), so the total is inflated.",
      "","## The tools, in the order that unlocks most","",
      "| Step | Tool | In the app now (file names and roadmap; not run) | Niches added | Value added | Running share | Biggest in this step |",
      "|---|---|---|---|---|---|---|"]
    for n,(t,new,done) in enumerate(order(),1):
        big="; ".join(g[i].split(" (")[0] for i in sorted(new,key=val,reverse=True)[:3])
        out.append(f"| {n} | {' + '.join(TOOLS[c] for c in t)} | {'; '.join(exists[c] for c in t)} | {len(new)} | {money(total(new))} | {total(done)/everyone*100:.0f}% | {big} |")
    out+=["","## Tools that need no work per niche","",
      "A fill-in form is only a tool for making forms: **each niche still needs its own form written**, by us or by an expert in the group. Photo to sketch, flatten and cut lists work for anyone as they are.","",
      "| Built | Niches served | Value |","|---|---|---|"]
    for have in ("P","U","C","PU","PC","UC","PUC","F","FP","PUCF"):
        a=[i for i in d if d[i][0]<=set(have)]
        out.append(f"| {', '.join(TOOLS[c] for c in have)} | {len(a)} | {money(total(a))} |")
    out+=["","## By kind of buyer","","| Buyer | Rows | Value | Payers |","|---|---|---|---|"]
    for k,(n,_,_) in BUYER.items():
        a=[i for i in d if d[i][1]==k]
        out.append(f"| {n} | {len(a)} | {money(total(a))} | {sum(map(payers,a)):,.0f} |")
    out+=["","## Every niche, by value","","A dash means the row repeats another. Tools: "+", ".join(f"{c} = {n}" for c,n in TOOLS.items())+".","",
      "| Rank | Niche | Tools | Buyer | Size guess | Value a year |","|---|---|---|---|---|---|"]
    for r,i in enumerate(sorted(d,key=val,reverse=True),1):
        t,k,n=d[i]
        out.append(f"| {r} | {g[i]} | {''.join(c for c in TOOLS if c in t)} | {BUYER[k][0]} | {n:,} | {money(val(i)) if n else '-'} |")
    out+=["","## What would firm this up","",
      "- Ask 5 to 10 people in each of the top few groups what they use now and what they would pay.",
      "- Put one page per group online with a sign-up and compare how many sign up.",
      "- Arabic, Persian, Russian, Ukrainian, Hebrew and Urdu are not among the app's languages; rows that need them are worth less until added.",""]
    open("docs/business/niche_scores.md","w").write("\n".join(out))

if __name__=="__main__":
    report()
