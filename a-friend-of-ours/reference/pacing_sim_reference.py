# Reference pacing simulation (Python) used to pick the starting numbers in data/economy.json.
# Rank gates are approximated as unlock minutes (social club at 30, nightclub at 90). Claude Code rebuilds this in TypeScript as `npm run sim` (Milestone M1).
B = [("protection",15,0.10,0),("numbers",120,0.9,0),("bar",1500,9.0,0),
     ("social_club",18000,55.0,30),("nightclub",250000,400.0,90),("casino_hotel",4000000,2600.0,10**9)]
UPG_AT=[1,10,25,50]
def upg_cost(base,i): return base*12*(6**i)
def run(hours=4.0,cps=3.0,active_min=20,wage_frac=0.12,dt=1.0):
    owned=[0]*6; upg=[0]*6; cash=0.0; t=0.0; first={}; log=[]
    while t<hours*3600:
        gross=sum(owned[i]*B[i][2]*(2**upg[i]) for i in range(6))
        inc=gross*(1-wage_frac)
        clicks=cps if t<active_min*60 else 0.3  # occasional clicks later
        cash+=(inc+clicks*(1+0.01*gross))*dt
        while True:
            opts=[]
            for i,(n,base,ips,gate) in enumerate(B):
                if t<gate*60: continue
                c=base*1.15**owned[i]; g=ips*(2**upg[i])
                opts.append((c/g,c,'b',i))
                if upg[i]<4 and owned[i]>=UPG_AT[upg[i]]:
                    uc=upg_cost(base,upg[i]); gg=owned[i]*ips*(2**upg[i])
                    opts.append((uc/gg,uc,'u',i))
            opts.sort(); pb=opts[0][0]; bought=False
            for o in opts:
                if o[1]<=cash and o[0]<=pb*1.6:
                    cash-=o[1]
                    if o[2]=='b':
                        owned[o[3]]+=1
                        if owned[o[3]]==1: first[B[o[3]][0]]=t
                    else: upg[o[3]]+=1
                    bought=True; break
            if not bought: break
        if int(t)%1200==0: log.append((t/60,gross,owned[:],upg[:]))
        t+=dt
    return first,log
first,log=run()
print("First purchase (min):",{k:round(v/60,1) for k,v in first.items()})
for m,g,o,u in log: print(f"{m:5.0f} min  gross ${g:10.1f}/s  owned {o} upg {u}")
