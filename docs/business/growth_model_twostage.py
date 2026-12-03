# Two-stage trial: 14 days no card, then 15 more days free for adding a card (first charge at day 30).
# Plain arithmetic, run by hand. Every input is an assumption (see docs/business/growth_and_cashflow.md).
def fee(plan):  # Paddle
    return 0.05*(5 if plan=='m' else 49)+0.50
VAR=0.319      # average variable per payer-month, capped base (growth_and_cashflow.md)
def sim(s0,g,gm,conv,churn,delay,extra_trial,ys=0.4,months=36):
    users=0;cash=0;s=s0;hist=[];starts=[]
    for m in range(1,months+1):
        starts.append(s)
        new=starts[m-1-delay]*conv if m-1-delay>=0 else 0
        users=users*(1-churn)+new
        rev_u=(1-ys)*5+ys*49/12
        fee_u=(1-ys)*fee('m')+ys*fee('y')/12
        fixed=90+users/500*60
        trial=s*(0.15+extra_trial)
        prof=users*(rev_u-fee_u-VAR)-trial-fixed
        cash+=prof; hist.append((users,users*rev_u,prof,cash))
        if m<=gm: s*=1+g
    return hist
sc={'pessimistic':(100,0,0,.07),'middle':(200,.05,24,.05),'optimistic':(500,.08,24,.03)}
# (conversion, delay in months, extra trial cost per start)
plans={'no-card (14 d)':{'pessimistic':.04,'middle':.07,'optimistic':.12},
       'two-stage (14+15 d)':{'pessimistic':.05,'middle':.09,'optimistic':.14}}
for name,cv in plans.items():
    for k,(s0,g,gm,ch) in sc.items():
        d,x=(0,0) if name.startswith('no') else (1,0.10)
        h=sim(s0,g,gm,cv[k],ch,d,x)
        be=next((i+1 for i,r in enumerate(h) if r[3]>0 and all(q[3]>0 for q in h[i:])),None)
        row=' '.join(f'm{m}:{h[m-1][0]:.0f}u/${h[m-1][2]:.0f}' for m in (3,6,12,24,36))
        print(f'{name:20s}{k:12s}{row}  cum36 ${h[35][3]:.0f}  cash-positive from month {be}')
