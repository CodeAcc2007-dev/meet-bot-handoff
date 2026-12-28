"""Score final turns of the synthetic replay. Python 3, standard library only."""
from collections import defaultdict
from pathlib import Path
from statistics import median
from math import ceil
import json, re, sys, unicodedata

# Speech ends in ms, from -39 dB silence detection on the source PCM.
ENDS = [[2689,9509,15521], [4536,6867,10116]]
REF = [
    "Have you built software for purchase approvals? We can show you a related workflow. What should happen after the manager approves? Send requests above fifty thousand rupees to finance for a second approval.",
    "हमें एक ऐसा सिस्टम चाहिए जो सभी सप्लायर के कोटेशन की तुलना कर सके। How did you build the RFQ app? इसमें डिलीवरी का खर्चा भी शामिल होना चाहिए।",
]
# Orthographic equivalents only. Meaning changes such as 'about' for 'above' count.
EQUIV = {}
for group in """system सिस्टम sistem
supplier सप्लायर
quotation कोटेशन
delivery डिलीवरी डिलिवरी
rupees रुपये रुपए
rfq आरएफक्यू
app ऐप
हमें hame hamein हमें हमे
एक ek
ऐसा aisa
चाहिए chahiye chahye चाहिये
जो jo
सभी sabhi sabi
के ke
की ki
तुलना tulna
कर kar
सके sake
इसमें isme ismein
का ka
खर्चा kharcha
भी bhi
शामिल shamil shaamil
होना hona""".splitlines():
    head,*other=group.split()
    for word in other: EQUIV[word]=head

def tokens(text):
    text=unicodedata.normalize("NFC",text.lower()).replace("50,000","50000")
    text=re.sub(r"₹\s*50000", "50000 rupees", text)
    text=re.sub(r"\bfifty thousand\b","50000",text)
    text=re.sub(r"\bwork flow\b","workflow",text)
    text=re.sub(r"\br[ .-]+f[ .-]+q\b","rfq",text)
    text="".join(ch if unicodedata.category(ch)[0] in "LMN" else " " for ch in text)
    return [EQUIV.get(word,word) for word in text.split()]

def edits(a,b):
    prev=list(range(len(b)+1))
    for i,w in enumerate(a):
        row=[i+1]
        for j,v in enumerate(b):
            row.append(min(row[-1]+1,prev[j+1]+1,prev[j]+(w!=v)))
        prev=row
    return prev[-1]

def timings(turns,c):
    # Bucket each observed final by the last line it covers. A combined final
    # releases all its covered lines at once. Missing lines get no latency.
    times=[None]*3
    for e in turns:
        s=" ".join(tokens(e["text"]))
        if c==0:
            if "purchase" in s: times[0]=e["ms"]
            if "manager" in s: times[1]=e["ms"]
            if "finance" in s or "50000" in s: times[2]=e["ms"]
        elif "how did" in s:
            q=s.index("how did")
            if q>8: times[0]=e["ms"]
            times[1]=e["ms"]
            if " app " in s: times[2]=e["ms"]
        elif e["ms"]<7400: times[0]=e["ms"]
        else: times[2]=e["ms"]
    return [t-end if t is not None else None for t,end in zip(times,ENDS[c])]

def run(d):
    rows=[]
    for c in (0,1):
        turns=[e for e in d["events"] if e["c"]==c and e["kind"]=="turn"]
        turns.sort(key=lambda e:e.get("order",e["ms"]))
        text=" ".join(e["text"] for e in turns)
        ref=tokens(REF[c])
        rows.append(dict(words=len(ref),errors=edits(ref,tokens(text)),latency=timings(turns,c),
                         turns=[dict(ms=e["ms"],text=e["text"]) for e in turns]))
    return dict(rep=d["rep"],setup=d["connect"],skew=d["skew"],errors=d["errors"],en=rows[0],hi=rows[1])

def quantile(xs,p):
    return sorted(xs)[ceil(len(xs)*p)-1] if xs else None

def summary(records):
    def wer(c):
        return round(100*sum(r[c]["errors"] for r in records)/sum(r[c]["words"] for r in records),1)
    def delays(r,channels):
        return [v for c in channels for v in r[c]["latency"] if v is not None]
    all_runs=[delays(r,["en","hi"]) for r in records]
    times=sum(all_runs,[])
    hi=sum([delays(r,["hi"]) for r in records],[])
    medians=[median(t) for t in all_runs if t]
    return dict(runs=len(records),errors=sum(bool(r["errors"]) for r in records),
                hiWER=wer("hi"),enWER=wer("en"),lines=len(times),p50=median(times) if times else None,
                p90=quantile(times,.9),medianRange=[min(medians),max(medians)] if medians else [],
                hiMedian=median(hi) if hi else None,hiP90=quantile(hi,.9),maxSkew=max(r["skew"] for r in records))

if __name__=="__main__":
    path=Path(sys.argv[1])
    if path.is_dir():
        results=defaultdict(list)
        for f in sorted(path.glob("[0-9]*-*.json")):
            d=json.loads(f.read_text())
            if d and not d.get("pauseTest"):results[d["name"]].append(run(d))
    else:
        results=json.loads(path.read_text())
    if len(sys.argv)>2: Path(sys.argv[2]).write_text(json.dumps(results,ensure_ascii=False,indent=2)+"\n")
    for name,records in results.items():
        print(name,json.dumps(summary(records)))
